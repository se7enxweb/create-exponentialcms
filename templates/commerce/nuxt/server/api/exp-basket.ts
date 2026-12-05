// The basket route (--commerce): the browser posts the basket forms here, never to the site. handleBasketPost checks
// the Origin (APP_URL), the size, the fields (never a price or a customer group) and the CSRF token, changes the basket
// with the token kept on this server (or the signed-in user's own basket) and answers 303 to /basket. Another method
// gets 405 from handleBasketPost: the file has no method suffix on purpose.
//
// The visitor's address (for the limit of new baskets) is the socket's; behind a proxy take the proxy's
// X-Forwarded-For (getRequestIP(event, { xForwardedFor: true })) once the proxy sets it and drops one the visitor sent.
import { commerceEnv } from '../exponential/commerce-env';
import { handleBasketPost } from '../exponential/commerce';
import { optionalAuth } from '../exponential/session';

export default defineEventHandler(async (event) => {
  return sendWebResponse(event, await handleBasketPost(commerceEnv(), toWebRequest(event), getRequestIP(event) ?? 'unknown', optionalAuth()));
});
