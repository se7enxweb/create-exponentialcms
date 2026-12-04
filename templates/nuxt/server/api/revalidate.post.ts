// Exponential's webhook: it checks the signature over the raw body and the timestamp, drops repeated deliveries, and
// removes the cached pages of the tags the change names. Register https://<your site>/api/revalidate as a webhook
// end point in Exponential and put its signing secret into EXPONENTIAL_WEBHOOK_SECRET (server only).
import { createWebhookReceiver, webhookResponse, type WebhookOutcome } from '@exponentialcms/client';
import { tagIndex } from '../exponential/client';

let receive: ((request: Request) => Promise<WebhookOutcome>) | undefined;

export default defineEventHandler(async (event) => {
  const secret = process.env['EXPONENTIAL_WEBHOOK_SECRET'];
  if (!secret) {
    return new Response('EXPONENTIAL_WEBHOOK_SECRET is not set', { status: 503 });
  }
  receive ??= createWebhookReceiver({
    secret,
    invalidate: async (tags) => {
      await tagIndex().invalidate(tags);
      // a CDN in front of the site: purge the same tags there (the pages send them as Cache-Tag)
    },
  });
  // toWebRequest keeps the body as it was sent: the signature is over the raw bytes
  return webhookResponse(await receive(toWebRequest(event)));
});
