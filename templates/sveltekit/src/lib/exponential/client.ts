// The client of this app, on the server only: $app/env/private cannot be imported by code that runs in the browser
// (SvelteKit refuses the build), so these variables never reach a visitor.
//
// EXPONENTIAL_READ_KEY may be any read key of a user who may only read; leave it empty for anonymous reads.
import { EXPONENTIAL_READ_KEY, EXPONENTIAL_SITEACCESS, EXPONENTIAL_URL } from '$app/env/private';
import { anonymous, apiKey, createClient, type ExponentialClient } from '@exponentialcms/client';

let client: ExponentialClient | undefined;

/** The client, made on first use. */
export function exponential(): ExponentialClient {
  if (client) return client;
  if (!EXPONENTIAL_URL) {
    throw new Error('EXPONENTIAL_URL is not set: copy .env.example to .env and fill it in');
  }
  client = createClient({
    url: EXPONENTIAL_URL,
    ...(EXPONENTIAL_SITEACCESS ? { siteaccess: EXPONENTIAL_SITEACCESS } : {}),
    auth: EXPONENTIAL_READ_KEY ? apiKey(EXPONENTIAL_READ_KEY) : anonymous(),
  });
  return client;
}
