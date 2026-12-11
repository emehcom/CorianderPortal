import mongoose from 'mongoose';

const admissionSessionSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  year: { type: String, required: true, match: /^\d{4}$/ },
  cutOffMark: { type: Number, required: true, min: 0, default: 0 },
  cutOffMarkConfigured: { type: Boolean, default: false },
  maxScore: { type: Number, required: true, min: 1, default: 100 },
  applicationStartsAt: { type: Date, default: null },
  applicationEndsAt: { type: Date, default: null },
  applicationsClosedAt: { type: Date, default: null },
  examDateTime: { type: Date, default: null },
  examDurationMinutes: { type: Number, required: true, min: 1, default: 120 },
  examLocation: { type: String, trim: true, default: '' },
  admissionReleasedAt: { type: Date, default: null },
  status: {
    type: String,
    enum: ['draft', 'application_open', 'exam_completed', 'closed'],
    default: 'draft',
  },
  lastExamSequence: { type: Number, min: 0, default: 0 },
  lastRegistrationSequence: { type: Number, min: 0, default: 0 },
}, { timestamps: true });

admissionSessionSchema.index({ schoolId: 1, year: 1 }, { unique: true });
admissionSessionSchema.index(
  { schoolId: 1 },
  { unique: true, partialFilterExpression: { status: 'application_open' } },
);

export default mongoose.model('AdmissionSession', admissionSessionSchema);
