// Exponential's webhook: it checks the signature over the raw body and the timestamp, drops repeated deliveries, and
// hands the cache tags of the change to invalidate(). Register https://<your site>/api/revalidate as a webhook end
// point in Exponential and put its signing secret into EXPONENTIAL_WEBHOOK_SECRET (server only).
import type { APIRoute } from 'astro';
import { EXPONENTIAL_WEBHOOK_SECRET } from 'astro:env/server';
import { exponentialWebhookEndpoint } from '@exponentialcms/astro';

export const prerender = false;

let handle: ((context: { request: Request }) => Promise<Response>) | undefined;

export const POST: APIRoute = async (context) => {
  if (!EXPONENTIAL_WEBHOOK_SECRET) {
    return new Response('EXPONENTIAL_WEBHOOK_SECRET is not set', { status: 503 });
  }
  handle ??= exponentialWebhookEndpoint({
    secret: EXPONENTIAL_WEBHOOK_SECRET,
    invalidate: async (tags) => {
      // The pages carry these tags as Cache-Tag: purge them at your CDN here. /archive is static: call your
      // build hook to rebuild it when the section changes.
      console.log('purge', tags.join(' '));
    },
  });
  return handle(context);
};
