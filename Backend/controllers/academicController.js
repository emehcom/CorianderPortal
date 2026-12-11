import mongoose from 'mongoose';
import Admission from '../models/Admission.js';
import AuditLog from '../models/AuditLog.js';
import CourseOffering from '../models/CourseOffering.js';
import CourseRegistration from '../models/CourseRegistration.js';
import Student from '../models/Student.js';
import { registerStudentForCourse } from '../services/academicService.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { getReleasedCourseScore } from '../utils/getReleasedCourseScore.js';

export const studentDashboard = asyncHandler(async (req, res) => {
  const student = await Student.findOne({
    schoolId: req.user.schoolId,
    userId: req.user.id,
    status: 'active',
    division: 'secondary',
  }).select('admissionNumber firstName middleName lastName dateOfBirth gender division className admissionDate');
  if (!student) throw new ApiError(404, 'Student profile not found');

  const [admissions, courses, registrations] = await Promise.all([
    Admission.find({ schoolId: req.user.schoolId, applicantUserId: req.user.id })
      .sort({ createdAt: -1 })
      .populate({
        path: 'admissionSessionId',
        match: { schoolId: req.user.schoolId },
        select: 'year maxScore examDateTime admissionReleasedAt',
      })
      .select('examNumber registrationNumber examScore scoreRecordedAt qualificationStatus admissionSessionId'),
    CourseOffering.find({
      schoolId: req.user.schoolId,
      division: 'secondary',
      className: student.className,
      registrationOpen: true,
    }).sort({ academicYear: -1, term: 1, code: 1 }),
    CourseRegistration.find({ schoolId: req.user.schoolId, studentId: student._id })
      .populate({
        path: 'courseOfferingId',
        match: { schoolId: req.user.schoolId },
        select: 'academicYear term code name division className resultsReleasedAt',
      })
      .sort({ createdAt: -1 }),
  ]);

  const registeredIds = new Set(registrations.map((item) => String(item.courseOfferingId?._id)));
  const validRegistrations = registrations.filter((item) => item.courseOfferingId);
  const scoredRegistrations = validRegistrations.filter((item) => getReleasedCourseScore(item) !== undefined);
  const averageScore = scoredRegistrations.length
    ? Number((scoredRegistrations.reduce((total, item) => total + item.score, 0) / scoredRegistrations.length).toFixed(2))
    : null;

  return sendSuccess(res, 200, 'Student dashboard loaded', {
    student,
    admissions: admissions
      .filter((admission) => admission.admissionSessionId)
      .map((admission) => ({
        examNumber: admission.examNumber,
        registrationNumber: admission.registrationNumber,
        examScore: admission.examScore,
        scoreRecordedAt: admission.scoreRecordedAt,
        qualificationStatus: admission.qualificationStatus,
        year: admission.admissionSessionId.year,
        maxScore: admission.admissionSessionId.maxScore,
        examDateTime: admission.admissionSessionId.examDateTime,
        admissionReleasedAt: admission.admissionSessionId.admissionReleasedAt,
      })),
    availableCourses: courses
      .filter((course) => !registeredIds.has(String(course._id)))
      .map((course) => ({
        id: course.id,
        academicYear: course.academicYear,
        term: course.term,
        code: course.code,
        name: course.name,
      })),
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
    academicPerformance: {
      averageScore,
      scoredCourseCount: scoredRegistrations.length,
      registeredCourseCount: registrations.length,
    },
  });
});

export const registerForCourse = asyncHandler(async (req, res) => {
  const registration = await registerStudentForCourse({
    schoolId: req.user.schoolId,
    userId: req.user.id,
    courseId: req.validated.body.courseId,
  });
  return sendSuccess(res, 201, 'Course registered successfully', { registration });
});

