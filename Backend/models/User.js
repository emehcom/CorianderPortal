import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
  fullName: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, lowercase: true, trim: true },
  registrationNumber: { type: String, uppercase: true, trim: true },
  password: { type: String, required: true, minlength: 10, select: false },
  role: { type: String, enum: ['admin', 'parent', 'teacher', 'principal', 'applicant', 'student'], required: true },
  phone: { type: String, trim: true, default: '' },
  profilePicture: { type: String, default: null, maxlength: 1_000_000 },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  passwordChangedAt: { type: Date },
}, { timestamps: true });

userSchema.index({ schoolId: 1, email: 1 }, { unique: true });
userSchema.index(
  { schoolId: 1, registrationNumber: 1 },
  { unique: true, partialFilterExpression: { registrationNumber: { $type: 'string' } } },
);

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.verifyPassword = function verifyPassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

export default mongoose.model('User', userSchema);
