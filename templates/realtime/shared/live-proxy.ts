// The live events of the signed-in user (--realtime, server only): GET /api/exp-live opens the site's
// /api/graphql/subscribe with the user's token, added here from the session cookie (the token never reaches the
// browser), and passes the site's event stream (Server-Sent Events) through as it comes, unbuffered.
//
// The browser cannot choose what it subscribes to: the subscription is fixed here (LIVE_SUBSCRIPTION). The site sends
// each subscriber only the events it may read, and a recipient-only event only to its recipient, so one user never
// sees another user's events. Only this app's own pages may open it (Sec-Fetch-Site, Origin), only with a session.
//
// EXPONENTIAL_LIVE_NOTIFICATIONS=true adds the user's own notifications: the kind notification.created of the feature
// set notifications (Exponential 6.0.15 or later; recipient-only, fields id, type, source, reference). Leave it off for a
// site without that kind, which would refuse the whole subscription.
//
// Unbuffered output: the answer has `X-Accel-Buffering: no` and `Cache-Control: no-store`. A proxy in front of this app
// (nginx, Apache, a CDN) must neither buffer nor compress text/event-stream and must keep an idle connection open
// longer than the heartbeat (15 s); see the README, "Live events".
import type { AuthHandlers } from '@exponentialcms/auth/server';
import { buildSubscription } from '@exponentialcms/realtime';

/**
 * The subscription of every browser: the core kinds and clear, and the kind mutation, with the ids of each event; with
 * notifications also notification.created, the user's own notifications. Nothing a browser sends changes it.
 */
export const LIVE_SUBSCRIPTION = buildSubscription({ extraKinds: ['mutation'], purgeTags: false });
export const LIVE_SUBSCRIPTION_WITH_NOTIFICATIONS = withData(buildSubscription({ extraKinds: ['mutation', 'notification.created'], purgeTags: false }));

/** The subscription with the fields of a package's event too (a notification: id, type, source, reference). */
function withData(subscription: { document: string; variables: Record<string, unknown> }): { document: string; variables: Record<string, unknown> } {
  return { ...subscription, document: subscription.document.replace(/\s*\}\s*\}\s*$/, ' data { name value values } } }') };
}

/** Whether EXPONENTIAL_LIVE_NOTIFICATIONS switches the notifications on (true or 1). */
export function notificationsOn(value: string | boolean | undefined): boolean {
  return value === true || value === 'true' || value === '1';
}

const LAST_EVENT_ID = /^[0-9A-Za-z.:_-]{1,128}$/;

function refuse(status: number, message: string, setCookie: readonly string[] = [], extra: Record<string, string> = {}): Response {
  const headers = new Headers({ 'Content-Type': 'text/plain; charset=UTF-8', 'Cache-Control': 'no-store', ...extra });
  for (const cookie of setCookie) headers.append('Set-Cookie', cookie);
  return new Response(`${message}\n`, { status, headers });
}

/** Options of {@link liveProxy}. */
export interface LiveProxyOptions {
  /** The sign-in (called after the checks of the request: it throws while the sign-in is not configured). */
  auth: () => AuthHandlers;
  /** The site (EXPONENTIAL_URL) and its siteaccess. */
  site: string;
  siteaccess?: string | undefined;
  /** The address of this app (APP_URL): a request with an Origin must come from it. */
  appUrl: string;
  /** Subscribe to the user's notifications too (EXPONENTIAL_LIVE_NOTIFICATIONS; the site needs the feature set notifications). */
  notifications?: boolean | undefined;
  fetch?: typeof fetch;
}

/** Answers GET /api/exp-live: the site's event stream for the signed-in user, or a refusal. */
export async function liveProxy(request: Request, options: LiveProxyOptions): Promise<Response> {
  if (request.method !== 'GET') return refuse(405, 'Method not allowed', [], { Allow: 'GET' });
  // an EventSource of this app's pages: same-origin (a browser without Fetch Metadata sends none); never another site
  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite !== null && fetchSite !== 'same-origin') return refuse(403, 'Forbidden');
  const origin = request.headers.get('origin');
  if (origin !== null && (!options.appUrl || origin !== new URL(options.appUrl).origin)) return refuse(403, 'Forbidden');
  const session = await options.auth().getSession(request);
  if (!session.tokens) return refuse(401, 'Sign in first', session.setCookie);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
    Authorization: `Bearer ${session.tokens.accessToken}`,
  };
  if (options.siteaccess) headers['X-Siteaccess'] = options.siteaccess;
  const lastEventId = request.headers.get('last-event-id');
  if (lastEventId !== null && LAST_EVENT_ID.test(lastEventId)) headers['Last-Event-ID'] = lastEventId;
  // the site's stream ends when the browser goes away
  const upstreamAbort = new AbortController();
  request.signal.addEventListener('abort', () => upstreamAbort.abort(), { once: true });
  const subscription = options.notifications ? LIVE_SUBSCRIPTION_WITH_NOTIFICATIONS : LIVE_SUBSCRIPTION;
  let upstream: Response;
  try {
    upstream = await (options.fetch ?? fetch)(`${options.site.replace(/\/+$/, '')}/api/graphql/subscribe`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query: subscription.document, variables: subscription.variables }),
      redirect: 'error',
      signal: upstreamAbort.signal,
    });
  } catch {
    return refuse(502, 'The site is not reachable', session.setCookie);
  }
  if (!upstream.ok || !upstream.body || !(upstream.headers.get('content-type') ?? '').startsWith('text/event-stream')) {
    await upstream.body?.cancel().catch(() => undefined);
    // the site refused the user's token (signed out there, or the token was withdrawn): sign in again
    if (upstream.status === 401 || upstream.status === 403) return refuse(401, 'Sign in again', session.setCookie);
    if (upstream.status === 429) return refuse(429, 'Too many open streams', session.setCookie, { 'Retry-After': upstream.headers.get('retry-after') ?? '30' });
    return refuse(502, 'The site did not open the stream', session.setCookie);
  }
  const out = new Headers({
    'Content-Type': 'text/event-stream; charset=UTF-8',
    'Cache-Control': 'no-store',
    'X-Accel-Buffering': 'no',
  });
  for (const cookie of session.setCookie) out.append('Set-Cookie', cookie);
  return new Response(upstream.body, { status: 200, headers: out });
}
