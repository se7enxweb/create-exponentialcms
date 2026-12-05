// The basket route (--commerce): the browser posts the basket forms here, never to the site. handleBasketPost checks
// the Origin (APP_URL), the size, the fields (never a price or a customer group) and the CSRF token, changes the basket
// with the token kept on this server (or the signed-in user's own basket) and answers 303 to /basket.
//
// The visitor's address (for the limit of new baskets) is the first X-Forwarded-For entry: a route handler of Next.js
// has no socket address. Run the app behind a proxy that sets the header (and drops one the visitor sent).
import { commerceEnv } from '../../../exponential/commerce-env';
import { handleBasketPost } from '../../../exponential/commerce';
import { optionalAuth } from '../../../exponential/session';

function addressOf(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

export async function POST(request: Request): Promise<Response> {
  return handleBasketPost(commerceEnv(), request, addressOf(request), optionalAuth());
}
// No other method: Next.js answers 405 to them.
