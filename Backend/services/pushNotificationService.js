import * as webPush from 'web-push';
import ParentStudent from '../models/ParentStudent.js';
import PushSubscription from '../models/PushSubscription.js';
import User from '../models/User.js';
import { environment } from '../config/environment.js';

function isConfigured() {
  return Boolean(environment.vapidPublicKey && environment.vapidPrivateKey);
}

export function getPushConfiguration() {
  return {
    enabled: isConfigured(),
    publicKey: isConfigured() ? environment.vapidPublicKey : null,
  };
}

export async function savePushSubscription({ schoolId, userId, endpoint, keys }) {
  await PushSubscription.findOneAndUpdate(
    { endpoint },
    { schoolId, userId, endpoint, keys },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

export async function deletePushSubscription({ userId, endpoint }) {
  await PushSubscription.deleteOne({ userId, endpoint });
}

async function sendPushNotifications({ schoolId, recipientIds, payload }) {
  if (!isConfigured()) {
    return { configured: false, attempted: 0, sent: 0, failed: 0 };
  }

  try {
    webPush.setVapidDetails(
      environment.vapidSubject,
      environment.vapidPublicKey,
      environment.vapidPrivateKey,
    );
  } catch (error) {
    console.error('Could not configure Web Push delivery:', error.message);
    return {
      configured: true,
      attempted: 0,
      sent: 0,
      failed: 0,
      error: 'The server push credentials are invalid.',
    };
  }

  const subscriptions = await PushSubscription.find({
    schoolId,
    userId: { $in: recipientIds },
  }).lean();

  const results = await Promise.all(subscriptions.map(async (subscription) => {
    try {
      await webPush.sendNotification(subscription, JSON.stringify(payload));
      return 'sent';
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        try {
          await PushSubscription.deleteOne({ _id: subscription._id });
        } catch (cleanupError) {
          console.error('Could not remove an expired Web Push subscription:', cleanupError.message);
        }
      }
      return 'failed';
    }
  }));
  const sent = results.filter((result) => result === 'sent').length;
  return {
    configured: true,
    attempted: subscriptions.length,
    sent,
    failed: subscriptions.length - sent,
  };
}

export async function sendAnnouncementPush({ schoolId, recipientIds, announcement }) {
  return sendPushNotifications({
    schoolId,
    recipientIds,
    payload: {
      title: 'Coriander School announcement',
      body: announcement.message.slice(0, 600),
      url: '/portal',
      tag: `announcement-${announcement.id}`,
      expiresAt: announcement.expiresAt,
    },
  });
}

export async function sendAttendanceAbsencePush({ schoolId, studentIds, attendanceDate }) {
  if (!isConfigured() || !studentIds.length) {
    return { configured: isConfigured(), attempted: 0, sent: 0, failed: 0 };
  }

  const relationships = await ParentStudent.find({
    schoolId,
    studentId: { $in: studentIds },
    $or: [{ status: 'accepted' }, { status: { $exists: false } }],
  }).select('parentUserId').lean();
  const linkedParentIds = [...new Set(relationships.map(({ parentUserId }) => String(parentUserId)))];
  if (!linkedParentIds.length) return { configured: isConfigured(), attempted: 0, sent: 0, failed: 0 };

  const activeParents = await User.find({
    _id: { $in: linkedParentIds },
    schoolId,
    role: 'parent',
    status: 'active',
  }).select('_id').lean();
  return sendPushNotifications({
    schoolId,
    recipientIds: activeParents.map(({ _id }) => _id),
    payload: {
      title: 'Attendance alert',
      body: `An attendance record for a linked student was marked absent on ${attendanceDate}. Sign in to view attendance.`,
      url: '/portal',
    },
  });
}
