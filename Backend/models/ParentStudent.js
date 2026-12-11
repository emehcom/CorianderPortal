import mongoose from 'mongoose';

const parentStudentSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
  parentUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  relationship: { type: String, trim: true, default: 'guardian' },
  status: { type: String, enum: ['pending', 'accepted', 'rejected'], default: 'accepted' },
  requestedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  requestedAt: { type: Date, default: Date.now },
  respondedAt: { type: Date },
  permissions: {
    viewAcademic: { type: Boolean, default: true },
    viewFinance: { type: Boolean, default: true },
    submitAssignments: { type: Boolean, default: false },
  },
}, { timestamps: true });

parentStudentSchema.index({ schoolId: 1, parentUserId: 1, studentId: 1 }, { unique: true });

export default mongoose.model('ParentStudent', parentStudentSchema);
