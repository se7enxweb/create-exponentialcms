// The live events (--realtime) from the environment (server only: astro:env/server). The sign-in is in session.ts.
import { APP_URL, EXPONENTIAL_LIVE_NOTIFICATIONS, EXPONENTIAL_SITEACCESS, EXPONENTIAL_URL } from 'astro:env/server';
import { auth } from './session';
import { liveProxy, notificationsOn } from './live-proxy';

/** GET /api/exp-live: the site's event stream for the signed-in user, with the user's token added here. */
export function forwardLive(request: Request): Promise<Response> {
  return liveProxy(request, { auth, site: EXPONENTIAL_URL ?? '', siteaccess: EXPONENTIAL_SITEACCESS, appUrl: APP_URL ?? '', notifications: notificationsOn(EXPONENTIAL_LIVE_NOTIFICATIONS) });
}
