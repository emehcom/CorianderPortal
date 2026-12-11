import test from 'node:test';
import assert from 'node:assert/strict';
import { loginSchema, profilePictureSchema } from '../validators/authValidator.js';
import { createAdmissionSessionSchema, createApplicantAdmissionSchema, proceedToSchoolSchema, recordAdmissionScoresSchema, updateAdmissionSessionSchema } from '../validators/admissionValidator.js';
import { createCourseOfferingSchema, recordCourseScoreSchema, studentCourseRegistrationSchema } from '../validators/academicValidator.js';
import { createFeePaymentSchema, createFeeScheduleSchema, verifyFeePaymentSchema } from '../validators/feeValidator.js';
import { createParentAccountSchema, parentStudentIdSchema, requestParentLinkSchema, respondToParentRequestSchema } from '../validators/parentValidator.js';
import AdmissionSession from '../models/AdmissionSession.js';
import { generateExamNumber } from '../utils/generateExamNumber.js';
import { generateRegistrationNumber } from '../utils/generateRegistrationNumber.js';
import { generateStaffNumber } from '../utils/generateStaffNumber.js';
import { getReleasedCourseScore } from '../utils/getReleasedCourseScore.js';
import { validateCourseResultRelease } from '../utils/validateCourseResultRelease.js';
import {
  createStaffAccountSchema,
  staffAttendanceQuerySchema,
  staffAttendanceSchema,
  staffProfileParamsSchema,
} from '../validators/staffValidator.js';
import { isValidPaystackSignature } from '../services/feeService.js';
import { createHmac } from 'node:crypto';
import { getQualificationStatus } from '../utils/getQualificationStatus.js';
import { isApplicationWindowOpen } from '../utils/isApplicationWindowOpen.js';
import { announcementBodySchema, announcementParamsSchema } from '../validators/announcementValidator.js';
import { deletePushSubscriptionSchema, pushSubscriptionSchema } from '../validators/pushNotificationValidator.js';
import { adminAttendanceReportSchema } from '../validators/attendanceValidator.js';
import { findNewlyAbsentStudentIds, summarizeAttendanceAbsences } from '../utils/attendanceSummary.js';

test('profile picture validation accepts supported image data URLs and rejects unsupported formats', () => {
  const valid = {
    body: { profilePicture: 'data:image/png;base64,aGVsbG8=' },
    params: {},
    query: {},
  };
  assert.equal(profilePictureSchema.safeParse(valid).success, true);
  assert.equal(profilePictureSchema.safeParse({
    ...valid,
    body: { profilePicture: 'data:image/svg+xml;base64,aGVsbG8=' },
  }).success, false);
});

test('login accepts an email or registration number as its identifier', () => {
  const parsed = loginSchema.safeParse({
    body: {
      schoolSlug: 'coriander-school',
      email: 'reg/2026/0001',
      password: 'correct-horse-battery',
    },
    params: {},
    query: {},
  });

  assert.equal(parsed.success, true);
  if (parsed.success) assert.equal(parsed.data.body.email, 'reg/2026/0001');

  const staffLogin = loginSchema.safeParse({
    body: {
      schoolSlug: 'coriander-school',
      email: 'STAFF/2026/0001',
      password: 'STAFF/2026/0001',
    },
    params: {},
    query: {},
  });
  assert.equal(staffLogin.success, true);
  if (staffLogin.success) assert.equal(staffLogin.data.body.email, 'staff/2026/0001');
});

test('admission validation rejects an invalid date of birth', () => {
  const parsed = createApplicantAdmissionSchema.safeParse({
    body: {
      schoolSlug: 'coriander-school',
      email: 'applicant@example.com',
      password: 'a-valid-password',
      applicant: {
        firstName: 'Test',
        lastName: 'Student',
        dateOfBirth: 'not-a-date',
      },
      requestedDivision: 'secondary',
      requestedClass: 'Junior Secondary School 1',
    },
    params: {},
    query: {},
  });

  assert.equal(parsed.success, false);
});

