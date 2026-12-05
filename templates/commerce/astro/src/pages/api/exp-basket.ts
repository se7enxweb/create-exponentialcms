// The basket route (--commerce): the browser posts the basket forms here, never to the site. handleBasketPost checks
// the Origin (APP_URL), the size, the fields (never a price or a customer group) and the CSRF token, changes the basket
// with the token kept on this server (or the signed-in user's own basket) and answers 303 to /basket. Another method
// gets 405. Astro's own origin check refuses a cross-site form post before this route runs.
//
// The visitor's address (for the limit of new baskets) is clientAddress: the socket's, or behind a proxy the
// X-Forwarded-For Astro trusts (security.allowedDomains, adapter settings).
import type { APIRoute } from 'astro';
import { commerceEnv } from '../../exponential/commerce-env';
import { handleBasketPost } from '../../exponential/commerce';
import { optionalAuth } from '../../exponential/session';

export const prerender = false;

export const ALL: APIRoute = async ({ request, clientAddress }) => handleBasketPost(commerceEnv(), request, clientAddress, optionalAuth());
