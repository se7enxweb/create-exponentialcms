// Exponential's webhook: it checks the signature over the raw body and the timestamp, drops repeated deliveries, and
// hands the cache tags of the change to invalidate(). Register https://<your site>/api/revalidate as a webhook end
// point in Exponential and put its signing secret into EXPONENTIAL_WEBHOOK_SECRET (server only).
import { EXPONENTIAL_WEBHOOK_SECRET } from '$app/env/private';
import { exponentialWebhookHandler, type RequestHandlerLike } from '@exponentialcms/sveltekit';
import type { RequestHandler } from './$types';

let handle: RequestHandlerLike | undefined;

export const POST: RequestHandler = async (event) => {
  const secret = EXPONENTIAL_WEBHOOK_SECRET;
  if (!secret) {
    return new Response('EXPONENTIAL_WEBHOOK_SECRET is not set', { status: 503 });
  }
  handle ??= exponentialWebhookHandler({
    secret,
    invalidate: async (tags) => {
      // The pages carry these tags as Cache-Tag: purge them at your CDN here (Cloudflare, Fastly, Bunny ...).
      console.log('purge', tags.join(' '));
    },
  });
  return handle(event);
};
