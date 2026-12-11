import mongoose from 'mongoose';

const attendanceRecordSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
  academicYear: { type: String, required: true },
  attendanceDate: { type: String, required: true },
  division: { type: String, enum: ['secondary'], required: true },
  className: { type: String, required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  courseOfferingId: { type: mongoose.Schema.Types.ObjectId, ref: 'CourseOffering', required: true },
  status: { type: String, enum: ['present', 'absent', 'late', 'excused'], required: true },
  markedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

attendanceRecordSchema.index({
  schoolId: 1,
  academicYear: 1,
  attendanceDate: 1,
  division: 1,
  className: 1,
  studentId: 1,
}, { unique: true });

attendanceRecordSchema.index({ schoolId: 1, attendanceDate: 1, division: 1, className: 1 });
attendanceRecordSchema.index({ schoolId: 1, studentId: 1, attendanceDate: -1 });

export default mongoose.model('AttendanceRecord', attendanceRecordSchema);
