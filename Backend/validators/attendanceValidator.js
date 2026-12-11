import { z } from 'zod';

const empty = z.object({});
const attendanceDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsedDate = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === value;
  }, 'Invalid attendance date');

export const adminAttendanceReportSchema = z.object({
  body: empty,
  params: empty,
  query: z.object({
    startDate: attendanceDate,
    endDate: attendanceDate,
    division: z.literal('secondary').optional(),
    className: z.string().trim().min(1).max(80).optional(),
  }).refine(({ startDate, endDate }) => {
    const rangeDays = (Date.parse(`${endDate}T00:00:00.000Z`) - Date.parse(`${startDate}T00:00:00.000Z`)) / 86400000;
    return rangeDays >= 0 && rangeDays <= 365;
  }, 'Choose a date range of no more than 366 days'),
});
