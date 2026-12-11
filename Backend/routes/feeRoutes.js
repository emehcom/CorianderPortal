import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import {
  createFeePaymentSchema,
  createFeeScheduleSchema,
  verifyFeePaymentSchema,
} from '../validators/feeValidator.js';
import {
  createSchoolFeeSchedule,
  initializeStudentFeePayment,
  listSchoolFeeSchedules,
  verifyStudentFeePayment,
} from '../controllers/feeController.js';

const router = Router();

router.get('/fee-schedules', authenticate, authorize('admin'), listSchoolFeeSchedules);
router.post('/fee-schedules', authenticate, authorize('admin'), validate(createFeeScheduleSchema), createSchoolFeeSchedule);
router.post('/parent/students/:studentId/fees/:feeScheduleId/payments', authenticate, authorize('parent'), validate(createFeePaymentSchema), initializeStudentFeePayment);
router.post('/parent/payments/:reference/verify', authenticate, authorize('parent'), validate(verifyFeePaymentSchema), verifyStudentFeePayment);

export default router;
