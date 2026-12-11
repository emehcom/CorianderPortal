import mongoose from 'mongoose';

const staffProfileSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  position: { type: String, enum: ['teacher', 'principal'], required: true },
  assignedCourseIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'CourseOffering' }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

staffProfileSchema.index({ schoolId: 1, userId: 1 }, { unique: true });
staffProfileSchema.index({ schoolId: 1, assignedCourseIds: 1 });

export default mongoose.model('StaffProfile', staffProfileSchema);
