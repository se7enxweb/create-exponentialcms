// The client of this app, on the server only ('server-only' makes a build fail if a client component imports it).
//
// None of these variables starts with NEXT_PUBLIC_, so Next.js never puts them into the JavaScript the browser
// downloads. EXPONENTIAL_READ_KEY may therefore be any read key of a user who may only read; leave it empty for
// anonymous reads.
import 'server-only';
import { anonymous, apiKey, createClient, type ExponentialClient } from '@exponentialcms/client';

let client: ExponentialClient | undefined;

/** The client, made on first use from the environment (so a built app can be pointed at another site). */
export function exponential(): ExponentialClient {
  if (client) return client;
  const url = process.env['EXPONENTIAL_URL'];
  if (!url) {
    throw new Error('EXPONENTIAL_URL is not set: copy .env.example to .env.local and fill it in');
  }
  const siteaccess = process.env['EXPONENTIAL_SITEACCESS'];
  const key = process.env['EXPONENTIAL_READ_KEY'];
  client = createClient({ url, ...(siteaccess ? { siteaccess } : {}), auth: key ? apiKey(key) : anonymous() });
  return client;
}
