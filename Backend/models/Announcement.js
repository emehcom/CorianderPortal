import mongoose from 'mongoose';

const announcementSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  message: { type: String, required: true, trim: true, maxlength: 5000 },
  recipientIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }],
  durationHours: { type: Number, required: true, min: 1, max: 8760 },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });

announcementSchema.index({ schoolId: 1, createdBy: 1, createdAt: -1 });
announcementSchema.index({ schoolId: 1, recipientIds: 1, expiresAt: 1 });

export default mongoose.model('Announcement', announcementSchema);
