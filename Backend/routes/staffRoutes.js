import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import {
  createStaffAccountSchema,
  staffAttendanceQuerySchema,
  staffAttendanceSchema,
  staffCourseParamsSchema,
  staffProfileParamsSchema,
  staffRegistrationScoreSchema,
} from '../validators/staffValidator.js';
import {
  completeStaffCourseExam,
  createStaff,
  listStaff,
  publishStaffCourseResults,
  recordStaffScore,
  resetStaffCredentials,
  staffDashboard,
  staffAttendanceRegister,
  saveStaffAttendanceRegister,
} from '../controllers/staffController.js';

const router = Router();
const staffRoles = authorize('teacher', 'principal');

router.get('/staff', authenticate, authorize('admin'), listStaff);
router.post('/staff', authenticate, authorize('admin'), validate(createStaffAccountSchema), createStaff);
router.post('/staff/:staffId/reset-login', authenticate, authorize('admin'), validate(staffProfileParamsSchema), resetStaffCredentials);
router.get('/staff/dashboard', authenticate, staffRoles, staffDashboard);
router.get('/staff/attendance', authenticate, staffRoles, validate(staffAttendanceQuerySchema), staffAttendanceRegister);
router.put('/staff/attendance', authenticate, staffRoles, validate(staffAttendanceSchema), saveStaffAttendanceRegister);
router.patch('/staff/courses/:courseId/exam-completed', authenticate, staffRoles, validate(staffCourseParamsSchema), completeStaffCourseExam);
router.patch('/staff/courses/:courseId/registrations/:registrationId', authenticate, staffRoles, validate(staffRegistrationScoreSchema), recordStaffScore);
router.post('/staff/courses/:courseId/results/release', authenticate, staffRoles, validate(staffCourseParamsSchema), publishStaffCourseResults);

export default router;
