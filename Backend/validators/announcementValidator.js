import { z } from 'zod';

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
const empty = z.object({});
const announcementBody = z.object({
  message: z.string().trim().min(1).max(5000),
  durationHours: z.number().int().min(1).max(8760),
  recipientIds: z.array(objectId).min(1).max(500)
    .refine((ids) => new Set(ids).size === ids.length, 'Recipients must not be duplicated'),
});

export const announcementBodySchema = z.object({
  body: announcementBody,
  params: empty,
  query: empty,
});

export const announcementParamsSchema = z.object({
  body: empty,
  params: z.object({ announcementId: objectId }),
  query: empty,
});

