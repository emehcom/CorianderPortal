import { Router } from 'express';
import { adminAttendanceReport } from '../controllers/attendanceController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { adminAttendanceReportSchema } from '../validators/attendanceValidator.js';

const router = Router();

router.get('/admin/attendance', authenticate, authorize('admin'), validate(adminAttendanceReportSchema), adminAttendanceReport);

export default router;
