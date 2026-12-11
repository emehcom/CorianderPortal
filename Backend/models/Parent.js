import mongoose from 'mongoose';

const parentSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
}, { timestamps: true });

parentSchema.index({ schoolId: 1, userId: 1 }, { unique: true });

export default mongoose.model('Parent', parentSchema);
