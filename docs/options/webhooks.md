# --webhooks

Adds `server/revalidate.ts`, `@exponentialcms/node`, and the script `revalidate`: a small Node server that receives
Exponential's signed webhooks and hands the cache tags of each content change to your CDN.

## Does a SPA need it?

Usually not. A single-page app asks the API from the browser, and the API answers each request with the current
content. You need the receiver when something **between** the visitor and the site keeps answers:

- a CDN or a reverse proxy that caches `/api/graphql` answers (GET queries, persisted queries);
- pages or JSON prerendered at build time and served by a CDN.

Then the receiver purges by cache tag: Exponential tags every answer (`X-Exponential-Cache-Tags`), the CDN stores the
tags with the answer (`cdnCacheTagHeaders` of `@exponentialcms/client`), and a content change purges exactly the
answers that showed it.

## Run it

```sh
EXPONENTIAL_WEBHOOK_SECRET=... npm run revalidate     # http://127.0.0.1:3001/api/revalidate
```

Node 22.18 or later runs the `.ts` file as it is (type stripping), so an app with `--webhooks` (or `--ai-tools`) says
`"engines": { "node": ">=22.18.0" }`.
Register `https://<your server>/api/revalidate` as a webhook end point in Exponential (Setup, Webhooks) and put the
end point's secret into the server's environment. Replace the `invalidate` function with your CDN's purge-by-tag call.

## What it does

- reads the body **raw**: the signature is over the exact bytes sent (a parsed and re-serialized body would not match);
- checks the signature and the timestamp (`createWebhookReceiver` of `@exponentialcms/client`), answers 401 otherwise;
- drops a delivery it has already handled (delivery is at least once);
- answers 500 when the purge fails, so Exponential retries;
- listens on 127.0.0.1: put it behind your proxy with TLS.

## The full-stack starters

`next`, `nuxt`, `sveltekit` and `astro` always have their webhook route, `/api/revalidate`, in the app itself (no
separate server, `--webhooks` changes nothing and `--no-webhooks` is refused): Next.js revalidates the Next.js cache by
tag, Nuxt drops the pages of the tags from Nitro's cache storage, SvelteKit and Astro hand the tags to your CDN's
purge. The secret is `EXPONENTIAL_WEBHOOK_SECRET` in the app's environment; without it the route answers 503. See
the guide of each starter in [../frameworks/](../frameworks/).
