import { z } from 'zod';

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
const registrationNumber = z.string().trim().toUpperCase().regex(/^REG\/\d{4}\/\d{4,}$/);
const email = z.email().trim().toLowerCase();
const password = z.string().min(10).max(128);

export const createParentAccountSchema = z.object({
  body: z.object({
    registrationNumber,
    parentName: z.string().trim().min(2).max(120),
    parentEmail: email,
    password,
    confirmPassword: z.string().min(1).max(128),
  }).refine((value) => value.password === value.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  }),
  params: z.object({}),
  query: z.object({}),
});

export const requestParentLinkSchema = z.object({
  body: z.object({ parentEmail: email }),
  params: z.object({}),
  query: z.object({}),
});

export const respondToParentRequestSchema = z.object({
  body: z.object({ decision: z.enum(['accept', 'decline']) }),
  params: z.object({ requestId: objectId }),
  query: z.object({}),
});

export const parentStudentIdSchema = z.object({
  body: z.object({}).default({}),
  params: z.object({ studentId: objectId }),
  query: z.object({}),
});

