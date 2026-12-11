import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import {
  createCourseOfferingSchema,
  recordCourseScoreSchema,
  studentCourseRegistrationSchema,
  updateCourseOfferingSchema,
} from '../validators/academicValidator.js';
import {
  createCourseOffering,
  listCourseOfferings,
  recordCourseScore,
  registerForCourse,
  studentDashboard,
  updateCourseOffering,
} from '../controllers/academicController.js';

const router = Router();

router.get('/student/dashboard', authenticate, authorize('student'), studentDashboard);
router.post('/student/courses', authenticate, authorize('student'), validate(studentCourseRegistrationSchema), registerForCourse);
router.get('/courses', authenticate, authorize('admin'), listCourseOfferings);
router.post('/courses', authenticate, authorize('admin'), validate(createCourseOfferingSchema), createCourseOffering);
router.patch('/courses/:courseId', authenticate, authorize('admin'), validate(updateCourseOfferingSchema), updateCourseOffering);
router.patch('/courses/:courseId/registrations/:registrationId', authenticate, authorize('admin'), validate(recordCourseScoreSchema), recordCourseScore);

export default router;
