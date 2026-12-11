import mongoose from 'mongoose';

const staffSequenceSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
  year: { type: String, required: true, match: /^\d{4}$/ },
  value: { type: Number, min: 0, default: 0 },
});

staffSequenceSchema.index({ schoolId: 1, year: 1 }, { unique: true });

export default mongoose.model('StaffSequence', staffSequenceSchema);
