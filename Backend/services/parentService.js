import mongoose from 'mongoose';
import Admission from '../models/Admission.js';
import AuditLog from '../models/AuditLog.js';
import CourseRegistration from '../models/CourseRegistration.js';
import Parent from '../models/Parent.js';
import ParentStudent from '../models/ParentStudent.js';
import Student from '../models/Student.js';
import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { getReleasedCourseScore } from '../utils/getReleasedCourseScore.js';

const activeLinkFilter = {
  $or: [{ status: 'accepted' }, { status: { $exists: false } }],
};

async function findStudentForUser({ schoolId, userId, registrationNumber }, session) {
  const student = await Student.findOne({
    schoolId,
    userId,
    status: 'active',
    division: 'secondary',
  }).session(session);
  if (!student || student.admissionNumber !== registrationNumber) {
    throw new ApiError(403, 'The registration number does not match your student account');
  }
  return student;
}

export async function createParentAccount({ schoolId, studentUserId, registrationNumber, parentName, parentEmail, password }) {
  const session = await mongoose.startSession();
  let created;
  try {
    await session.withTransaction(async () => {
      const student = await findStudentForUser({ schoolId, userId: studentUserId, registrationNumber }, session);
      if (parentEmail === (await User.findOne({ _id: studentUserId, schoolId }).select('email').session(session))?.email) {
        throw new ApiError(409, 'Use a different email address for the parent account');
      }

      const existingUser = await User.findOne({ schoolId, email: parentEmail }).session(session);
      if (existingUser) {
        const message = existingUser.role === 'parent'
          ? 'This email already belongs to a parent account. Use the existing-parent request option.'
          : 'An account already uses this email';
        throw new ApiError(409, message);
      }

      const [parentUser] = await User.create([{
        schoolId,
        fullName: parentName,
        email: parentEmail,
        password,
        role: 'parent',
      }], { session });
      await Parent.create([{ schoolId, userId: parentUser._id }], { session });
      const [relationship] = await ParentStudent.create([{
        schoolId,
        parentUserId: parentUser._id,
        studentId: student._id,
        relationship: 'parent',
        status: 'accepted',
        requestedByUserId: studentUserId,
        respondedAt: new Date(),
      }], { session });
      await AuditLog.create([{
        schoolId,
        actorUserId: studentUserId,
        action: 'parent.account_created',
        resourceType: 'Parent',
        resourceId: parentUser._id,
        details: { studentId: student._id, parentEmail },
      }], { session });

      created = { parentEmail: parentUser.email, relationshipId: relationship.id };
    });
  } finally {
    await session.endSession();
  }
  return created;
}

export async function requestParentLink({ schoolId, studentUserId, parentEmail }) {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const student = await Student.findOne({ schoolId, userId: studentUserId, status: 'active', division: 'secondary' }).session(session);
      if (!student) throw new ApiError(404, 'Student profile not found');
      const parentUser = await User.findOne({ schoolId, email: parentEmail, role: 'parent', status: 'active' }).session(session);
      if (!parentUser) throw new ApiError(404, 'No active parent account was found for this email');
      if (String(parentUser._id) === String(studentUserId)) throw new ApiError(409, 'A student cannot be their own parent');

      const parentProfile = await Parent.findOne({ schoolId, userId: parentUser._id }).session(session);
      if (!parentProfile) await Parent.create([{ schoolId, userId: parentUser._id }], { session });

      const existing = await ParentStudent.findOne({
        schoolId,
        parentUserId: parentUser._id,
        studentId: student._id,
      }).session(session);
      if (existing && (!existing.status || existing.status === 'accepted')) {
        throw new ApiError(409, 'This parent is already linked to your account');
      }
      if (existing?.status === 'pending') throw new ApiError(409, 'A parent request is already awaiting a response');

      if (existing) {
        existing.status = 'pending';
        existing.requestedByUserId = studentUserId;
        existing.requestedAt = new Date();
        existing.respondedAt = undefined;
        await existing.save({ session });
        result = { requestId: existing.id, parentName: parentUser.fullName };
      } else {
        const [request] = await ParentStudent.create([{
          schoolId,
          parentUserId: parentUser._id,
          studentId: student._id,
          relationship: 'parent',
          status: 'pending',
          requestedByUserId: studentUserId,
        }], { session });
        result = { requestId: request.id, parentName: parentUser.fullName };
      }

      await AuditLog.create([{
        schoolId,
        actorUserId: studentUserId,
        action: 'parent.link_requested',
        resourceType: 'ParentStudent',
        resourceId: result.requestId,
        details: { studentId: student._id, parentUserId: parentUser._id },
      }], { session });
    });
  } finally {
    await session.endSession();
  }
  return result;
}

export async function respondToParentRequest({ schoolId, parentUserId, requestId, decision }) {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const relationship = await ParentStudent.findOne({
        _id: requestId,
        schoolId,
        parentUserId,
        status: 'pending',
      }).session(session)
        .populate({ path: 'studentId', match: { schoolId, division: 'secondary' }, select: 'admissionNumber firstName middleName lastName' });
      if (!relationship || !relationship.studentId) throw new ApiError(404, 'Pending student request not found');

      relationship.status = decision === 'accept' ? 'accepted' : 'rejected';
      relationship.respondedAt = new Date();
      await relationship.save({ session });
      await AuditLog.create([{
        schoolId,
        actorUserId: parentUserId,
        action: decision === 'accept' ? 'parent.link_accepted' : 'parent.link_declined',
        resourceType: 'ParentStudent',
        resourceId: relationship._id,
        details: { studentId: relationship.studentId._id },
      }], { session });
      result = {
        requestId: relationship.id,
        status: relationship.status,
        studentRegistrationNumber: relationship.studentId.admissionNumber,
      };
    });
  } finally {
    await session.endSession();
  }
  return result;
}