test('admission only accepts male or female and secondary school applications', () => {
  const base = {
    body: {
      schoolSlug: 'coriander-school', email: 'applicant@example.com', password: 'a-valid-password',
      applicant: { firstName: 'Test', lastName: 'Student', dateOfBirth: '2012-04-12', gender: 'female' },
      requestedDivision: 'secondary', requestedClass: 'Junior Secondary School 1',
    }, params: {}, query: {},
  };
  assert.equal(createApplicantAdmissionSchema.safeParse(base).success, true);
  assert.equal(createApplicantAdmissionSchema.safeParse({
    ...base,
    body: { ...base.body, requestedClass: 'My preferred class' },
  }).success, false);
  assert.equal(createApplicantAdmissionSchema.safeParse({ ...base, body: { ...base.body, applicant: { ...base.body.applicant, gender: 'other' } } }).success, false);
  assert.equal(createApplicantAdmissionSchema.safeParse({ ...base, body: { ...base.body, applicant: { ...base.body.applicant, gender: 'unspecified' } } }).success, false);
  assert.equal(createApplicantAdmissionSchema.safeParse({ ...base, body: { ...base.body, requestedDivision: 'primary' } }).success, false);
});

test('admission session validation rejects a cut-off above the maximum score', () => {
  const parsed = createAdmissionSessionSchema.safeParse({
    body: {
      year: '2024',
      cutOffMark: 101,
      maxScore: 100,
      examDateTime: '2024-01-15T09:00:00.000Z',
    },
    params: {},
    query: {},
  });
  assert.equal(parsed.success, false);
});

test('new admission sessions remain drafts until explicitly initiated', () => {
  const session = new AdmissionSession();
  assert.equal(session.status, 'draft');
});

test('new admission sessions can be created with only a year', () => {
  const parsed = createAdmissionSessionSchema.safeParse({
    body: { year: '2026' },
    params: {},
    query: {},
  });
  assert.equal(parsed.success, true);
});

test('application windows require an end later than their start', () => {
  const parsed = updateAdmissionSessionSchema.safeParse({
    body: {
      applicationStartsAt: '2026-10-10T09:00:00.000Z',
      applicationEndsAt: '2026-10-09T09:00:00.000Z',
    },
    params: { sessionId: '000000000000000000000001' },
    query: {},
  });
  assert.equal(parsed.success, false);

  const valid = updateAdmissionSessionSchema.safeParse({
    body: {
      applicationStartsAt: '2026-10-09T09:00:00.000Z',
      applicationEndsAt: '2026-10-10T09:00:00.000Z',
    },
    params: { sessionId: '000000000000000000000001' },
    query: {},
  });
  assert.equal(valid.success, true);
});

test('application window accepts applicants only between its scheduled times', () => {
  const session = new AdmissionSession({
    status: 'application_open',
    applicationStartsAt: new Date('2026-10-10T09:00:00.000Z'),
    applicationEndsAt: new Date('2026-10-11T09:00:00.000Z'),
  });
  assert.equal(isApplicationWindowOpen(session, new Date('2026-10-09T09:00:00.000Z')), false);
  assert.equal(isApplicationWindowOpen(session, new Date('2026-10-10T09:00:00.000Z')), true);
  assert.equal(isApplicationWindowOpen(session, new Date('2026-10-11T09:00:00.000Z')), false);
  session.applicationsClosedAt = new Date('2026-10-10T12:00:00.000Z');
  assert.equal(isApplicationWindowOpen(session, new Date('2026-10-10T13:00:00.000Z')), false);
});

test('exam schedule and location can be saved independently of the cut-off mark', () => {
  const parsed = updateAdmissionSessionSchema.safeParse({
    body: { examDateTime: '2026-12-10T09:00:00.000Z', examDurationMinutes: 90, examLocation: 'Main Hall' },
    params: { sessionId: '000000000000000000000001' },
    query: {},
  });
  assert.equal(parsed.success, true);
});

test('bulk score payload rejects duplicate applicants', () => {
  const parsed = recordAdmissionScoresSchema.safeParse({
    body: {
      scores: [
        { admissionId: '000000000000000000000001', score: 75 },
        { admissionId: '000000000000000000000001', score: 80 },
      ],
    },
    params: { sessionId: '000000000000000000000002' },
    query: {},
  });
  assert.equal(parsed.success, false);
});

test('exam numbers use the session year and zero-pad their sequence to three digits', () => {
  assert.equal(generateExamNumber('2024', 1), '2024/001');
  assert.equal(generateExamNumber('2024', 1000), '2024/1000');
});

test('registration numbers use the session year and zero-pad their sequence', () => {
  assert.equal(generateRegistrationNumber('2026', 1), 'REG/2026/0001');
  assert.equal(generateRegistrationNumber('2026', 10000), 'REG/2026/10000');
});

