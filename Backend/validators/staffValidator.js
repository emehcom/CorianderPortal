import { z } from 'zod';

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
const empty = z.object({});
const attendanceDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsedDate = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === value;
  }, 'Invalid attendance date');

export const createStaffAccountSchema = z.object({
  body: z.object({
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
    position: z.enum(['teacher', 'principal']),
    courseOfferingIds: z.array(objectId).min(1).max(100)
      .refine((ids) => new Set(ids).size === ids.length, 'Courses must not be duplicated'),
  }),
  params: empty,
  query: empty,
});

export const staffCourseParamsSchema = z.object({
  body: empty,
  params: z.object({ courseId: objectId }),
  query: empty,
});

export const staffProfileParamsSchema = z.object({
  body: empty,
  params: z.object({ staffId: objectId }),
  query: empty,
});

export const staffRegistrationScoreSchema = z.object({
  body: z.object({ score: z.number().finite().min(0).max(100) }),
  params: z.object({ courseId: objectId, registrationId: objectId }),
  query: empty,
});

export const staffAttendanceQuerySchema = z.object({
  body: empty,
  params: empty,
  query: z.object({ courseId: objectId, date: attendanceDate }),
});

export const staffAttendanceSchema = z.object({
  body: z.object({
    courseId: objectId,
    date: attendanceDate,
    records: z.array(z.object({
      studentId: objectId,
      status: z.enum(['present', 'absent', 'late', 'excused']),
    })).min(1).max(2000)
      .refine((records) => new Set(records.map(({ studentId }) => studentId)).size === records.length, 'Students must not be duplicated'),
  }),
  params: empty,
  query: empty,
});
