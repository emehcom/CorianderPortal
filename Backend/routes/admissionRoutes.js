import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import {
  admissionSessionIdSchema,
  createAdmissionSessionSchema,
  createApplicantAdmissionSchema,
  publicAdmissionSessionSchema,
  proceedToSchoolSchema,
  recordAdmissionScoreSchema,
  recordAdmissionScoresSchema,
  updateAdmissionSessionSchema,
} from '../validators/admissionValidator.js';
import {
  applicantDashboard,
  createSession,
  dashboard,
  getOpenAdmissionSession,
  listAdmissions,
  listAdmissionSessions,
  listSessionApplicants,
  proceedToSchoolAccount,
  saveApplicantScore,
  saveApplicantScores,
  submitPublicApplication,
  updateSession,
} from '../controllers/admissionController.js';

const router = Router();
const applicationLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false });
router.get('/admission-sessions/open/:schoolSlug', validate(publicAdmissionSessionSchema), getOpenAdmissionSession);
router.post('/public/admissions', applicationLimiter, validate(createApplicantAdmissionSchema), submitPublicApplication);
router.get('/applicant/dashboard', authenticate, authorize('applicant'), applicantDashboard);
router.post('/applicant/proceed-to-school', authenticate, authorize('applicant'), validate(proceedToSchoolSchema), proceedToSchoolAccount);
router.get('/dashboard', authenticate, authorize('admin'), dashboard);
router.get('/admissions', authenticate, authorize('admin'), listAdmissions);
router.get('/admission-sessions', authenticate, authorize('admin'), listAdmissionSessions);
router.post('/admission-sessions', authenticate, authorize('admin'), validate(createAdmissionSessionSchema), createSession);
router.patch('/admission-sessions/:sessionId', authenticate, authorize('admin'), validate(updateAdmissionSessionSchema), updateSession);
router.get('/admission-sessions/:sessionId/applicants', authenticate, authorize('admin'), validate(admissionSessionIdSchema), listSessionApplicants);
router.patch('/admission-sessions/:sessionId/scores', authenticate, authorize('admin'), validate(recordAdmissionScoresSchema), saveApplicantScores);
router.patch('/admission-sessions/:sessionId/applicants/:admissionId/score', authenticate, authorize('admin'), validate(recordAdmissionScoreSchema), saveApplicantScore);

export default router;
