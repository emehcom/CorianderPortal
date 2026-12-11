import Admission from '../models/Admission.js';
import AdmissionSession from '../models/AdmissionSession.js';
import School from '../models/School.js';
import Student from '../models/Student.js';
import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { setAuthCookie } from '../utils/setAuthCookie.js';
import {
  createAdmissionSession,
  recordAdmissionScore,
  recordAdmissionScores,
  submitApplicantAdmission,
  updateAdmissionSession,
} from '../services/applicantAdmissionService.js';
import { isApplicationWindowOpen } from '../utils/isApplicationWindowOpen.js';
import { proceedToSchool } from '../services/studentService.js';

export const getOpenAdmissionSession = asyncHandler(async (req, res) => {
  const school = await School.findOne({ slug: req.validated.params.schoolSlug, status: 'active' }).select('_id');
  if (!school) throw new ApiError(404, 'School not found');

  const sessions = await AdmissionSession.find({
    schoolId: school._id,
    status: 'application_open',
    applicationsClosedAt: null,
    applicationStartsAt: { $ne: null },
    applicationEndsAt: { $ne: null },
  }).select('year applicationStartsAt applicationEndsAt applicationsClosedAt examDateTime examDurationMinutes examLocation status')
    .sort({ applicationStartsAt: 1 });
  const now = new Date();
  const session = sessions.find((item) => isApplicationWindowOpen(item, now))
    || sessions.find((item) => item.applicationStartsAt > now && item.applicationEndsAt > now);

  return sendSuccess(res, 200, 'Admission session loaded', {
    session: session ? {
      ...session.toObject(),
      applicationsOpen: isApplicationWindowOpen(session, now),
    } : null,
  });
});

export const submitPublicApplication = asyncHandler(async (req, res) => {
  const result = await submitApplicantAdmission(req.validated.body);
  setAuthCookie(res, result.user);

  return sendSuccess(res, 201, 'Admission application submitted', {
    user: {
      id: result.user.id,
      fullName: result.user.fullName,
      email: result.user.email,
      role: result.user.role,
      schoolSlug: result.school.slug,
    },
    application: {
      id: result.admission.id,
      examNumber: result.admission.examNumber,
      status: result.admission.status,
      message: 'Admission in progress.',
      session: {
        year: result.admissionSession.year,
        applicationStartsAt: result.admissionSession.applicationStartsAt,
        applicationEndsAt: result.admissionSession.applicationEndsAt,
        examDateTime: result.admissionSession.examDateTime,
        examDurationMinutes: result.admissionSession.examDurationMinutes,
        examLocation: result.admissionSession.examLocation,
      },
    },
  });
});

export const applicantDashboard = asyncHandler(async (req, res) => {
  const admissions = await Admission.find({
    schoolId: req.user.schoolId,
    applicantUserId: req.user.id,
    requestedDivision: 'secondary',
  })
    .sort({ createdAt: -1 })
    .populate({
      path: 'admissionSessionId',
      match: { schoolId: req.user.schoolId },
      select: 'year applicationStartsAt applicationEndsAt applicationsClosedAt examDateTime examDurationMinutes examLocation status admissionReleasedAt',
    })
    .select('admissionSessionId examNumber registrationNumber applicant requestedDivision requestedClass status examScore scoreRecordedAt qualificationStatus createdAt');

  return sendSuccess(res, 200, 'Applicant dashboard loaded', {
    applications: admissions
      .filter((admission) => admission.admissionSessionId)
      .map((admission) => ({
        admissionReleased: Boolean(admission.admissionSessionId.admissionReleasedAt),
        id: admission.id,
        examNumber: admission.examNumber,
        registrationNumber: admission.registrationNumber,
        applicant: admission.applicant,
        requestedDivision: admission.requestedDivision,
        requestedClass: admission.requestedClass,
        status: admission.status,
        examScore: admission.examScore,
        scoreRecordedAt: admission.scoreRecordedAt,
        qualificationStatus: admission.admissionSessionId.admissionReleasedAt ? admission.qualificationStatus : 'pending',
        canProceed: Boolean(
          admission.admissionSessionId.admissionReleasedAt
          && admission.qualificationStatus === 'qualified'
          && admission.registrationNumber,
        ),
        session: admission.admissionSessionId,
        message: !admission.admissionSessionId.admissionReleasedAt
          ? admission.examScore === undefined ? 'Admission in progress.' : 'Your exam score is recorded. Admission is in progress.'
          : admission.qualificationStatus === 'qualified'
            ? 'You met the admission cut-off mark.'
            : 'No admission was offered.',
      })),
  });
});

