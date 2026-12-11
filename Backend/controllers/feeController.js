import AuditLog from '../models/AuditLog.js';
import {
  createFeeSchedule,
  listFeeSchedules,
  processPaystackWebhook,
  startFeePayment,
  verifyFeePayment,
  isValidPaystackSignature,
} from '../services/feeService.js';
import { environment } from '../config/environment.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const listSchoolFeeSchedules = asyncHandler(async (req, res) => {
  const schedules = await listFeeSchedules(req.user.schoolId);
  return sendSuccess(res, 200, 'School fee schedules loaded', { schedules });
});

export const createSchoolFeeSchedule = asyncHandler(async (req, res) => {
  const schedule = await createFeeSchedule({
    schoolId: req.user.schoolId,
    createdBy: req.user.id,
    fee: req.validated.body,
  });
  await AuditLog.create({
    schoolId: req.user.schoolId,
    actorUserId: req.user.id,
    action: 'fee.schedule_created',
    resourceType: 'FeeSchedule',
    resourceId: schedule._id,
    details: {
      amountKobo: schedule.amountKobo,
      academicYear: schedule.academicYear,
      term: schedule.term,
      division: schedule.division,
      className: schedule.className,
    },
  });
  return sendSuccess(res, 201, 'School fee schedule created', { schedule });
});

export const initializeStudentFeePayment = asyncHandler(async (req, res) => {
  const payment = await startFeePayment({
    schoolId: req.user.schoolId,
    parentUserId: req.user.id,
    ...req.validated.params,
    ...req.validated.body,
  });
  return sendSuccess(res, 201, 'Payment checkout initialized', payment);
});

export const verifyStudentFeePayment = asyncHandler(async (req, res) => {
  const payment = await verifyFeePayment({
    schoolId: req.user.schoolId,
    parentUserId: req.user.id,
    reference: req.validated.params.reference,
  });
  return sendSuccess(res, 200, 'Payment status loaded', {
    reference: payment.reference,
    amountKobo: payment.amountKobo,
    status: payment.status,
    paidAt: payment.paidAt,
  });
});

export const paystackWebhook = asyncHandler(async (req, res) => {
  if (!environment.paystackSecretKey) {
    throw new ApiError(503, 'Paystack webhook is not configured');
  }
  const signature = req.get('x-paystack-signature');
  if (!isValidPaystackSignature(req.body, signature)) {
    throw new ApiError(401, 'Invalid Paystack signature');
  }

  let event;
  try {
    event = JSON.parse(req.body.toString('utf8'));
  } catch {
    throw new ApiError(400, 'Invalid Paystack event payload');
  }
  if (!['charge.success', 'charge.failed'].includes(event.event)) {
    return res.status(200).json({ received: true });
  }

  await processPaystackWebhook(event);
  return res.status(200).json({ received: true });
});
