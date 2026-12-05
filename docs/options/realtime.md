# --realtime

*Deutsch: [de/options/realtime.md](../de/options/realtime.md)*

For the full-stack starters (`next`, `nuxt`, `sveltekit`, `astro`). Shows the live events of the signed-in user on
`/live`, streamed from the site through a route of the app that adds the user's token on the server. Adds
`@exponentialcms/realtime` and the sign-in of the app (`@exponentialcms/auth`, the same one `--layouts` and `--auth`
use; with any of them it is added once).

```sh
npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework next --realtime --url http://localhost:8080 --yes
```

## How it works

1. The browser opens `GET /api/exp-live` of the app (an event stream; @exponentialcms/realtime reconnects with backoff
   and resumes with `Last-Event-ID`). It sends no token and cannot choose what it subscribes to.
2. The route checks the request (GET only: 405; another site by `Sec-Fetch-Site` or `Origin`: 403), reads the session
   cookie (no session: 401) and opens the site's `/api/graphql/subscribe` with **the user's own token**, added on the
   server, and the subscription fixed in `live-proxy.ts` (`LIVE_SUBSCRIPTION`; with notifications
   `LIVE_SUBSCRIPTION_WITH_NOTIFICATIONS`).
3. The site's stream is passed through as it comes, with `Content-Type: text/event-stream`, `Cache-Control: no-store`
   and `X-Accel-Buffering: no`. When the browser leaves, the stream to the site ends too.

The site sends each subscriber only the events it may read, and a recipient-only event only to its recipient. One
user never sees another user's events, and no token ever reaches the browser.

Set `APP_URL`, `EXPONENTIAL_OAUTH_CLIENT_ID`, `EXPONENTIAL_OAUTH_CLIENT_SECRET` and `AUTH_SECRET` (the sign-in; see
[--layouts](layouts.md)). Without them `/api/exp-live` answers 503.

## Unbuffered output

An event stream only works when nothing between the site and the browser holds it back.

**In front of the app** (nginx, Apache, a CDN):

- Do not buffer `text/event-stream`: nginx honours `X-Accel-Buffering: no` (or `proxy_buffering off;` for the
  location); Apache `mod_proxy`: `ProxyPass ... flushpackets=on`.
- Do not compress it: Apache `SetEnvIfExpr "%{CONTENT_TYPE} =~ m#^text/event-stream#" no-gzip`, nginx `gzip off;` for
  the location, the CDN's compression off for the path.
- Keep idle connections open longer than the heartbeat (15 s): nginx `proxy_read_timeout 300s;`, a CDN's idle
  timeout.

**The site behind PHP-FPM** (Exponential sends the same headers and flushes each event itself):

- PHP `output_buffering` off for `/api/graphql/subscribe` (a per-directory setting: `.user.ini`, or
  `php_admin_value[output_buffering] = 0` in the pool) and `zlib.output_compression` off.
- The FastCGI proxy must not buffer: Apache `mod_proxy_fcgi` with `flushpackets=on`; nginx `fastcgi_buffering off;`
  (which `X-Accel-Buffering: no` also does per answer).
- The pool's `request_terminate_timeout` and PHP's `max_execution_time` longer than a stream (graphql.ini
  `SubscriptionMaxDuration`, 280 s); every open stream holds an FPM process, so keep `MaxSubscriptions` below what
  `pm.max_children` leaves for pages (under Velocity: what its `StreamShare` leaves).

## Notifications

`EXPONENTIAL_LIVE_NOTIFICATIONS=true` adds the user's own notifications to the stream: the kind
`notification.created` of the feature set notifications (fields `id`, `type`, `source`, `reference`). The site
declares it for one recipient (`'recipient' => true`): only that user hears it, over `/api/graphql/subscribe` and
`events.feed`, never another user, and no webhook carries it. The recipient is never a field of the event. Leave the
variable empty for a site without that kind: the site would refuse the whole subscription.

## What waits for the kernel

Recipient-only event kinds and `notification.created` come with the kernel PR se7enxweb/exponential#441
(`headless-notifications-stream`), not on Exponential's main branch yet. Until it is (and on the site), leave
`EXPONENTIAL_LIVE_NOTIFICATIONS` empty; the site then sends the events every signed-in user may read. The e2e runs the
per-user way against @exponentialcms/mock (`mock.notify(userId, ...)`, the kind as #441 declares it), and the live
job checks the page and the refusals only (PENDING #441).

## Tests

`scripts/e2e/realtime-check.mjs` (CI `*-realtime` for every starter): `/live` 200 with no token; `/api/exp-live`
refused without a session (401, nothing opened at the site), to another site and another Origin (403), to POST (405);
two users signed in through the site's form, each with a stream through the proxy: the headers of an unbuffered
stream, no token in the headers or the stream, the site asked with each user's own token, an event for everyone seen
by both, a recipient-only event seen by its recipient only and never by the other user, and a reconnect with
`Last-Event-ID` that resumes with what was missed.
