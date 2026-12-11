import { getParentStudentFees } from '../services/feeService.js';
import { environment } from '../config/environment.js';
import {
  createParentAccount,
  getParentDashboard,
  getParentStudentAcademicDetails,
  listStudentParentLinks,
  requestParentLink,
  respondToParentRequest,
} from '../services/parentService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const createStudentParentAccount = asyncHandler(async (req, res) => {
  const result = await createParentAccount({
    schoolId: req.user.schoolId,
    studentUserId: req.user.id,
    ...req.validated.body,
  });
  return sendSuccess(res, 201, 'Parent account created and linked to your student account', result);
});

export const createParentLinkRequest = asyncHandler(async (req, res) => {
  const result = await requestParentLink({
    schoolId: req.user.schoolId,
    studentUserId: req.user.id,
    ...req.validated.body,
  });
  return sendSuccess(res, 201, 'Parent link request sent', result);
});

export const getStudentParentLinks = asyncHandler(async (req, res) => {
  const relationships = await listStudentParentLinks({
    schoolId: req.user.schoolId,
    studentUserId: req.user.id,
  });
  return sendSuccess(res, 200, 'Parent links loaded', { relationships });
});

export const parentDashboard = asyncHandler(async (req, res) => {
  const dashboard = await getParentDashboard({
    schoolId: req.user.schoolId,
    parentUserId: req.user.id,
  });
  return sendSuccess(res, 200, 'Parent dashboard loaded', dashboard);
});

export const respondToStudentRequest = asyncHandler(async (req, res) => {
  const result = await respondToParentRequest({
    schoolId: req.user.schoolId,
    parentUserId: req.user.id,
    requestId: req.validated.params.requestId,
    decision: req.validated.body.decision,
  });
  return sendSuccess(res, 200, `Student request ${result.status}`, result);
});

export const parentStudentDetails = asyncHandler(async (req, res) => {
  const [academic, fees] = await Promise.all([
    getParentStudentAcademicDetails({
      schoolId: req.user.schoolId,
      parentUserId: req.user.id,
      studentId: req.validated.params.studentId,
    }),
    getParentStudentFees({
      schoolId: req.user.schoolId,
      parentUserId: req.user.id,
      studentId: req.validated.params.studentId,
    }),
  ]);
  return sendSuccess(res, 200, 'Student details loaded', {
    ...academic,
    fees,
    paymentsEnabled: Boolean(environment.paystackSecretKey),
  });
});