test('staff login codes use a school staff series with zero-padded sequence numbers', () => {
  assert.equal(generateStaffNumber('2026', 1), 'STAFF/2026/0001');
  assert.equal(generateStaffNumber('2026', 10000), 'STAFF/2026/10000');
});

test('staff account creation validates assigned roles, normalized emails, and unique course assignments', () => {
  const parsed = createStaffAccountSchema.safeParse({
    body: {
      fullName: 'Test Teacher',
      email: 'TEACHER@example.com',
      position: 'teacher',
      courseOfferingIds: ['000000000000000000000001', '000000000000000000000002'],
    },
    params: {},
    query: {},
  });
  assert.equal(parsed.success, true);
  if (parsed.success) assert.equal(parsed.data.body.email, 'teacher@example.com');

  const duplicateCourses = createStaffAccountSchema.safeParse({
    body: {
      fullName: 'Test Teacher',
      email: 'teacher@example.com',
      position: 'teacher',
      courseOfferingIds: ['000000000000000000000001', '000000000000000000000001'],
    },
    params: {},
    query: {},
  });
  assert.equal(duplicateCourses.success, false);

  const principal = createStaffAccountSchema.safeParse({
    body: {
      fullName: 'Test Principal',
      email: 'principal@example.com',
      position: 'principal',
      courseOfferingIds: ['000000000000000000000001'],
    },
    params: {},
    query: {},
  });
  assert.equal(principal.success, true);
});

test('staff credential reset requires a valid staff profile ID', () => {
  assert.equal(staffProfileParamsSchema.safeParse({
    body: {},
    params: { staffId: '000000000000000000000001' },
    query: {},
  }).success, true);
  assert.equal(staffProfileParamsSchema.safeParse({
    body: {},
    params: { staffId: 'not-an-id' },
    query: {},
  }).success, false);
});

test('staff attendance validates real dates, unique students, and supported statuses', () => {
  const courseId = '000000000000000000000001';
  const studentId = '000000000000000000000002';
  const query = { body: {}, params: {}, query: { courseId, date: '2026-12-02' } };
  assert.equal(staffAttendanceQuerySchema.safeParse(query).success, true);
  assert.equal(staffAttendanceQuerySchema.safeParse({
    ...query,
    query: { ...query.query, date: '2026-02-30' },
  }).success, false);

  const payload = {
    body: { courseId, date: '2026-12-02', records: [{ studentId, status: 'present' }] },
    params: {},
    query: {},
  };
  assert.equal(staffAttendanceSchema.safeParse(payload).success, true);
  assert.equal(staffAttendanceSchema.safeParse({
    ...payload,
    body: { ...payload.body, records: [{ studentId, status: 'present' }, { studentId, status: 'absent' }] },
  }).success, false);
  assert.equal(staffAttendanceSchema.safeParse({
    ...payload,
    body: { ...payload.body, records: [{ studentId, status: 'unknown' }] },
  }).success, false);
});

test('admin attendance report requires a valid date range no longer than 366 days', () => {
  const query = {
    body: {},
    params: {},
    query: { startDate: '2026-11-01', endDate: '2026-12-02', division: 'secondary', className: 'JSS 1' },
  };
  assert.equal(adminAttendanceReportSchema.safeParse(query).success, true);
  assert.equal(adminAttendanceReportSchema.safeParse({ ...query, query: { ...query.query, division: 'primary' } }).success, false);
  assert.equal(adminAttendanceReportSchema.safeParse({
    ...query,
    query: { ...query.query, endDate: '2026-02-30' },
  }).success, false);
  assert.equal(adminAttendanceReportSchema.safeParse({
    ...query,
    query: { ...query.query, startDate: '2026-12-03', endDate: '2026-12-02' },
  }).success, false);
  assert.equal(adminAttendanceReportSchema.safeParse({
    ...query,
    query: { startDate: '2025-12-01', endDate: '2026-12-02' },
  }).success, false);
});

test('attendance reports flag three absences within the selected records and ignore unchanged absent statuses', () => {
  const absences = summarizeAttendanceAbsences([
    { studentId: 'student-a', status: 'absent' },
    { studentId: 'student-a', status: 'absent' },
    { studentId: 'student-a', status: 'absent' },
    { studentId: 'student-a', status: 'late' },
    { studentId: 'student-b', status: 'absent' },
    { studentId: 'student-b', status: 'absent' },
  ]);
  assert.equal(absences.absenceCounts.get('student-a'), 3);
  assert.equal(absences.repeatedStudentIds.has('student-a'), true);
  assert.equal(absences.repeatedStudentIds.has('student-b'), false);

  assert.deepEqual(findNewlyAbsentStudentIds([
    { studentId: 'student-a', status: 'absent' },
    { studentId: 'student-b', status: 'absent' },
    { studentId: 'student-c', status: 'present' },
  ], new Map([['student-a', 'absent'], ['student-b', 'present']])), ['student-b']);
});

