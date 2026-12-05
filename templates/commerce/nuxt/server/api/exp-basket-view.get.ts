// GET /api/exp-basket-view (--commerce): the basket page's data, private, no-store: this browser's basket or the
// signed-in user's with the prices of the user's company. Holds the CSRF token of the basket forms, never the basket
// token. The server middleware has set the basket cookie and refreshed the session before the page asked.
import { commerceEnv } from '../exponential/commerce-env';
import { loadBasket } from '../exponential/commerce';
import { optionalAuth } from '../exponential/session';

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store');
  const { view, setCookie } = await loadBasket(commerceEnv(), toWebRequest(event), optionalAuth());
  for (const cookie of setCookie) appendResponseHeader(event, 'Set-Cookie', cookie);
  return view;
});
