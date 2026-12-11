import mongoose from 'mongoose';

const feePaymentSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
  parentUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  feeScheduleId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeeSchedule', required: true },
  reference: { type: String, required: true, unique: true },
  provider: { type: String, enum: ['paystack'], default: 'paystack' },
  amountKobo: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  currency: { type: String, enum: ['NGN'], default: 'NGN' },
  status: { type: String, enum: ['pending', 'paid', 'failed'], default: 'pending' },
  authorizationUrl: { type: String, required: true },
  paidAt: { type: Date },
}, { timestamps: true });

feePaymentSchema.index({ schoolId: 1, studentId: 1, feeScheduleId: 1, status: 1 });
feePaymentSchema.index({ schoolId: 1, parentUserId: 1, createdAt: -1 });
feePaymentSchema.index(
  { schoolId: 1, studentId: 1, feeScheduleId: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } },
);

export default mongoose.model('FeePayment', feePaymentSchema);
