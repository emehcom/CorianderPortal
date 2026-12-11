import { z } from 'zod';
import { SCHOOL_CLASSES } from '../utils/schoolClasses.js';

export const publicAdmissionSessionSchema = z.object({
  body: z.object({}),
  params: z.object({ schoolSlug: z.string().min(2).max(80).regex(/^[a-z0-9-]+$/) }),
  query: z.object({}),
});

export const createApplicantAdmissionSchema = z.object({
  body: z.object({
    schoolSlug: z.string().min(2).max(80).regex(/^[a-z0-9-]+$/),
    email: z.string().email().max(254).transform((value) => value.toLowerCase()),
    password: z.string().min(10).max(128),
    applicant: z.object({
      firstName: z.string().trim().min(1).max(80),
      middleName: z.string().trim().max(80).optional().default(''),
      lastName: z.string().trim().min(1).max(80),
      dateOfBirth: z.coerce.date(),
      gender: z.enum(['female', 'male']),
    }),
    requestedDivision: z.literal('secondary'),
    requestedClass: z.enum([...SCHOOL_CLASSES]),
    previousSchool: z.string().trim().max(160).optional().default(''),
  }),
  params: z.object({}),
  query: z.object({}),
});

export const reviewAdmissionSchema = z.object({
  body: z.object({
    status: z.enum(['under_review', 'approved', 'rejected', 'more_information']),
    note: z.string().trim().max(1000).optional().default(''),
  }),
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
  query: z.object({}),
});

export const createAdmissionSessionSchema = z.object({
  body: z.object({
    year: z.string().regex(/^\d{4}$/),
    cutOffMark: z.number().finite().min(0).optional(),
    maxScore: z.number().finite().min(1).default(100),
    examDateTime: z.coerce.date().optional(),
    examDurationMinutes: z.number().int().min(1).max(600).default(120),
    examLocation: z.string().trim().max(200).optional().default(''),
  }).refine((value) => value.cutOffMark === undefined || value.cutOffMark <= value.maxScore, {
    path: ['cutOffMark'],
    message: 'Cut-off mark cannot exceed the maximum score',
  }),
  params: z.object({}),
  query: z.object({}),
});

export const updateAdmissionSessionSchema = z.object({
  body: z.object({
    cutOffMark: z.number().finite().min(0).optional(),
    maxScore: z.number().finite().min(1).optional(),
    applicationStartsAt: z.coerce.date().optional(),
    applicationEndsAt: z.coerce.date().optional(),
    examDateTime: z.coerce.date().optional(),
    examDurationMinutes: z.number().int().min(1).max(600).optional(),
    examLocation: z.string().trim().min(1).max(200).optional(),
    status: z.enum(['application_open', 'exam_completed', 'closed']).optional(),
    endApplications: z.literal(true).optional(),
    releaseAdmission: z.literal(true).optional(),
  }).refine((value) => Object.keys(value).length > 0, {
    message: 'At least one session field must be provided',
  }).refine((value) => value.cutOffMark === undefined || value.maxScore === undefined || value.cutOffMark <= value.maxScore, {
    path: ['cutOffMark'],
    message: 'Cut-off mark cannot exceed the maximum score',
  }).refine((value) => (
    value.applicationStartsAt === undefined
    || value.applicationEndsAt === undefined
    || value.applicationStartsAt < value.applicationEndsAt
  ), {
    path: ['applicationEndsAt'],
    message: 'Application end time must be after its start time',
  }),
  params: z.object({ sessionId: z.string().regex(/^[a-f\d]{24}$/i) }),
  query: z.object({}),
});

export const admissionSessionIdSchema = z.object({
  body: z.object({}),
  params: z.object({ sessionId: z.string().regex(/^[a-f\d]{24}$/i) }),
  query: z.object({}),
});

export const proceedToSchoolSchema = z.object({
  body: z.object({ admissionId: z.string().regex(/^[a-f\d]{24}$/i) }),
  params: z.object({}),
  query: z.object({}),
});

export const recordAdmissionScoreSchema = z.object({
  body: z.object({ score: z.number().finite().min(0) }),
  params: z.object({
    sessionId: z.string().regex(/^[a-f\d]{24}$/i),
    admissionId: z.string().regex(/^[a-f\d]{24}$/i),
  }),
  query: z.object({}),
});

export const recordAdmissionScoresSchema = z.object({
  body: z.object({
    scores: z.array(z.object({
      admissionId: z.string().regex(/^[a-f\d]{24}$/i),
      score: z.number().finite().min(0),
    })).min(1).max(1000).refine(
      (scores) => new Set(scores.map((item) => item.admissionId)).size === scores.length,
      { message: 'An applicant can only be included once' },
    ),
  }),
  params: z.object({ sessionId: z.string().regex(/^[a-f\d]{24}$/i) }),
  query: z.object({}),
});
