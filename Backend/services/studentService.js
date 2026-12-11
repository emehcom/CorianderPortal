import mongoose from 'mongoose';
import Admission from '../models/Admission.js';
import AdmissionSession from '../models/AdmissionSession.js';
import AuditLog from '../models/AuditLog.js';
import Student from '../models/Student.js';
import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

export async function proceedToSchool({ schoolId, applicantUserId, admissionId }) {
  const transaction = await mongoose.startSession();
  let result;

  try {
    await transaction.withTransaction(async () => {
      const user = await User.findOne({
        _id: applicantUserId,
        schoolId,
        role: 'applicant',
        status: 'active',
      }).session(transaction);
      if (!user) throw new ApiError(409, 'This applicant account cannot be converted to a student account');

      const admission = await Admission.findOne({
        _id: admissionId,
        schoolId,
        applicantUserId,
        qualificationStatus: 'qualified',
        requestedDivision: 'secondary',
        registrationNumber: { $type: 'string' },
      }).session(transaction);
      if (!admission) throw new ApiError(404, 'A released, qualified admission with a registration number was not found');

      const admissionSession = await AdmissionSession.findOne({
        _id: admission.admissionSessionId,
        schoolId,
        admissionReleasedAt: { $ne: null },
      }).session(transaction);
      if (!admissionSession) throw new ApiError(409, 'Admission has not been released');

      const existingStudent = await Student.findOne({ schoolId, userId: user._id }).session(transaction);
      if (existingStudent) throw new ApiError(409, 'A student profile already exists for this account');

      const [student] = await Student.create([{
        schoolId,
        userId: user._id,
        admissionId: admission._id,
        admissionNumber: admission.registrationNumber,
        firstName: admission.applicant.firstName,
        middleName: admission.applicant.middleName,
        lastName: admission.applicant.lastName,
        dateOfBirth: admission.applicant.dateOfBirth,
        gender: admission.applicant.gender,
        division: admission.requestedDivision,
        className: admission.requestedClass,
      }], { session: transaction });

      user.role = 'student';
      user.registrationNumber = admission.registrationNumber;
      await user.save({ session: transaction });

      admission.studentId = student._id;
      await admission.save({ session: transaction });

      await AuditLog.create([{
        schoolId,
        actorUserId: user._id,
        action: 'student.account_activated',
        resourceType: 'Student',
        resourceId: student._id,
        details: { registrationNumber: student.admissionNumber, admissionId: admission._id },
      }], { session: transaction });

      result = { user, student };
    });
  } finally {
    await transaction.endSession();
  }

  return result;
}
