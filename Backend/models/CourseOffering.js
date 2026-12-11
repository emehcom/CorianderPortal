import mongoose from 'mongoose';

const courseOfferingSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  academicYear: { type: String, required: true, match: /^\d{4}\/\d{4}$/ },
  term: { type: String, enum: ['term1', 'term2', 'term3'], required: true },
  code: { type: String, required: true, uppercase: true, trim: true, maxlength: 20 },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  division: { type: String, enum: ['secondary'], required: true },
  className: { type: String, required: true, trim: true, maxlength: 80 },
  registrationOpen: { type: Boolean, default: true },
  examCompletedAt: { type: Date, default: null },
  resultsReleasedAt: { type: Date, default: null },
}, { timestamps: true });

courseOfferingSchema.index(
  { schoolId: 1, academicYear: 1, term: 1, division: 1, className: 1, code: 1 },
  { unique: true },
);

export default mongoose.model('CourseOffering', courseOfferingSchema);
