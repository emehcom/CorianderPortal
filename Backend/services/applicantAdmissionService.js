import mongoose from 'mongoose';
import Admission from '../models/Admission.js';
import AdmissionSession from '../models/AdmissionSession.js';
import AuditLog from '../models/AuditLog.js';
import School from '../models/School.js';
import User from '../models/User.js';
import { generateRegistrationNumber } from '../utils/generateRegistrationNumber.js';
import { ApiError } from '../utils/ApiError.js';
import { generateExamNumber } from '../utils/generateExamNumber.js';
import { getQualificationStatus } from '../utils/getQualificationStatus.js';
import { isApplicationWindowOpen } from '../utils/isApplicationWindowOpen.js';

export async function submitApplicantAdmission(input) {
  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      const school = await School.findOne({ slug: input.schoolSlug, status: 'active' }).session(session);
      if (!school) throw new ApiError(404, 'School not found');

      const admissionSession = await AdmissionSession.findOne({
        schoolId: school._id,
        status: 'application_open',
      }).session(session);
      if (!admissionSession || !isApplicationWindowOpen(admissionSession)) {
        throw new ApiError(409, 'Applications are not open at this time');
      }

      let user = await User.findOne({ schoolId: school._id, email: input.email })
        .select('+password')
        .session(session);

      if (user) {
        if (user.role !== 'applicant') {
          throw new ApiError(409, 'This email is already used by another account type');
        }
        if (!(await user.verifyPassword(input.password))) {
          throw new ApiError(401, 'An applicant account already exists; check the email and password');
        }
        const existingAdmission = await Admission.exists({
          schoolId: school._id,
          admissionSessionId: admissionSession._id,
          applicantUserId: user._id,
        }).session(session);
        if (existingAdmission) throw new ApiError(409, 'An application already exists for this exam session');
      } else {
        const fullName = [
          input.applicant.firstName,
          input.applicant.middleName,
          input.applicant.lastName,
        ].filter(Boolean).join(' ');
        [user] = await User.create([{
          schoolId: school._id,
          fullName,
          email: input.email,
          password: input.password,
          role: 'applicant',
        }], { session });
      }

      const updatedSession = await AdmissionSession.findOneAndUpdate(
        {
          _id: admissionSession._id,
          schoolId: school._id,
          status: 'application_open',
          applicationsClosedAt: null,
          applicationStartsAt: { $lte: new Date() },
          applicationEndsAt: { $gt: new Date() },
        },
        { $inc: { lastExamSequence: 1 } },
        { new: true, session },
      );
      if (!updatedSession) throw new ApiError(409, 'Admissions were closed while submitting the application');

      const examNumber = generateExamNumber(updatedSession.year, updatedSession.lastExamSequence);
      const [admission] = await Admission.create([{
        schoolId: school._id,
        applicantUserId: user._id,
        admissionSessionId: updatedSession._id,
        examNumber,
        applicant: input.applicant,
        requestedDivision: input.requestedDivision,
        requestedClass: input.requestedClass,
        previousSchool: input.previousSchool,
      }], { session });

      await AuditLog.create([{
        schoolId: school._id,
        actorUserId: user._id,
        action: 'admission.application_submitted',
        resourceType: 'Admission',
        resourceId: admission._id,
        details: { examNumber, admissionSessionId: updatedSession._id },
      }], { session });

      result = { user, school, admission, admissionSession: updatedSession };
    });
  } finally {
    await session.endSession();
  }

  return result;
}

export async function createAdmissionSession({ schoolId, createdBy, ...values }) {
  const transaction = await mongoose.startSession();
  let admissionSession;

  try {
    await transaction.withTransaction(async () => {
      [admissionSession] = await AdmissionSession.create([{
        schoolId,
        createdBy,
        status: 'draft',
        cutOffMarkConfigured: values.cutOffMark !== undefined,
        ...values,
      }], { session: transaction });
      await AuditLog.create([{
        schoolId,
        actorUserId: createdBy,
        action: 'admission_session.created',
        resourceType: 'AdmissionSession',
        resourceId: admissionSession._id,
        details: { year: admissionSession.year, cutOffMark: admissionSession.cutOffMark, status: admissionSession.status },
      }], { session: transaction });
    });
  } finally {
    await transaction.endSession();
  }

  return admissionSession;
}

