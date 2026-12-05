// The live events (--realtime) from the environment (server only: the route handler imports it, never a client
// component). The sign-in is in session.ts.
import { auth } from './session';
import { liveProxy, notificationsOn } from './live-proxy';

/** GET /api/exp-live: the site's event stream for the signed-in user, with the user's token added here. */
export function forwardLive(request: Request): Promise<Response> {
  return liveProxy(request, {
    auth,
    site: process.env['EXPONENTIAL_URL'] ?? '',
    siteaccess: process.env['EXPONENTIAL_SITEACCESS'],
    appUrl: process.env['APP_URL'] ?? '',
    notifications: notificationsOn(process.env['EXPONENTIAL_LIVE_NOTIFICATIONS']),
  });
}
