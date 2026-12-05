// The basket page's data (server only): this browser's basket, or the signed-in user's with the prices of the user's
// company (the site decides them from the session, never from the request). The basket cookie (this browser's basket
// id, never the token) is set here when the browser has none; the hook (src/hooks.server.ts) has refreshed the session
// cookies and made the answer private, no-store.
import { BASKET_COOKIE, BASKET_COOKIE_OPTIONS, browserIdOf, loadBasket, newBrowserCookie } from '../../lib/server/commerce';
import { commerceEnv } from '../../lib/server/commerce-env';
import { optionalAuth } from '../../lib/server/session';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ request, cookies }) => {
  let browserId = browserIdOf(request);
  if (!browserId) {
    browserId = newBrowserCookie().id;
    cookies.set(BASKET_COOKIE, browserId, { ...BASKET_COOKIE_OPTIONS });
  }
  const { view } = await loadBasket(commerceEnv(), request, optionalAuth(), browserId);
  return { view };
};
