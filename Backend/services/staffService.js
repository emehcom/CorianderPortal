import mongoose from 'mongoose';
import AuditLog from '../models/AuditLog.js';
import CourseOffering from '../models/CourseOffering.js';
import CourseRegistration from '../models/CourseRegistration.js';
import StaffProfile from '../models/StaffProfile.js';
import StaffSequence from '../models/StaffSequence.js';
import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { generateStaffNumber } from '../utils/generateStaffNumber.js';
import { validateCourseResultRelease } from '../utils/validateCourseResultRelease.js';

async function nextStaffNumber(schoolId, year) {
  try {
    const sequence = await StaffSequence.findOneAndUpdate(
      { schoolId, year },
      { $inc: { value: 1 } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );
    return generateStaffNumber(year, sequence.value);
  } catch (error) {
    if (error.code !== 11000) throw error;
    const sequence = await StaffSequence.findOneAndUpdate(
      { schoolId, year },
      { $inc: { value: 1 } },
      { new: true },
    );
    if (!sequence) throw error;
    return generateStaffNumber(year, sequence.value);
  }
}

export async function listStaffAccounts({ schoolId }) {
  const profiles = await StaffProfile.find({ schoolId })
    .populate({ path: 'userId', match: { schoolId, status: 'active' }, select: 'fullName email role' })
    .populate({
      path: 'assignedCourseIds',
      match: { schoolId, division: 'secondary' },
      select: 'academicYear term code name className',
    })
    .sort({ createdAt: -1 });

  return profiles.filter((profile) => profile.userId).map((profile) => ({
    id: profile.id,
    fullName: profile.userId.fullName,
    email: profile.userId.email,
    position: profile.position,
    assignedCourses: profile.assignedCourseIds.filter(Boolean).map((course) => ({
      id: course.id,
      academicYear: course.academicYear,
      term: course.term,
      code: course.code,
      name: course.name,
      className: course.className,
    })),
  }));
}

export async function createStaffAccount({ schoolId, adminUserId, fullName, email, position, courseOfferingIds }) {
  const courseIds = [...new Set(courseOfferingIds)];
  const courses = await CourseOffering.find({ schoolId, _id: { $in: courseIds } }).select('_id');
  if (courses.length !== courseIds.length) throw new ApiError(400, 'One or more selected courses are unavailable');

  if (await User.exists({ schoolId, email })) {
    throw new ApiError(409, 'An account already uses this email address');
  }

  const year = String(new Date().getFullYear());
  const loginCode = await nextStaffNumber(schoolId, year);
  const session = await mongoose.startSession();
  let created;
  try {
    await session.withTransaction(async () => {
      const [user] = await User.create([{
        schoolId,
        fullName,
        email,
        registrationNumber: loginCode,
        password: loginCode,
        role: position,
      }], { session });
      if (!(await user.verifyPassword(loginCode))) {
        throw new ApiError(500, 'Could not verify the generated staff password');
      }
      const [profile] = await StaffProfile.create([{
        schoolId,
        userId: user._id,
        position,
        assignedCourseIds: courseIds,
        createdBy: adminUserId,
      }], { session });
      await AuditLog.create([{
        schoolId,
        actorUserId: adminUserId,
        action: 'staff.account_created',
        resourceType: 'StaffProfile',
        resourceId: profile._id,
        details: { userId: user._id, email, position, courseOfferingIds: courseIds },
      }], { session });
      created = {
        id: profile.id,
        fullName: user.fullName,
        email: user.email,
        position: profile.position,
        loginCode,
        assignedCourses: courseIds,
      };
    });
  } catch (error) {
    if (error.code === 11000) throw new ApiError(409, 'An account already uses this email address or staff code');
    throw error;
  } finally {
    await session.endSession();
  }
  return created;
}

export async function resetStaffLogin({ schoolId, adminUserId, staffId }) {
  const session = await mongoose.startSession();
  let reset;
  try {
    await session.withTransaction(async () => {
      const profile = await StaffProfile.findOne({ _id: staffId, schoolId }).session(session);
      if (!profile) throw new ApiError(404, 'Staff account not found');

      const user = await User.findOne({
        _id: profile.userId,
        schoolId,
        status: 'active',
      }).select('+password').session(session);
      if (!user) throw new ApiError(404, 'Active staff account not found');
      if (!user.registrationNumber) throw new ApiError(409, 'Staff account has no login code');

      const loginCode = user.registrationNumber;
      user.password = loginCode;
      await user.save({ session });
      if (!(await user.verifyPassword(loginCode))) {
        throw new ApiError(500, 'Could not verify the reset staff password');
      }

      await AuditLog.create([{
        schoolId,
        actorUserId: adminUserId,
        action: 'staff.login_reset',
        resourceType: 'StaffProfile',
        resourceId: profile._id,
        details: { userId: user._id },
      }], { session });
      reset = {
        fullName: user.fullName,
        email: user.email,
        position: profile.position,
        loginCode,
      };
    });
  } finally {
    await session.endSession();
  }
  return reset;
}

export async function getAssignedCourse({ schoolId, userId, courseId }, session) {
  const profileQuery = StaffProfile.findOne({ schoolId, userId });
  if (session) profileQuery.session(session);
  const profile = await profileQuery;
  if (!profile || !profile.assignedCourseIds.some((id) => String(id) === String(courseId))) {
    throw new ApiError(403, 'You are not assigned to this course');
  }
  const courseQuery = CourseOffering.findOne({ _id: courseId, schoolId, division: 'secondary' });
  if (session) courseQuery.session(session);
  const course = await courseQuery;
  if (!course) throw new ApiError(404, 'Course not found');
  return course;
}

export async function getStaffDashboard({ schoolId, userId }) {
  const profile = await StaffProfile.findOne({ schoolId, userId })
    .populate({
      path: 'assignedCourseIds',
      match: { schoolId, division: 'secondary' },
      select: 'academicYear term code name division className registrationOpen examCompletedAt resultsReleasedAt',
      options: { sort: { academicYear: -1, term: 1, code: 1 } },
    });
  if (!profile) throw new ApiError(404, 'Staff profile not found');

  const courses = profile.assignedCourseIds.filter(Boolean);
  const registrations = await CourseRegistration.find({
    schoolId,
    courseOfferingId: { $in: courses.map((course) => course._id) },
  }).populate({
    path: 'studentId',
    match: { schoolId },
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

  return {
    position: profile.position,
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
  };
}

export async function markCourseExamCompleted({ schoolId, userId, courseId }) {
  const session = await mongoose.startSession();
  let course;
  try {
    await session.withTransaction(async () => {
      course = await getAssignedCourse({ schoolId, userId, courseId }, session);
      if (course.resultsReleasedAt) throw new ApiError(409, 'Course results have already been released');
      if (course.examCompletedAt) return;
      course.examCompletedAt = new Date();
      course.registrationOpen = false;
      await course.save({ session });
      await AuditLog.create([{
        schoolId,
        actorUserId: userId,
        action: 'course.exam_completed',
        resourceType: 'CourseOffering',
        resourceId: course._id,
        details: { code: course.code },
      }], { session });
    });
  } finally {
    await session.endSession();
  }
  return course;
}

export async function recordStaffCourseScore({ schoolId, userId, courseId, registrationId, score }) {
  const session = await mongoose.startSession();
  let registration;
  try {
    await session.withTransaction(async () => {
      const course = await getAssignedCourse({ schoolId, userId, courseId }, session);
      if (!course.examCompletedAt) throw new ApiError(409, 'Mark the course exam completed before entering results');
      if (course.resultsReleasedAt) throw new ApiError(409, 'Course results have already been released');
      registration = await CourseRegistration.findOne({
        _id: registrationId,
        schoolId,
        courseOfferingId: course._id,
      }).session(session);
      if (!registration) throw new ApiError(404, 'Course registration not found');

      const previousScore = registration.score;
      registration.score = score;
      registration.scoreRecordedAt = new Date();
      registration.scoreRecordedBy = userId;
      await registration.save({ session });
      course.updatedAt = new Date();
      await course.save({ session });
      await AuditLog.create([{
        schoolId,
        actorUserId: userId,
        action: 'course.score_recorded',
        resourceType: 'CourseRegistration',
        resourceId: registration._id,
        details: { previousScore: previousScore ?? null, score },
      }], { session });
    });
  } finally {
    await session.endSession();
  }
  return registration;
}

export async function releaseCourseResults({ schoolId, userId, courseId }) {
  const session = await mongoose.startSession();
  let course;
  try {
    await session.withTransaction(async () => {
      course = await getAssignedCourse({ schoolId, userId, courseId }, session);

      const registrations = await CourseRegistration.find({ schoolId, courseOfferingId: course._id })
        .select('score')
        .session(session);
      const registrationCount = validateCourseResultRelease({
        examCompletedAt: course.examCompletedAt,
        resultsReleasedAt: course.resultsReleasedAt,
        registrations,
      });

      course.resultsReleasedAt = new Date();
      await course.save({ session });
      await AuditLog.create([{
        schoolId,
        actorUserId: userId,
        action: 'course.results_released',
        resourceType: 'CourseOffering',
        resourceId: course._id,
        details: { code: course.code, registrationCount },
      }], { session });
    });
  } finally {
    await session.endSession();
  }
  return course;
}
