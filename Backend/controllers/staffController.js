import {
  createStaffAccount,
  getStaffDashboard,
  listStaffAccounts,
  markCourseExamCompleted,
  recordStaffCourseScore,
  resetStaffLogin,
  releaseCourseResults,
} from '../services/staffService.js';
import { getStaffAttendanceRegister, saveStaffAttendance } from '../services/attendanceService.js';
import { sendAttendanceAbsencePush } from '../services/pushNotificationService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const listStaff = asyncHandler(async (req, res) => {
  const staff = await listStaffAccounts({ schoolId: req.user.schoolId });
  return sendSuccess(res, 200, 'Staff accounts loaded', { staff });
});

export const createStaff = asyncHandler(async (req, res) => {
  const staff = await createStaffAccount({
    schoolId: req.user.schoolId,
    adminUserId: req.user.id,
    ...req.validated.body,
  });
  return sendSuccess(res, 201, 'Staff account created', { staff });
});

export const resetStaffCredentials = asyncHandler(async (req, res) => {
  const staff = await resetStaffLogin({
    schoolId: req.user.schoolId,
    adminUserId: req.user.id,
    staffId: req.validated.params.staffId,
  });
  return sendSuccess(res, 200, 'Staff login credentials reissued', { staff });
});

export const staffDashboard = asyncHandler(async (req, res) => {
  const dashboard = await getStaffDashboard({
    schoolId: req.user.schoolId,
    userId: req.user.id,
  });
  return sendSuccess(res, 200, 'Staff dashboard loaded', dashboard);
});

export const staffAttendanceRegister = asyncHandler(async (req, res) => {
  const register = await getStaffAttendanceRegister({
    schoolId: req.user.schoolId,
    userId: req.user.id,
    courseId: req.validated.query.courseId,
    attendanceDate: req.validated.query.date,
  });
  return sendSuccess(res, 200, 'Attendance register loaded', { register });
});

export const saveStaffAttendanceRegister = asyncHandler(async (req, res) => {
  const { savedCount, newlyAbsentStudentIds } = await saveStaffAttendance({
    schoolId: req.user.schoolId,
    userId: req.user.id,
    courseId: req.validated.body.courseId,
    attendanceDate: req.validated.body.date,
    records: req.validated.body.records,
  });
  let notifications;
  try {
    notifications = await sendAttendanceAbsencePush({
      schoolId: req.user.schoolId,
      studentIds: newlyAbsentStudentIds,
      attendanceDate: req.validated.body.date,
    });
  } catch (error) {
    console.error('Attendance was saved but parent push delivery could not be completed:', error.message);
    notifications = {
      configured: true,
      attempted: 0,
      sent: 0,
      failed: 0,
      error: 'Attendance was saved, but parent push delivery could not be completed.',
    };
  }
  return sendSuccess(res, 200, 'Attendance saved', {
    savedCount,
    newlyAbsentCount: newlyAbsentStudentIds.length,
    notifications,
  });
});

export const completeStaffCourseExam = asyncHandler(async (req, res) => {
  const course = await markCourseExamCompleted({
    schoolId: req.user.schoolId,
    userId: req.user.id,
    courseId: req.validated.params.courseId,
  });
  return sendSuccess(res, 200, 'Course exam marked complete', { course });
});

export const recordStaffScore = asyncHandler(async (req, res) => {
  const registration = await recordStaffCourseScore({
    schoolId: req.user.schoolId,
    userId: req.user.id,
    courseId: req.validated.params.courseId,
    registrationId: req.validated.params.registrationId,
    score: req.validated.body.score,
  });
  return sendSuccess(res, 200, 'Course result saved', { registration });
});

export const publishStaffCourseResults = asyncHandler(async (req, res) => {
  const course = await releaseCourseResults({
    schoolId: req.user.schoolId,
    userId: req.user.id,
    courseId: req.validated.params.courseId,
  });
  return sendSuccess(res, 200, 'Course results released', { course });
});
