import Announcement from '../models/Announcement.js';
import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

function serializeAnnouncement(announcement) {
  return {
    id: announcement.id,
    message: announcement.message,
    recipientIds: announcement.recipientIds.map((id) => id.toString()),
    durationHours: announcement.durationHours,
    expiresAt: announcement.expiresAt,
    createdAt: announcement.createdAt,
  };
}

async function validateRecipients({ schoolId, adminUserId, recipientIds }) {
  const recipients = await User.find({
    _id: { $in: recipientIds, $ne: adminUserId },
    schoolId,
    status: 'active',
  }).select('_id');
  if (recipients.length !== recipientIds.length) {
    throw new ApiError(400, 'One or more selected accounts are unavailable');
  }
  return recipients.map(({ _id }) => _id);
}

export async function listAnnouncementRecipients({ schoolId, adminUserId }) {
  return User.find({ schoolId, status: 'active', _id: { $ne: adminUserId } })
    .select('fullName email role')
    .sort({ role: 1, fullName: 1 })
    .lean()
    .then((users) => users.map((user) => ({
      id: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
      role: user.role,
    })));
}

export async function listAdminAnnouncements({ schoolId, adminUserId }) {
  const announcements = await Announcement.find({ schoolId, createdBy: adminUserId }).sort({ createdAt: -1 });
  return announcements.map(serializeAnnouncement);
}

export async function createAnnouncement({ schoolId, adminUserId, message, durationHours, recipientIds }) {
  const recipients = await validateRecipients({ schoolId, adminUserId, recipientIds });
  const announcement = await Announcement.create({
    schoolId,
    createdBy: adminUserId,
    message,
    recipientIds: recipients,
    durationHours,
    expiresAt: new Date(Date.now() + durationHours * 60 * 60 * 1000),
  });
  return serializeAnnouncement(announcement);
}

export async function updateAnnouncement({ schoolId, adminUserId, announcementId, message, durationHours, recipientIds }) {
  const announcement = await Announcement.findOne({
    _id: announcementId,
    schoolId,
    createdBy: adminUserId,
  });
  if (!announcement) throw new ApiError(404, 'Announcement not found');
  if (announcement.expiresAt <= new Date()) throw new ApiError(409, 'Expired announcements can only be deleted');

  const recipients = await validateRecipients({ schoolId, adminUserId, recipientIds });
  announcement.message = message;
  announcement.recipientIds = recipients;
  announcement.durationHours = durationHours;
  announcement.expiresAt = new Date(Date.now() + durationHours * 60 * 60 * 1000);
  await announcement.save();
  return serializeAnnouncement(announcement);
}

export async function deleteAnnouncement({ schoolId, adminUserId, announcementId }) {
  const announcement = await Announcement.findOneAndDelete({
    _id: announcementId,
    schoolId,
    createdBy: adminUserId,
  });
  if (!announcement) throw new ApiError(404, 'Announcement not found');
}

export async function listMyAnnouncements({ schoolId, userId }) {
  const announcements = await Announcement.find({
    schoolId,
    recipientIds: userId,
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 }).select('message expiresAt createdAt');
  return announcements.map((announcement) => ({
    id: announcement.id,
    message: announcement.message,
    expiresAt: announcement.expiresAt,
    createdAt: announcement.createdAt,
  }));
}
