import { z } from 'zod';
import { SCHOOL_CLASSES } from '../utils/schoolClasses.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
const academicYear = z.string().regex(/^\d{4}\/\d{4}$/).refine((value) => (
  Number(value.slice(5)) === Number(value.slice(0, 4)) + 1
), 'Academic year must contain consecutive years');

export const createFeeScheduleSchema = z.object({
  body: z.object({
    academicYear,
    term: z.enum(['term1', 'term2', 'term3']),
    name: z.string().trim().min(1).max(100),
    description: z.string().trim().max(500).default(''),
    division: z.literal('secondary'),
    className: z.enum([...SCHOOL_CLASSES]),
    amountKobo: z.number().int().positive().refine(Number.isSafeInteger),
  }),
  params: z.object({}),
  query: z.object({}),
});

export const createFeePaymentSchema = z.object({
  body: z.object({ amountKobo: z.number().int().positive().refine(Number.isSafeInteger) }),
  params: z.object({ studentId: objectId, feeScheduleId: objectId }),
  query: z.object({}),
});

export const verifyFeePaymentSchema = z.object({
  body: z.object({}).default({}),
  params: z.object({ reference: z.string().regex(/^coriander_[a-f\d-]{36}$/i) }),
  query: z.object({}),
});
