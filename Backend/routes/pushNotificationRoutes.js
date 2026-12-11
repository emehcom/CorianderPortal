import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import {
  deletePushSubscriptionSchema,
  pushSubscriptionSchema,
} from '../validators/pushNotificationValidator.js';
import {
  getPushConfig,
  registerPushSubscription,
  removePushSubscription,
} from '../controllers/pushNotificationController.js';

const router = Router();

router.get('/push/config', authenticate, getPushConfig);
router.post('/push/subscriptions', authenticate, validate(pushSubscriptionSchema), registerPushSubscription);
router.delete('/push/subscriptions', authenticate, validate(deletePushSubscriptionSchema), removePushSubscription);

export default router;
