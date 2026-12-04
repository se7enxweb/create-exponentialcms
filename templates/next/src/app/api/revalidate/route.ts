// Exponential's webhook: it checks the signature over the raw body and the timestamp, drops repeated deliveries,
// and revalidates the cache tags of the change. Register https://<your site>/api/revalidate as a webhook end point
// in Exponential and put its signing secret into EXPONENTIAL_WEBHOOK_SECRET (server only).
import { revalidateTag } from 'next/cache';
import { createRevalidateHandler } from '@exponentialcms/next';

let handle: ((request: Request) => Promise<Response>) | undefined;

export async function POST(request: Request): Promise<Response> {
  const secret = process.env['EXPONENTIAL_WEBHOOK_SECRET'];
  if (!secret) {
    return new Response('EXPONENTIAL_WEBHOOK_SECRET is not set', { status: 503 });
  }
  // expire: 0, so the next visitor sees the change (the profile 'max' would serve the old page once more)
  handle ??= createRevalidateHandler({ secret, revalidateTag: (tag) => revalidateTag(tag, { expire: 0 }) });
  return handle(request);
}
