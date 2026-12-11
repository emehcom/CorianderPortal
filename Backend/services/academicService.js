import mongoose from 'mongoose';
import AuditLog from '../models/AuditLog.js';
import CourseOffering from '../models/CourseOffering.js';
import CourseRegistration from '../models/CourseRegistration.js';
import Student from '../models/Student.js';
import { ApiError } from '../utils/ApiError.js';

export async function registerStudentForCourse({ schoolId, userId, courseId }) {
  const transaction = await mongoose.startSession();
  let registration;

  try {
    await transaction.withTransaction(async () => {
      const student = await Student.findOne({
        schoolId,
        userId,
        status: 'active',
      }).session(transaction);
      if (!student) throw new ApiError(404, 'Student profile not found');

      const course = await CourseOffering.findOne({
        _id: courseId,
        schoolId,
        division: student.division,
        className: student.className,
        registrationOpen: true,
      }).session(transaction);
      if (!course) throw new ApiError(409, 'This course is not open to your class for registration');

      registration = await CourseRegistration.findOne({
        schoolId,
        studentId: student._id,
        courseOfferingId: course._id,
      }).session(transaction);

      if (!registration) {
        [registration] = await CourseRegistration.create([{
          schoolId,
          studentId: student._id,
          courseOfferingId: course._id,
        }], { session: transaction });
        await AuditLog.create([{
          schoolId,
          actorUserId: userId,
          action: 'course.student_registered',
          resourceType: 'CourseRegistration',
          resourceId: registration._id,
          details: { courseOfferingId: course._id },
        }], { session: transaction });
      }
    });
  } finally {
    await transaction.endSession();
  }

  return registration;
}