export async function listStudentParentLinks({ schoolId, studentUserId }) {
  const student = await Student.findOne({ schoolId, userId: studentUserId, status: 'active', division: 'secondary' });
  if (!student) throw new ApiError(404, 'Student profile not found');
  const relationships = await ParentStudent.find({ schoolId, studentId: student._id })
    .populate({ path: 'parentUserId', match: { schoolId, role: 'parent' }, select: 'fullName email' })
    .sort({ createdAt: -1 });
  return relationships.filter((item) => item.parentUserId).map((item) => ({
    id: item.id,
    parentName: item.parentUserId.fullName,
    parentEmail: item.parentUserId.email,
    status: item.status || 'accepted',
    requestedAt: item.requestedAt,
  }));
}

export async function getParentDashboard({ schoolId, parentUserId }) {
  const [relationships, requests] = await Promise.all([
    ParentStudent.find({
      schoolId,
      parentUserId,
      ...activeLinkFilter,
    }).populate({ path: 'studentId', match: { schoolId, division: 'secondary' }, select: 'admissionNumber firstName middleName lastName division className' }),
    ParentStudent.find({ schoolId, parentUserId, status: 'pending' })
      .populate({ path: 'studentId', match: { schoolId, division: 'secondary' }, select: 'admissionNumber firstName middleName lastName division className' })
      .sort({ requestedAt: -1 }),
  ]);
  return {
    students: relationships.filter((item) => item.studentId).map(({ studentId }) => ({
      id: studentId.id,
      registrationNumber: studentId.admissionNumber,
      fullName: [studentId.firstName, studentId.middleName, studentId.lastName].filter(Boolean).join(' '),
      division: studentId.division,
      className: studentId.className,
    })),
    requests: requests.filter((item) => item.studentId).map((item) => ({
      id: item.id,
      registrationNumber: item.studentId.admissionNumber,
      fullName: [item.studentId.firstName, item.studentId.middleName, item.studentId.lastName].filter(Boolean).join(' '),
      division: item.studentId.division,
      className: item.studentId.className,
      requestedAt: item.requestedAt,
    })),
  };
}

export async function getParentStudentAcademicDetails({ schoolId, parentUserId, studentId }) {
  const relationship = await ParentStudent.findOne({
    schoolId,
    parentUserId,
    studentId,
    ...activeLinkFilter,
  });
  if (!relationship) throw new ApiError(404, 'Student is not linked to this parent account');

  const student = await Student.findOne({ _id: studentId, schoolId, status: 'active', division: 'secondary' })
    .select('admissionNumber firstName middleName lastName dateOfBirth gender division className admissionDate');
  if (!student) throw new ApiError(404, 'Student profile not found');

  const admissionsQuery = student.userId
    ? Admission.find({ schoolId, applicantUserId: student.userId, requestedDivision: 'secondary' })
      .populate({ path: 'admissionSessionId', match: { schoolId }, select: 'year maxScore admissionReleasedAt' })
      .select('examNumber examScore qualificationStatus admissionSessionId')
    : Promise.resolve([]);
  const [registrations, admissions] = await Promise.all([
    CourseRegistration.find({ schoolId, studentId: student._id })
      .populate({ path: 'courseOfferingId', match: { schoolId }, select: 'academicYear term code name resultsReleasedAt' })
      .sort({ createdAt: -1 }),
    admissionsQuery,
  ]);

  const validRegistrations = registrations.filter((item) => item.courseOfferingId);
  const scored = validRegistrations.filter((item) => getReleasedCourseScore(item) !== undefined);
  const averageScore = scored.length
    ? Number((scored.reduce((total, item) => total + item.score, 0) / scored.length).toFixed(2))
    : null;
  const termStats = new Map();
  for (const registration of validRegistrations) {
    const course = registration.courseOfferingId;
    const key = `${course.academicYear}:${course.term}`;
    const term = termStats.get(key) || {
      academicYear: course.academicYear,
      term: course.term,
      registeredCourseCount: 0,
      scoredCourseCount: 0,
      totalScore: 0,
    };
    term.registeredCourseCount += 1;
    const releasedScore = getReleasedCourseScore(registration);
    if (releasedScore !== undefined) {
      term.scoredCourseCount += 1;
      term.totalScore += releasedScore;
    }
    termStats.set(key, term);
  }

  return {
    student,
    academicPerformance: {
      averageScore,
      scoredCourseCount: scored.length,
      registeredCourseCount: validRegistrations.length,
      terms: [...termStats.values()].map(({ totalScore, ...term }) => ({
        ...term,
        averageScore: term.scoredCourseCount ? Number((totalScore / term.scoredCourseCount).toFixed(2)) : null,
      })),
    },
    courseRegistrations: validRegistrations.map((item) => ({
      id: item.id,
      resultsReleased: Boolean(item.courseOfferingId.resultsReleasedAt),
      course: {
        academicYear: item.courseOfferingId.academicYear,
        term: item.courseOfferingId.term,
        code: item.courseOfferingId.code,
        name: item.courseOfferingId.name,
      },
      score: getReleasedCourseScore(item),
      scoreRecordedAt: item.courseOfferingId.resultsReleasedAt ? item.scoreRecordedAt : undefined,
    })),
    admissions: admissions.filter((item) => item.admissionSessionId).map((item) => ({
      examNumber: item.examNumber,
      examScore: item.examScore,
      qualificationStatus: item.admissionSessionId.admissionReleasedAt ? item.qualificationStatus : 'pending',
      year: item.admissionSessionId.year,
      maxScore: item.admissionSessionId.maxScore,
      admissionReleasedAt: item.admissionSessionId.admissionReleasedAt,
    })),
  };
}