test('course results cannot be released before exam completion or while scores are missing', () => {
  assert.throws(() => validateCourseResultRelease({
    examCompletedAt: null,
    resultsReleasedAt: null,
    registrations: [{ score: 80 }],
  }), (error) => error.statusCode === 409);

  assert.throws(() => validateCourseResultRelease({
    examCompletedAt: new Date(),
    resultsReleasedAt: null,
    registrations: [{ score: 80 }, {}],
  }), (error) => error.statusCode === 409);

  assert.equal(validateCourseResultRelease({
    examCompletedAt: new Date(),
    resultsReleasedAt: null,
    registrations: [{ score: 0 }],
  }), 1);
});

test('student and parent views only receive course scores after staff release', () => {
  const registration = { courseOfferingId: { resultsReleasedAt: null }, score: 88 };
  assert.equal(getReleasedCourseScore(registration), undefined);
  registration.courseOfferingId.resultsReleasedAt = new Date();
  assert.equal(getReleasedCourseScore(registration), 88);
});

test('student conversion requires an admission id', () => {
  const parsed = proceedToSchoolSchema.safeParse({
    body: { admissionId: '000000000000000000000001' },
    params: {},
    query: {},
  });
  assert.equal(parsed.success, true);
});

test('course offerings validate academic year, term, and target class', () => {
  const valid = createCourseOfferingSchema.safeParse({
    body: {
      academicYear: '2026/2027',
      term: 'term1',
      code: 'math-1',
      name: 'Mathematics',
      division: 'secondary',
      className: 'Junior Secondary School 1',
    },
    params: {},
    query: {},
  });
  assert.equal(valid.success, true);
  if (valid.success) assert.equal(valid.data.body.code, 'MATH-1');
  assert.equal(createCourseOfferingSchema.safeParse({ ...valid.data, body: { ...valid.data.body, division: 'primary' } }).success, false);
  assert.equal(createCourseOfferingSchema.safeParse({
    ...valid.data,
    body: { ...valid.data.body, className: 'My preferred class' },
  }).success, false);

  const invalid = createCourseOfferingSchema.safeParse({
    body: {
      academicYear: '2026/2028',
      term: 'term4',
      code: '',
      name: '',
      division: 'secondary',
      className: 'Junior Secondary School 1',
    },
    params: {},
    query: {},
  });
  assert.equal(invalid.success, false);
});

test('course registration and grading validate IDs and score bounds', () => {
  assert.equal(studentCourseRegistrationSchema.safeParse({
    body: { courseId: '000000000000000000000001' },
    params: {},
    query: {},
  }).success, true);
  assert.equal(recordCourseScoreSchema.safeParse({
    body: { score: 101 },
    params: {
      courseId: '000000000000000000000001',
      registrationId: '000000000000000000000002',
    },
    query: {},
  }).success, false);
});

test('student parent-account creation validates the student identifier and matching password', () => {
  const valid = createParentAccountSchema.safeParse({
    body: {
      registrationNumber: 'reg/2026/0001',
      parentName: 'Test Parent',
      parentEmail: 'PARENT@example.com',
      password: 'a-valid-password',
      confirmPassword: 'a-valid-password',
    },
    params: {},
    query: {},
  });
  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.body.registrationNumber, 'REG/2026/0001');
    assert.equal(valid.data.body.parentEmail, 'parent@example.com');
  }

  const mismatched = createParentAccountSchema.safeParse({
    body: {
      registrationNumber: 'REG/2026/0001',
      parentName: 'Test Parent',
      parentEmail: 'parent@example.com',
      password: 'a-valid-password',
      confirmPassword: 'a-different-password',
    },
    params: {},
    query: {},
  });
  assert.equal(mismatched.success, false);
});

