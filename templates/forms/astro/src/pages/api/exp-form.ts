// The form route (--forms): the browser posts a page's form here, never to the site. handleFormPost checks the
// Origin (APP_URL), the size, the CSRF token and the form, sends the values the site's definition lists (nothing else,
// never a hidden field) and answers 303 back to the page with the status in its query. Another method gets 405.
// Astro's own origin check refuses a cross-site form post before this route runs.
//
// The visitor's address (for the per-visitor limit) is clientAddress: the socket's, or behind a proxy the
// X-Forwarded-For Astro trusts (security.allowedDomains, adapter settings).
import type { APIRoute } from 'astro';
import { formsEnv } from '../../exponential/forms-env';
import { handleFormPost } from '../../exponential/forms';

export const prerender = false;

export const ALL: APIRoute = async ({ request, clientAddress }) => handleFormPost(formsEnv(), request, clientAddress);
