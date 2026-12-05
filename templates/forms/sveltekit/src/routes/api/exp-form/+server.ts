// The form route (--forms): the browser posts a page's form here, never to the site. handleFormPost checks the
// Origin (APP_URL), the size, the CSRF token and the form, sends the values the site's definition lists (nothing else,
// never a hidden field) and answers 303 back to the page with the status in its query. Another method gets 405.
// SvelteKit's own CSRF check (adapter-node: ORIGIN) refuses a cross-site form post before this route runs.
//
// The visitor's address (for the per-visitor limit) is getClientAddress(): the socket's, or behind a proxy the header
// adapter-node is told to trust (ADDRESS_HEADER, XFF_DEPTH).
import { formsEnv } from '../../../lib/server/forms-env';
import { handleFormPost } from '../../../lib/server/forms';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, getClientAddress }) => handleFormPost(formsEnv(), request, getClientAddress());

export const fallback: RequestHandler = async ({ request, getClientAddress }) => handleFormPost(formsEnv(), request, getClientAddress());
