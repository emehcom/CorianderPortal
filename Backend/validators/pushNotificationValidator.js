import { z } from 'zod';

const empty = z.object({});
const pushEndpoint = z.string().url().refine((value) => {
  const { protocol, hostname } = new URL(value);
  return protocol === 'https:'
    && (hostname === 'fcm.googleapis.com'
      || hostname === 'push.services.mozilla.com'
      || hostname.endsWith('.push.services.mozilla.com')
      || hostname.endsWith('.notify.windows.com')
      || hostname === 'web.push.apple.com');
}, 'Unsupported push service endpoint');

export const pushSubscriptionSchema = z.object({
  body: z.object({
    endpoint: pushEndpoint,
    keys: z.object({
      p256dh: z.string().min(1).max(200),
      auth: z.string().min(1).max(200),
    }),
  }),
  params: empty,
  query: empty,
});

export const deletePushSubscriptionSchema = z.object({
  body: z.object({ endpoint: pushEndpoint }),
  params: empty,
  query: empty,
});