export async function updateAdmissionSession({ schoolId, sessionId, actorUserId, updates }) {
  const transaction = await mongoose.startSession();
  let admissionSession;

  try {
    await transaction.withTransaction(async () => {
      admissionSession = await AdmissionSession.findOne({ _id: sessionId, schoolId }).session(transaction);
      if (!admissionSession) throw new ApiError(404, 'Admission session not found');

      const {
        endApplications,
        releaseAdmission,
        ...configurationUpdates
      } = updates;
      const changesConfiguration = [
        'cutOffMark',
        'maxScore',
        'applicationStartsAt',
        'applicationEndsAt',
        'examDateTime',
        'examDurationMinutes',
        'examLocation',
      ]
        .some((key) => updates[key] !== undefined);
      const changesCutOff = updates.cutOffMark !== undefined || updates.maxScore !== undefined;
      if (changesConfiguration && !['draft', 'application_open', 'exam_completed'].includes(admissionSession.status)) {
        throw new ApiError(409, 'Admission settings cannot be changed after results are released');
      }

      if (updates.status === 'application_open' && admissionSession.status !== 'draft') {
        throw new ApiError(409, 'Only a draft admission session can be opened');
      }
      if (updates.status === 'exam_completed' && admissionSession.status !== 'application_open') {
        throw new ApiError(409, 'This admission session cannot be marked exam completed');
      }
      if (updates.status === 'closed' && admissionSession.status !== 'exam_completed') {
        throw new ApiError(409, 'Mark the exam completed before releasing admission');
      }

      const maxScore = updates.maxScore ?? admissionSession.maxScore;
      const cutOffMark = updates.cutOffMark ?? admissionSession.cutOffMark;
      if (cutOffMark > maxScore) throw new ApiError(400, 'Cut-off mark cannot exceed the maximum score');

      if (endApplications) {
        if (admissionSession.status !== 'application_open' || admissionSession.applicationsClosedAt) {
          throw new ApiError(409, 'Applications are not open or have already ended');
        }
        admissionSession.applicationsClosedAt = new Date();
      }

      if (updates.status === 'exam_completed') {
        admissionSession.applicationsClosedAt ||= new Date();
      }

      if (releaseAdmission || updates.status === 'closed') {
        if (admissionSession.status !== 'exam_completed') {
          throw new ApiError(409, 'Mark the exam completed before releasing admission');
        }
        if (!admissionSession.cutOffMarkConfigured) {
          throw new ApiError(409, 'Save the cut-off mark before releasing admission');
        }
        if (admissionSession.admissionReleasedAt) {
          throw new ApiError(409, 'Admission results have already been released');
        }

        const admissions = await Admission.find({
          schoolId,
          admissionSessionId: admissionSession._id,
        }).session(transaction);
        if (!admissions.length || admissions.some((admission) => admission.examScore == null)) {
          throw new ApiError(409, 'Record an exam score for every applicant before releasing admission');
        }

        for (const admission of admissions) {
          admission.qualificationStatus = getQualificationStatus(admission.examScore, cutOffMark);
          if (admission.qualificationStatus === 'qualified' && !admission.registrationNumber) {
            admissionSession.lastRegistrationSequence = (admissionSession.lastRegistrationSequence || 0) + 1;
            admission.registrationNumber = generateRegistrationNumber(
              admissionSession.year,
              admissionSession.lastRegistrationSequence,
            );
          }
          await admission.save({ session: transaction });
          await AuditLog.create([{
            schoolId,
            actorUserId,
            action: 'admission.decision_released',
            resourceType: 'Admission',
            resourceId: admission._id,
            details: {
              score: admission.examScore,
              cutOffMark,
              qualificationStatus: admission.qualificationStatus,
              ...(admission.registrationNumber ? { registrationNumber: admission.registrationNumber } : {}),
            },
          }], { session: transaction });
        }
        admissionSession.admissionReleasedAt = new Date();
        admissionSession.status = 'closed';
      }

      if (updates.status === 'application_open' || (
        ['draft', 'application_open'].includes(admissionSession.status)
        && (updates.applicationStartsAt !== undefined || updates.applicationEndsAt !== undefined || updates.examDateTime !== undefined || updates.examLocation !== undefined)
      )) {
        const applicationStartsAt = updates.applicationStartsAt ?? admissionSession.applicationStartsAt;
        const applicationEndsAt = updates.applicationEndsAt ?? admissionSession.applicationEndsAt;
        const examDateTime = updates.examDateTime ?? admissionSession.examDateTime;
        const examLocation = updates.examLocation ?? admissionSession.examLocation;

        if (applicationStartsAt && applicationEndsAt && applicationStartsAt >= applicationEndsAt) {
          throw new ApiError(400, 'Application end time must be after its start time');
        }

        if (applicationStartsAt && applicationEndsAt && examDateTime && examLocation.trim()) {
          if (admissionSession.applicationsClosedAt) {
            throw new ApiError(409, 'An ended application window cannot be reopened');
          }
          admissionSession.status = 'application_open';
        } else if (updates.status === 'application_open') {
          throw new ApiError(409, 'Save the application window and exam schedule before opening applications');
        }
      }

      if (updates.applicationStartsAt !== undefined || updates.applicationEndsAt !== undefined) {
        const startsAt = updates.applicationStartsAt ?? admissionSession.applicationStartsAt;
        const endsAt = updates.applicationEndsAt ?? admissionSession.applicationEndsAt;
        if (startsAt && endsAt && startsAt >= endsAt) {
          throw new ApiError(400, 'Application end time must be after its start time');
        }
        if (admissionSession.applicationsClosedAt) {
          throw new ApiError(409, 'An ended application window cannot be rescheduled');
        }
      }

      if (admissionSession.status === 'application_open' && !admissionSession.applicationsClosedAt) {
        const existingOpenSession = await AdmissionSession.exists({
          schoolId,
          status: 'application_open',
          _id: { $ne: admissionSession._id },
        }).session(transaction);
        if (existingOpenSession) {
          throw new ApiError(409, 'Close the currently open admission session before initiating another');
        }
      }

      Object.assign(admissionSession, configurationUpdates);
      if (changesCutOff) admissionSession.cutOffMarkConfigured = true;
      if (endApplications || updates.status === 'exam_completed' || releaseAdmission || updates.status === 'closed') {
        admissionSession.applicationsClosedAt ||= new Date();
      }
      await admissionSession.save({ session: transaction });
      await AuditLog.create([{
        schoolId,
        actorUserId,
        action: 'admission_session.updated',
        resourceType: 'AdmissionSession',
        resourceId: admissionSession._id,
        details: {
          ...configurationUpdates,
          ...(endApplications ? { endApplications: true } : {}),
          ...(releaseAdmission ? { releaseAdmission: true } : {}),
          ...(admissionSession.admissionReleasedAt ? { admissionReleasedAt: admissionSession.admissionReleasedAt } : {}),
        },
      }], { session: transaction });
    });
  } finally {
    await transaction.endSession();
  }

  return admissionSession;
}

