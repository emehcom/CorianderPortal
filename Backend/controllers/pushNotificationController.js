import {
  deletePushSubscription,
  getPushConfiguration,
  savePushSubscription,
} from '../services/pushNotificationService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const getPushConfig = asyncHandler(async (_req, res) => {
  return sendSuccess(res, 200, 'Push notification configuration loaded', { push: getPushConfiguration() });
});

export const registerPushSubscription = asyncHandler(async (req, res) => {
  await savePushSubscription({
    schoolId: req.user.schoolId,
    userId: req.user.id,
    ...req.validated.body,
  });
  return sendSuccess(res, 200, 'This browser is registered for push notifications', {});
});

export const removePushSubscription = asyncHandler(async (req, res) => {
  await deletePushSubscription({
    userId: req.user.id,
    endpoint: req.validated.body.endpoint,
  });
  return sendSuccess(res, 200, 'This browser was removed from push notifications', {});
});
