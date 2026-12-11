import { getAdminAttendanceReport } from '../services/attendanceService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const adminAttendanceReport = asyncHandler(async (req, res) => {
  const report = await getAdminAttendanceReport({
    schoolId: req.user.schoolId,
    ...req.validated.query,
  });
  return sendSuccess(res, 200, 'Attendance report loaded', { report });
});
