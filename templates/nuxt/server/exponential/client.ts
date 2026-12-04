// The client and the cache of this app, on the server only (Nitro never bundles server/ into the browser).
//
// EXPONENTIAL_READ_KEY may be any read key of a user who may only read; leave it empty for anonymous reads.
import { anonymous, apiKey, createClient, type ExponentialClient } from '@exponentialcms/client';
import { createTagIndex, type TagIndex } from '@exponentialcms/nuxt';

let client: ExponentialClient | undefined;
let index: TagIndex | undefined;

/** The client, made on first use from the environment (so a built app can be pointed at another site). */
export function exponential(): ExponentialClient {
  if (client) return client;
  const url = process.env['EXPONENTIAL_URL'];
  if (!url) {
    throw new Error('EXPONENTIAL_URL is not set: copy .env.example to .env and fill it in');
  }
  const siteaccess = process.env['EXPONENTIAL_SITEACCESS'];
  const key = process.env['EXPONENTIAL_READ_KEY'];
  client = createClient({ url, ...(siteaccess ? { siteaccess } : {}), auth: key ? apiKey(key) : anonymous() });
  return client;
}

/** The cache storage of the pages (Nitro's `cache` mount: memory, or the driver you configure in nitro.storage). */
export function pageCache() {
  return useStorage('cache');
}

/** Which cache entries hold which purge tags, in the same storage. */
export function tagIndex(): TagIndex {
  index ??= createTagIndex(pageCache());
  return index;
}
