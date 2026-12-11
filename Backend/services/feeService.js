import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import FeePayment from '../models/FeePayment.js';
import FeeSchedule from '../models/FeeSchedule.js';
import ParentStudent from '../models/ParentStudent.js';
import Student from '../models/Student.js';
import User from '../models/User.js';
import { environment } from '../config/environment.js';
import { ApiError } from '../utils/ApiError.js';

function getPaystackSecret() {
  if (!environment.paystackSecretKey) throw new ApiError(503, 'Online payments are not configured. Contact the school administrator.');
  return environment.paystackSecretKey;
}

function activeParentLinkQuery({ schoolId, parentUserId, studentId }) {
  return ParentStudent.exists({
    schoolId,
    parentUserId,
    studentId,
    $or: [{ status: 'accepted' }, { status: { $exists: false } }],
  });
}

async function paystackRequest(url, options) {
  try {
    return await fetch(url, { ...options, signal: AbortSignal.timeout(20000) });
  } catch {
    throw new ApiError(502, 'Unable to contact Paystack. Please try again.');
  }
}

async function initializePaystack({ reference, amountKobo, email, feeSchedule, student }) {
  const response = await paystackRequest('https://api.paystack.co/transaction/initialize', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${getPaystackSecret()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      reference,
      amount: amountKobo,
      currency: 'NGN',
      email,
      callback_url: new URL('/portal', environment.clientUrl).toString(),
      metadata: {
        feeScheduleId: String(feeSchedule._id),
        studentId: String(student._id),
        registrationNumber: student.admissionNumber,
      },
    }),
  });
  const result = await response.json();
  if (!response.ok || !result.status || !result.data?.authorization_url || result.data.reference !== reference) {
    throw new ApiError(502, 'Paystack could not initialize this payment. Please try again.');
  }
  const authorizationUrl = new URL(result.data.authorization_url);
  if (authorizationUrl.protocol !== 'https:' || authorizationUrl.hostname !== 'checkout.paystack.com') {
    throw new ApiError(502, 'Paystack returned an invalid checkout URL');
  }
  return authorizationUrl.toString();
}

function assertPaystackPayment(payment, data) {
  if (
    data?.status !== 'success'
    || data.reference !== payment.reference
    || data.amount !== payment.amountKobo
    || data.currency !== payment.currency
  ) {
    throw new ApiError(409, 'Paystack payment details do not match the school fee request');
  }
}

async function recordSuccessfulPayment(payment, data) {
  assertPaystackPayment(payment, data);
  if (payment.status === 'paid') return payment;

  const updated = await FeePayment.findOneAndUpdate(
    { _id: payment._id, status: 'pending' },
    { $set: { status: 'paid', paidAt: data.paid_at ? new Date(data.paid_at) : new Date() } },
    { new: true },
  );
  if (updated) return updated;
  const current = await FeePayment.findById(payment._id);
  if (current?.status === 'paid') return current;
  throw new ApiError(409, 'This payment is no longer pending');
}

export async function listFeeSchedules(schoolId) {
  return FeeSchedule.find({ schoolId, division: 'secondary' }).sort({ academicYear: -1, term: 1, division: 1, className: 1, name: 1 });
}

export async function createFeeSchedule({ schoolId, createdBy, fee }) {
  return FeeSchedule.create({ schoolId, createdBy, ...fee, currency: 'NGN' });
}

export async function getParentStudentFees({ schoolId, parentUserId, studentId }) {
  const isLinked = await activeParentLinkQuery({ schoolId, parentUserId, studentId });
  if (!isLinked) throw new ApiError(404, 'Student is not linked to this parent account');
  const student = await Student.findOne({ _id: studentId, schoolId, status: 'active', division: 'secondary' }).select('division className admissionNumber');
  if (!student) throw new ApiError(404, 'Student profile not found');

  const schedules = await FeeSchedule.find({
    schoolId,
    division: student.division,
    className: student.className,
  }).sort({ academicYear: -1, term: 1, name: 1 });
  const payments = schedules.length
    ? await FeePayment.find({
      schoolId,
      studentId,
      feeScheduleId: { $in: schedules.map((schedule) => schedule._id) },
    }).sort({ createdAt: -1 })
    : [];
  const paymentsBySchedule = new Map();
  for (const payment of payments) {
    const key = String(payment.feeScheduleId);
    const list = paymentsBySchedule.get(key) || [];
    list.push({
      reference: payment.reference,
      amountKobo: payment.amountKobo,
      status: payment.status,
      createdAt: payment.createdAt,
      paidAt: payment.paidAt,
      authorizationUrl: payment.authorizationUrl,
    });
    paymentsBySchedule.set(key, list);
  }

  return schedules.map((schedule) => {
    const schedulePayments = paymentsBySchedule.get(String(schedule._id)) || [];
    const paidKobo = schedulePayments.reduce((sum, payment) => (
      payment.status === 'paid' ? sum + payment.amountKobo : sum
    ), 0);
    const pendingKobo = schedulePayments.reduce((sum, payment) => (
      payment.status === 'pending' ? sum + payment.amountKobo : sum
    ), 0);
    return {
      id: schedule.id,
      academicYear: schedule.academicYear,
      term: schedule.term,
      name: schedule.name,
      description: schedule.description,
      amountKobo: schedule.amountKobo,
      paidKobo,
      pendingKobo,
      balanceKobo: Math.max(schedule.amountKobo - paidKobo, 0),
      payableKobo: Math.max(schedule.amountKobo - paidKobo - pendingKobo, 0),
      active: schedule.active,
      payments: schedulePayments,
    };
  });
}