export const listAdmissionSessions = asyncHandler(async (req, res) => {
  const sessions = await AdmissionSession.find({ schoolId: req.user.schoolId }).sort({ year: -1 });
  const counts = await Admission.aggregate([
    { $match: { schoolId: req.user.schoolId, admissionSessionId: { $in: sessions.map((item) => item._id) } } },
    { $group: {
      _id: '$admissionSessionId',
      applicantCount: { $sum: 1 },
      scoredApplicantCount: { $sum: { $cond: [{ $ne: ['$examScore', null] }, 1, 0] } },
    } },
  ]);
  const countBySession = new Map(counts.map((item) => [String(item._id), {
    applicantCount: item.applicantCount,
    scoredApplicantCount: item.scoredApplicantCount,
  }]));

  return sendSuccess(res, 200, 'Admission sessions loaded', {
    sessions: sessions.map((session) => ({
      ...session.toObject(),
      applicantCount: countBySession.get(String(session._id))?.applicantCount || 0,
      scoredApplicantCount: countBySession.get(String(session._id))?.scoredApplicantCount || 0,
    })),
  });
});

export const createSession = asyncHandler(async (req, res) => {
  const session = await createAdmissionSession({
    schoolId: req.user.schoolId,
    createdBy: req.user.id,
    ...req.validated.body,
  });
  return sendSuccess(res, 201, 'Admission session draft saved', { session });
});

export const updateSession = asyncHandler(async (req, res) => {
  const session = await updateAdmissionSession({
    schoolId: req.user.schoolId,
    sessionId: req.validated.params.sessionId,
    actorUserId: req.user.id,
    updates: req.validated.body,
  });
  return sendSuccess(res, 200, 'Admission session updated', { session });
});

export const listSessionApplicants = asyncHandler(async (req, res) => {
  const session = await AdmissionSession.findOne({
    _id: req.validated.params.sessionId,
    schoolId: req.user.schoolId,
  });
  if (!session) throw new ApiError(404, 'Admission session not found');

  const applicants = await Admission.find({
    schoolId: req.user.schoolId,
    admissionSessionId: session._id,
    requestedDivision: 'secondary',
  })
    .sort({ examNumber: 1 })
    .populate({
      path: 'applicantUserId',
      match: { schoolId: req.user.schoolId, role: 'applicant' },
      select: 'fullName email',
    })
    .select('applicantUserId examNumber applicant requestedDivision requestedClass examScore scoreRecordedAt qualificationStatus');

  return sendSuccess(res, 200, 'Session applicants loaded', {
    session,
    applicants: applicants.filter((item) => item.applicantUserId),
  });
});

export const saveApplicantScore = asyncHandler(async (req, res) => {
  const result = await recordAdmissionScore({
    schoolId: req.user.schoolId,
    sessionId: req.validated.params.sessionId,
    admissionId: req.validated.params.admissionId,
    reviewerId: req.user.id,
    score: req.validated.body.score,
  });
  return sendSuccess(res, 200, 'Applicant score recorded', {
    applicant: {
      id: result.admission.id,
      examNumber: result.admission.examNumber,
      examScore: result.admission.examScore,
      qualificationStatus: result.admission.qualificationStatus,
    },
  });
});

export const saveApplicantScores = asyncHandler(async (req, res) => {
  const scores = await recordAdmissionScores({
    schoolId: req.user.schoolId,
    sessionId: req.validated.params.sessionId,
    reviewerId: req.user.id,
    scores: req.validated.body.scores,
  });
  return sendSuccess(res, 200, 'Applicant scores saved', { scores });
});

export const listAdmissions = asyncHandler(async (req, res) => {
  const admissions = await Admission.find({ schoolId: req.user.schoolId }).sort({ createdAt: -1 }).limit(100);
  return sendSuccess(res, 200, 'Admission applications loaded', { admissions });
});

export const proceedToSchoolAccount = asyncHandler(async (req, res) => {
  const { user, student } = await proceedToSchool({
    schoolId: req.user.schoolId,
    applicantUserId: req.user.id,
    admissionId: req.validated.body.admissionId,
  });
  setAuthCookie(res, user);
  return sendSuccess(res, 200, 'Student account activated', {
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      registrationNumber: user.registrationNumber,
      role: user.role,
      schoolSlug: req.user.schoolSlug,
    },
    student,
  });
});

export const dashboard = asyncHandler(async (req, res) => {
  const [totalStudents, pendingAdmissions, qualifiedApplicants, staffCount] = await Promise.all([
    Student.countDocuments({ schoolId: req.user.schoolId, status: 'active' }),
    Admission.countDocuments({ schoolId: req.user.schoolId, qualificationStatus: 'pending', status: 'pending' }),
    Admission.countDocuments({ schoolId: req.user.schoolId, qualificationStatus: 'qualified' }),
    User.countDocuments({ schoolId: req.user.schoolId, role: { $in: ['teacher', 'principal'] } }),
  ]);
  return sendSuccess(res, 200, 'Dashboard data loaded', {
    metrics: { totalStudents, pendingAdmissions, qualifiedApplicants, staffCount },
  });
});
