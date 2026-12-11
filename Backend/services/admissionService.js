import mongoose from 'mongoose';
import Admission from '../models/Admission.js';
import ParentStudent from '../models/ParentStudent.js';
import Student from '../models/Student.js';
import AuditLog from '../models/AuditLog.js';
import { ApiError } from '../utils/ApiError.js';
import { generateAdmissionNumber } from '../utils/generateAdmissionNumber.js';

export async function reviewAdmission({ schoolId, admissionId, reviewerId, status, note }) {
  const session = await mongoose.startSession();
  let reviewedAdmission;

  try {
    await session.withTransaction(async () => {
      const admission = await Admission.findOne({ _id: admissionId, schoolId }).session(session);
      if (!admission) throw new ApiError(404, 'Admission application not found');
      if (['approved', 'rejected'].includes(admission.status)) {
        throw new ApiError(409, 'This application has already been finalized');
      }

      if (status === 'approved' && !admission.studentId) {
        const [student] = await Student.create([{
          schoolId,
          admissionNumber: generateAdmissionNumber(),
          firstName: admission.applicant.firstName,
          middleName: admission.applicant.middleName,
          lastName: admission.applicant.lastName,
          dateOfBirth: admission.applicant.dateOfBirth,
          gender: admission.applicant.gender,
          division: admission.requestedDivision,
        }], { session });

        await ParentStudent.create([{
          schoolId,
          parentUserId: admission.parentUserId,
          studentId: student._id,
          relationship: 'parent',
          permissions: { viewAcademic: true, viewFinance: true },
        }], { session });
        admission.studentId = student._id;
      }

      admission.status = status;
      admission.review = { reviewedBy: reviewerId, reviewedAt: new Date(), note };
      await admission.save({ session });

      await AuditLog.create([{
        schoolId,
        actorUserId: reviewerId,
        action: status === 'approved' ? 'admission.approved' : `admission.${status}`,
        resourceType: 'Admission',
        resourceId: admission._id,
        details: { studentId: admission.studentId, note },
      }], { session });

      reviewedAdmission = admission;
    });
  } finally {
    await session.endSession();
  }

  return reviewedAdmission;
}