test('parent requests and decisions validate emails and request IDs', () => {
  assert.equal(requestParentLinkSchema.safeParse({
    body: { parentEmail: 'parent@example.com' },
    params: {},
    query: {},
  }).success, true);
  assert.equal(respondToParentRequestSchema.safeParse({
    body: { decision: 'accept' },
    params: { requestId: '000000000000000000000001' },
    query: {},
  }).success, true);
  assert.equal(parentStudentIdSchema.safeParse({
    body: undefined,
    params: { studentId: '000000000000000000000001' },
    query: {},
  }).success, true);
});

test('announcements require a message, bounded duration, and unique recipient accounts', () => {
  const valid = {
    body: {
      message: 'School closes at noon tomorrow.',
      durationHours: 24,
      recipientIds: ['000000000000000000000001'],
    },
    params: {},
    query: {},
  };
  assert.equal(announcementBodySchema.safeParse(valid).success, true);
  assert.equal(announcementBodySchema.safeParse({
    ...valid,
    body: { ...valid.body, recipientIds: [] },
  }).success, false);
  assert.equal(announcementBodySchema.safeParse({
    ...valid,
    body: { ...valid.body, durationHours: 8761 },
  }).success, false);
  assert.equal(announcementBodySchema.safeParse({
    ...valid,
    body: { ...valid.body, recipientIds: [valid.body.recipientIds[0], valid.body.recipientIds[0]] },
  }).success, false);
  assert.equal(announcementParamsSchema.safeParse({
    body: {},
    params: { announcementId: 'invalid' },
    query: {},
  }).success, false);
});

test('push subscriptions accept HTTPS browser push endpoints but reject arbitrary URLs', () => {
  const valid = {
    body: {
      endpoint: 'https://fcm.googleapis.com/fcm/send/subscription-token',
      keys: { p256dh: 'public-key', auth: 'auth-token' },
    },
    params: {},
    query: {},
  };
  assert.equal(pushSubscriptionSchema.safeParse(valid).success, true);
  assert.equal(deletePushSubscriptionSchema.safeParse({
    body: { endpoint: valid.body.endpoint },
    params: {},
    query: {},
  }).success, true);
  assert.equal(pushSubscriptionSchema.safeParse({
    ...valid,
    body: { ...valid.body, endpoint: 'http://127.0.0.1/admin' },
  }).success, false);
  assert.equal(pushSubscriptionSchema.safeParse({
    ...valid,
    body: { ...valid.body, endpoint: 'https://attacker.example/push' },
  }).success, false);
});

test('school fee schedules and payments validate amounts in minor currency units', () => {
  const validSchedule = {
    body: {
      academicYear: '2026/2027',
      term: 'term1',
      name: 'Tuition',
      division: 'secondary',
      className: 'Junior Secondary School 1',
      amountKobo: 15000000,
    },
    params: {},
    query: {},
  };
  assert.equal(createFeeScheduleSchema.safeParse(validSchedule).success, true);
  assert.equal(createFeeScheduleSchema.safeParse({ ...validSchedule, body: { ...validSchedule.body, division: 'primary' } }).success, false);
  assert.equal(createFeePaymentSchema.safeParse({
    body: { amountKobo: 500000 },
    params: {
      studentId: '000000000000000000000001',
      feeScheduleId: '000000000000000000000002',
    },
    query: {},
  }).success, true);
  assert.equal(createFeePaymentSchema.safeParse({
    body: { amountKobo: 5.5 },
    params: {
      studentId: '000000000000000000000001',
      feeScheduleId: '000000000000000000000002',
    },
    query: {},
  }).success, false);
  assert.equal(verifyFeePaymentSchema.safeParse({
    body: {},
    params: { reference: 'invalid' },
    query: {},
  }).success, false);
  assert.equal(verifyFeePaymentSchema.safeParse({
    body: undefined,
    params: { reference: 'coriander_01234567-89ab-cdef-0123-456789abcdef' },
    query: {},
  }).success, true);
});

test('Paystack webhook signatures reject malformed input', () => {
  const body = Buffer.from('{"event":"charge.success"}');
  const signature = createHmac('sha512', 'test-paystack-secret').update(body).digest('hex');
  assert.equal(isValidPaystackSignature(body, signature, 'test-paystack-secret'), true);
  assert.equal(isValidPaystackSignature(body, 'not-a-signature', 'test-paystack-secret'), false);
});

test('a score equal to the cut-off qualifies while a lower score does not', () => {
  assert.equal(getQualificationStatus(80, 80), 'qualified');
  assert.equal(getQualificationStatus(79.99, 80), 'not_qualified');
});