export async function startFeePayment({ schoolId, parentUserId, studentId, feeScheduleId, amountKobo }) {
  getPaystackSecret();
  const isLinked = await activeParentLinkQuery({ schoolId, parentUserId, studentId });
  if (!isLinked) throw new ApiError(404, 'Student is not linked to this parent account');
  const [student, schedule] = await Promise.all([
    Student.findOne({ _id: studentId, schoolId, status: 'active', division: 'secondary' }).select('division className admissionNumber'),
    FeeSchedule.findOne({ _id: feeScheduleId, schoolId }),
  ]);
  if (!student) throw new ApiError(404, 'Student profile not found');
  if (!schedule) throw new ApiError(404, 'Fee schedule not found');
  if (schedule.division !== student.division || schedule.className !== student.className) {
    throw new ApiError(409, 'This fee schedule does not apply to the selected student');
  }
  if (!schedule.active) throw new ApiError(409, 'This fee schedule is no longer accepting payments');

  const existingPayments = await FeePayment.find({
    schoolId,
    studentId,
    feeScheduleId,
    status: { $in: ['pending', 'paid'] },
  }).select('amountKobo status');
  const committedKobo = existingPayments.reduce((sum, payment) => sum + payment.amountKobo, 0);
  const remainingKobo = Math.max(schedule.amountKobo - committedKobo, 0);
  if (amountKobo > remainingKobo) throw new ApiError(409, 'Payment amount exceeds the remaining fee balance');
  if (remainingKobo === 0) throw new ApiError(409, 'This fee has already been paid or has a payment awaiting confirmation');

  const reference = `coriander_${randomUUID()}`;
  const parent = await User.findOne({ _id: parentUserId, schoolId, role: 'parent', status: 'active' }).select('email');
  if (!parent) throw new ApiError(404, 'Parent account not found');
  const payment = await FeePayment.create({
    schoolId,
    parentUserId,
    studentId,
    feeScheduleId,
    reference,
    amountKobo,
    currency: 'NGN',
    authorizationUrl: 'initializing',
  });

  try {
    const authorizationUrl = await initializePaystack({
      reference,
      amountKobo,
      email: parent.email,
      feeSchedule: schedule,
      student,
    });
    payment.authorizationUrl = authorizationUrl;
    await payment.save();
    return { reference, authorizationUrl };
  } catch (error) {
    payment.status = 'failed';
    await payment.save();
    throw error;
  }
}

export async function verifyFeePayment({ schoolId, parentUserId, reference }) {
  const payment = await FeePayment.findOne({ schoolId, parentUserId, reference });
  if (!payment) throw new ApiError(404, 'Payment was not found for this parent account');
  if (payment.status === 'paid') return payment;

  const response = await paystackRequest(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    { headers: { Authorization: `Bearer ${getPaystackSecret()}` } },
  );
  if (response.status === 404) {
    payment.status = 'failed';
    await payment.save();
    return payment;
  }
  const result = await response.json();
  if (!response.ok || !result.status || !result.data) {
    throw new ApiError(502, 'Paystack could not verify this payment. Please try again.');
  }
  if (result.data.status === 'failed') {
    payment.status = 'failed';
    await payment.save();
    return payment;
  }
  if (result.data.status !== 'success') throw new ApiError(409, 'Payment is not complete yet');
  return recordSuccessfulPayment(payment, result.data);
}

export function isValidPaystackSignature(rawBody, signature, secret = environment.paystackSecretKey) {
  if (!Buffer.isBuffer(rawBody) || typeof signature !== 'string' || !secret) return false;
  const expected = createHmac('sha512', secret).update(rawBody).digest();
  let actual;
  try {
    actual = Buffer.from(signature, 'hex');
  } catch {
    return false;
  }
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function processPaystackWebhook(event) {
  const data = event?.data;
  if (!data?.reference) throw new ApiError(400, 'Paystack event is missing its reference');
  const payment = await FeePayment.findOne({ reference: data.reference });
  if (!payment) throw new ApiError(404, 'School fee payment was not found');

  if (event.event === 'charge.success') return recordSuccessfulPayment(payment, data);
  if (event.event === 'charge.failed' && payment.status === 'pending') {
    payment.status = 'failed';
    await payment.save();
  }
  return payment;
}
