import { z } from 'zod';
import { SCHOOL_CLASSES } from '../utils/schoolClasses.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
const academicYear = z.string().regex(/^\d{4}\/\d{4}$/).refine((value) => (
  Number(value.slice(5)) === Number(value.slice(0, 4)) + 1
), 'Academic year must contain consecutive years');

export const createCourseOfferingSchema = z.object({
  body: z.object({
    academicYear,
    term: z.enum(['term1', 'term2', 'term3']),
    code: z.string().trim().min(1).max(20).transform((value) => value.toUpperCase()),
    name: z.string().trim().min(1).max(100),
    division: z.literal('secondary'),
    className: z.enum([...SCHOOL_CLASSES]),
  }),
  params: z.object({}),
  query: z.object({}),
});

export const updateCourseOfferingSchema = z.object({
  body: z.object({
    registrationOpen: z.boolean(),
  }),
  params: z.object({ courseId: objectId }),
  query: z.object({}),
});

export const studentCourseRegistrationSchema = z.object({
  body: z.object({ courseId: objectId }),
  params: z.object({}),
  query: z.object({}),
});

export const recordCourseScoreSchema = z.object({
  body: z.object({ score: z.number().finite().min(0).max(100) }),
  params: z.object({ courseId: objectId, registrationId: objectId }),
  query: z.object({}),
});
