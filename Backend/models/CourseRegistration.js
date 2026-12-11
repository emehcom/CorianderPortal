import mongoose from 'mongoose';

const courseRegistrationSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  courseOfferingId: { type: mongoose.Schema.Types.ObjectId, ref: 'CourseOffering', required: true },
  score: { type: Number, min: 0, max: 100 },
  scoreRecordedAt: Date,
  scoreRecordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

courseRegistrationSchema.index(
  { schoolId: 1, studentId: 1, courseOfferingId: 1 },
  { unique: true },
);

export default mongoose.model('CourseRegistration', courseRegistrationSchema);
