import mongoose from 'mongoose';

const studentSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  admissionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Admission' },
  admissionNumber: { type: String, required: true },
  firstName: { type: String, required: true, trim: true },
  middleName: { type: String, trim: true, default: '' },
  lastName: { type: String, required: true, trim: true },
  dateOfBirth: { type: Date },
  gender: { type: String, enum: ['female', 'male'], required: true },
  division: { type: String, enum: ['secondary'], required: true },
  className: { type: String, trim: true, default: '' },
  photograph: { type: String, default: '' },
  admissionDate: { type: Date, default: Date.now },
  status: { type: String, enum: ['active', 'inactive', 'graduated', 'transferred'], default: 'active' },
}, { timestamps: true });

studentSchema.index({ schoolId: 1, admissionNumber: 1 }, { unique: true });
studentSchema.index(
  { schoolId: 1, userId: 1 },
  { unique: true, partialFilterExpression: { userId: { $type: 'objectId' } } },
);

export default mongoose.model('Student', studentSchema);