export const listCourseOfferings = asyncHandler(async (req, res) => {
  const courses = await CourseOffering.find({ schoolId: req.user.schoolId, division: 'secondary' })
    .sort({ academicYear: -1, term: 1, division: 1, className: 1, code: 1 });
  const registrations = await CourseRegistration.find({
    schoolId: req.user.schoolId,
    courseOfferingId: { $in: courses.map((course) => course._id) },
  }).populate({
    path: 'studentId',
    match: { schoolId: req.user.schoolId },
    select: 'admissionNumber firstName middleName lastName',
  }).sort({ createdAt: 1 });
  const registrationsByCourse = new Map();
  for (const registration of registrations) {
    if (!registration.studentId) continue;
    const key = String(registration.courseOfferingId);
    const current = registrationsByCourse.get(key) || [];
    current.push({
      id: registration.id,
      student: {
        registrationNumber: registration.studentId.admissionNumber,
        fullName: [registration.studentId.firstName, registration.studentId.middleName, registration.studentId.lastName]
          .filter(Boolean)
          .join(' '),
      },
      score: registration.score,
    });
    registrationsByCourse.set(key, current);
  }

  return sendSuccess(res, 200, 'Course offerings loaded', {
    courses: courses.map((course) => ({
      id: course.id,
      academicYear: course.academicYear,
      term: course.term,
      code: course.code,
      name: course.name,
      division: course.division,
      className: course.className,
      registrationOpen: course.registrationOpen,
      examCompletedAt: course.examCompletedAt,
      resultsReleasedAt: course.resultsReleasedAt,
      registrations: registrationsByCourse.get(String(course._id)) || [],
    })),
  });
});

export const createCourseOffering = asyncHandler(async (req, res) => {
  const course = await CourseOffering.create({
    schoolId: req.user.schoolId,
    createdBy: req.user.id,
    ...req.validated.body,
  });
  await AuditLog.create({
    schoolId: req.user.schoolId,
    actorUserId: req.user.id,
    action: 'course.offering_created',
    resourceType: 'CourseOffering',
    resourceId: course._id,
    details: { code: course.code, academicYear: course.academicYear, term: course.term },
  });
  return sendSuccess(res, 201, 'Course offering created', { course });
});

export const updateCourseOffering = asyncHandler(async (req, res) => {
  const course = await CourseOffering.findOne({
    _id: req.validated.params.courseId,
    schoolId: req.user.schoolId,
  });
  if (!course) throw new ApiError(404, 'Course offering not found');
  if (course.examCompletedAt && req.validated.body.registrationOpen) {
    throw new ApiError(409, 'Course registration cannot be reopened after the exam is marked complete');
  }
  course.registrationOpen = req.validated.body.registrationOpen;
  await course.save();
  await AuditLog.create({
    schoolId: req.user.schoolId,
    actorUserId: req.user.id,
    action: 'course.registration_window_updated',
    resourceType: 'CourseOffering',
    resourceId: course._id,
    details: { registrationOpen: course.registrationOpen },
  });
  return sendSuccess(res, 200, 'Course registration settings updated', { course });
});

export const recordCourseScore = asyncHandler(async (req, res) => {
  const session = await mongoose.startSession();
  let registration;
  try {
    await session.withTransaction(async () => {
      const course = await CourseOffering.findOne({
        _id: req.validated.params.courseId,
        schoolId: req.user.schoolId,
      }).session(session);
      if (!course) throw new ApiError(404, 'Course offering not found');
      if (course.resultsReleasedAt) throw new ApiError(409, 'Course results have already been released');

      registration = await CourseRegistration.findOne({
        _id: req.validated.params.registrationId,
        schoolId: req.user.schoolId,
        courseOfferingId: req.validated.params.courseId,
      }).session(session);
      if (!registration) throw new ApiError(404, 'Course registration not found');

      const previousScore = registration.score;
      registration.score = req.validated.body.score;
      registration.scoreRecordedAt = new Date();
      registration.scoreRecordedBy = req.user.id;
      await registration.save({ session });
      course.updatedAt = new Date();
      await course.save({ session });
      await AuditLog.create([{
        schoolId: req.user.schoolId,
        actorUserId: req.user.id,
        action: 'course.score_recorded',
        resourceType: 'CourseRegistration',
        resourceId: registration._id,
        details: { previousScore: previousScore ?? null, score: registration.score },
      }], { session });
    });
  } finally {
    await session.endSession();
  }

  return sendSuccess(res, 200, 'Course score saved', { registration });
});
