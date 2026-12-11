import { z } from 'zod';

const password = z.string().min(10).max(128);

export const loginSchema = z.object({
  body: z.object({
    schoolSlug: z.string().min(2).max(80).regex(/^[a-z0-9-]+$/),
    email: z.string().trim().min(1).max(254).transform((value) => value.toLowerCase()),
    password: z.string().min(1).max(128),
  }),
  params: z.object({}),
  query: z.object({}),
});

export const passwordChangeSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1).max(128),
    newPassword: password,
  }),
  params: z.object({}),
  query: z.object({}),
});

export const profilePictureSchema = z.object({
  body: z.object({
    profilePicture: z.string()
      .max(1_000_000)
      .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/),
  }),
  params: z.object({}),
  query: z.object({}),
});