export async function recordAdmissionScore({ schoolId, sessionId, admissionId, reviewerId, score }) {
  const transaction = await mongoose.startSession();
  let result;

  try {
    await transaction.withTransaction(async () => {
      const admissionSession = await AdmissionSession.findOne({
        _id: sessionId,
        schoolId,
      }).session(transaction);
      if (!admissionSession) throw new ApiError(404, 'Admission session not found');
      if (admissionSession.status !== 'exam_completed') {
        throw new ApiError(409, 'Mark the exam completed before recording scores');
      }
      if (score > admissionSession.maxScore) {
        throw new ApiError(400, `Score cannot exceed ${admissionSession.maxScore}`);
      }

      const admission = await Admission.findOne({
        _id: admissionId,
        schoolId,
        admissionSessionId: admissionSession._id,
      }).session(transaction);
      if (!admission) throw new ApiError(404, 'Applicant not found in this exam session');

      const previousScore = admission.examScore;
      admission.examScore = score;
      admission.scoreRecordedAt = new Date();
      admission.scoreRecordedBy = reviewerId;
      admission.qualificationStatus = 'pending';
      await admission.save({ session: transaction });

      await AuditLog.create([{
        schoolId,
        actorUserId: reviewerId,
        action: 'admission.score_recorded',
        resourceType: 'Admission',
        resourceId: admission._id,
        details: { previousScore: previousScore ?? null, score },
      }], { session: transaction });

      result = { admission, admissionSession };
    });
  } finally {
    await transaction.endSession();
  }

  return result;
}

export async function recordAdmissionScores({ schoolId, sessionId, reviewerId, scores }) {
  const transaction = await mongoose.startSession();
  let savedScores = [];

  try {
    await transaction.withTransaction(async () => {
      const admissionSession = await AdmissionSession.findOne({ _id: sessionId, schoolId }).session(transaction);
      if (!admissionSession) throw new ApiError(404, 'Admission session not found');
      if (admissionSession.status !== 'exam_completed' || admissionSession.admissionReleasedAt) {
        throw new ApiError(409, 'Scores can only be saved after the exam is completed and before admission is released');
      }

      const admissions = await Admission.find({
        schoolId,
        admissionSessionId: admissionSession._id,
        _id: { $in: scores.map((item) => item.admissionId) },
      }).session(transaction);
      if (admissions.length !== scores.length) throw new ApiError(404, 'One or more applicants were not found in this exam session');

      const byId = new Map(admissions.map((admission) => [String(admission._id).toLowerCase(), admission]));
      for (const { admissionId, score } of scores) {
        if (score > admissionSession.maxScore) {
          throw new ApiError(400, `Score cannot exceed ${admissionSession.maxScore}`);
        }
        const admission = byId.get(admissionId.toLowerCase());
        if (!admission) throw new ApiError(404, 'Applicant not found in this exam session');
        const previousScore = admission.examScore;
        admission.examScore = score;
        admission.scoreRecordedAt = new Date();
        admission.scoreRecordedBy = reviewerId;
        admission.qualificationStatus = 'pending';
        await admission.save({ session: transaction });
        await AuditLog.create([{
          schoolId,
          actorUserId: reviewerId,
          action: 'admission.score_recorded',
          resourceType: 'Admission',
          resourceId: admission._id,
          details: { previousScore: previousScore ?? null, score },
        }], { session: transaction });
      }

      savedScores = scores.map(({ admissionId, score }) => ({ admissionId, score }));
    });
  } finally {
    await transaction.endSession();
  }

  return savedScores;
}
