// The basket route (--commerce): the browser posts the basket forms here, never to the site. handleBasketPost checks
// the Origin (APP_URL), the size, the fields (never a price or a customer group) and the CSRF token, changes the basket
// with the token kept on this server (or the signed-in user's own basket) and answers 303 to /basket. Another method
// gets 405. SvelteKit's own CSRF check (adapter-node: ORIGIN) refuses a cross-site form post before this route runs.
//
// The visitor's address (for the limit of new baskets) is getClientAddress(): the socket's, or behind a proxy the
// header adapter-node is told to trust (ADDRESS_HEADER, XFF_DEPTH).
import { commerceEnv } from '../../../lib/server/commerce-env';
import { handleBasketPost } from '../../../lib/server/commerce';
import { optionalAuth } from '../../../lib/server/session';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, getClientAddress }) => handleBasketPost(commerceEnv(), request, getClientAddress(), optionalAuth());

export const fallback: RequestHandler = async ({ request, getClientAddress }) => handleBasketPost(commerceEnv(), request, getClientAddress(), optionalAuth());
