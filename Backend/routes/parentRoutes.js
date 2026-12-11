import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import {
  createParentAccountSchema,
  parentStudentIdSchema,
  requestParentLinkSchema,
  respondToParentRequestSchema,
} from '../validators/parentValidator.js';
import {
  createParentLinkRequest,
  createStudentParentAccount,
  getStudentParentLinks,
  parentDashboard,
  parentStudentDetails,
  respondToStudentRequest,
} from '../controllers/parentController.js';

const router = Router();

router.get('/student/parents', authenticate, authorize('student'), getStudentParentLinks);
router.post('/student/parents', authenticate, authorize('student'), validate(createParentAccountSchema), createStudentParentAccount);
router.post('/student/parent-requests', authenticate, authorize('student'), validate(requestParentLinkSchema), createParentLinkRequest);
router.get('/parent/dashboard', authenticate, authorize('parent'), parentDashboard);
router.patch('/parent/requests/:requestId', authenticate, authorize('parent'), validate(respondToParentRequestSchema), respondToStudentRequest);
router.get('/parent/students/:studentId', authenticate, authorize('parent'), validate(parentStudentIdSchema), parentStudentDetails);

export default router;
