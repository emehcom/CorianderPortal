import mongoose from 'mongoose';

const admissionSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
  parentUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  applicantUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  admissionSessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'AdmissionSession' },
  examNumber: { type: String, trim: true },
  registrationNumber: { type: String, uppercase: true, trim: true },
  applicant: {
    firstName: { type: String, required: true, trim: true },
    middleName: { type: String, trim: true, default: '' },
    lastName: { type: String, required: true, trim: true },
    dateOfBirth: { type: Date, required: true },
    gender: { type: String, enum: ['female', 'male'], required: true },
  },
  requestedDivision: { type: String, enum: ['secondary'], required: true },
  requestedClass: { type: String, required: true, trim: true },
  previousSchool: { type: String, trim: true, default: '' },
  documents: [{ name: String, storageKey: String, mimeType: String }],
  status: {
    type: String,
    enum: ['pending', 'under_review', 'approved', 'rejected', 'more_information'],
    default: 'pending',
  },
  examScore: { type: Number, min: 0 },
  scoreRecordedAt: Date,
  scoreRecordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  qualificationStatus: {
    type: String,
    enum: ['pending', 'qualified', 'not_qualified'],
    default: 'pending',
  },
  review: {
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: Date,
    note: { type: String, default: '' },
  },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student' },
}, { timestamps: true });

admissionSchema.index({ schoolId: 1, parentUserId: 1, createdAt: -1 });
admissionSchema.index(
  { schoolId: 1, admissionSessionId: 1, examNumber: 1 },
  { unique: true, partialFilterExpression: { examNumber: { $type: 'string' } } },
);
admissionSchema.index(
  { schoolId: 1, admissionSessionId: 1, applicantUserId: 1 },
  { unique: true, partialFilterExpression: { applicantUserId: { $type: 'objectId' } } },
);
admissionSchema.index({ schoolId: 1, status: 1, createdAt: -1 });
admissionSchema.index(
  { schoolId: 1, registrationNumber: 1 },
  { unique: true, partialFilterExpression: { registrationNumber: { $type: 'string' } } },
);

export default mongoose.model('Admission', admissionSchema);
