import {
  createAnnouncement,
  deleteAnnouncement,
  listAdminAnnouncements,
  listAnnouncementRecipients,
  listMyAnnouncements,
  updateAnnouncement,
} from '../services/announcementService.js';
import { sendAnnouncementPush } from '../services/pushNotificationService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

async function dispatchAnnouncementPush({ schoolId, announcement }) {
  try {
    return await sendAnnouncementPush({
      schoolId,
      recipientIds: announcement.recipientIds,
      announcement,
    });
  } catch (error) {
    console.error('Announcement was saved but push delivery could not be completed:', error.message);
    return {
      configured: true,
      attempted: 0,
      sent: 0,
      failed: 0,
      error: 'Announcement was saved, but push delivery could not be completed.',
    };
  }
}

export const getAnnouncementRecipients = asyncHandler(async (req, res) => {
  const recipients = await listAnnouncementRecipients({
    schoolId: req.user.schoolId,
    adminUserId: req.user.id,
  });
  return sendSuccess(res, 200, 'Announcement recipients loaded', { recipients });
});

export const getAdminAnnouncements = asyncHandler(async (req, res) => {
  const announcements = await listAdminAnnouncements({
    schoolId: req.user.schoolId,
    adminUserId: req.user.id,
  });
  return sendSuccess(res, 200, 'Announcements loaded', { announcements });
});

export const postAnnouncement = asyncHandler(async (req, res) => {
  const announcement = await createAnnouncement({
    schoolId: req.user.schoolId,
    adminUserId: req.user.id,
    ...req.validated.body,
  });
  const push = await dispatchAnnouncementPush({ schoolId: req.user.schoolId, announcement });
  return sendSuccess(res, 201, 'Announcement released', { announcement, push });
});

export const patchAnnouncement = asyncHandler(async (req, res) => {
  const announcement = await updateAnnouncement({
    schoolId: req.user.schoolId,
    adminUserId: req.user.id,
    announcementId: req.validated.params.announcementId,
    ...req.validated.body,
  });
  const push = await dispatchAnnouncementPush({ schoolId: req.user.schoolId, announcement });
  return sendSuccess(res, 200, 'Announcement updated', { announcement, push });
});

export const removeAnnouncement = asyncHandler(async (req, res) => {
  await deleteAnnouncement({
    schoolId: req.user.schoolId,
    adminUserId: req.user.id,
    announcementId: req.validated.params.announcementId,
  });
  return sendSuccess(res, 200, 'Announcement deleted', {});
});

export const getMyAnnouncements = asyncHandler(async (req, res) => {
  const announcements = await listMyAnnouncements({
    schoolId: req.user.schoolId,
    userId: req.user.id,
  });
  return sendSuccess(res, 200, 'Announcements loaded', { announcements });
});
