import mongoose from 'mongoose';

const feeScheduleSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  academicYear: { type: String, required: true, match: /^\d{4}\/\d{4}$/ },
  term: { type: String, enum: ['term1', 'term2', 'term3'], required: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, trim: true, default: '', maxlength: 500 },
  division: { type: String, enum: ['secondary'], required: true },
  className: { type: String, required: true, trim: true, maxlength: 80 },
  amountKobo: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  currency: { type: String, enum: ['NGN'], default: 'NGN' },
  active: { type: Boolean, default: true },
}, { timestamps: true });

feeScheduleSchema.index(
  { schoolId: 1, academicYear: 1, term: 1, division: 1, className: 1, name: 1 },
  { unique: true },
);

export default mongoose.model('FeeSchedule', feeScheduleSchema);
