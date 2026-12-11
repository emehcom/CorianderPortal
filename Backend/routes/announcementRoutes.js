import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import {
  announcementBodySchema,
  announcementParamsSchema,
} from '../validators/announcementValidator.js';
import {
  getAdminAnnouncements,
  getAnnouncementRecipients,
  getMyAnnouncements,
  patchAnnouncement,
  postAnnouncement,
  removeAnnouncement,
} from '../controllers/announcementController.js';

const router = Router();
const adminOnly = [authenticate, authorize('admin')];

router.get('/announcements', authenticate, getMyAnnouncements);
router.get('/announcements/recipients', ...adminOnly, getAnnouncementRecipients);
router.get('/announcements/manage', ...adminOnly, getAdminAnnouncements);
router.post('/announcements', ...adminOnly, validate(announcementBodySchema), postAnnouncement);
router.patch('/announcements/:announcementId', ...adminOnly, validate(announcementBodySchema), patchAnnouncement);
router.delete('/announcements/:announcementId', ...adminOnly, validate(announcementParamsSchema), removeAnnouncement);

export default router;
