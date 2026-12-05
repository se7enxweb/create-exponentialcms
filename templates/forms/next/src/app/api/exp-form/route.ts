// The form route (--forms): the browser posts a page's form here, never to the site. handleFormPost checks the
// method, the Origin (APP_URL), the size, the CSRF token and the form, sends the values the site's definition lists
// (nothing else, never a hidden field) and answers 303 back to the page with the status in its query.
//
// The visitor's address (for the per-visitor limit) is the first X-Forwarded-For entry: a route handler of Next.js
// has no socket address. Run the app behind a proxy that sets the header (and drops one the visitor sent); without
// it every visitor shares one limit, or a visitor who sends the header picks one.
import { formsEnv } from '../../../exponential/forms-env';
import { handleFormPost } from '../../../exponential/forms';

function addressOf(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

export async function POST(request: Request): Promise<Response> {
  return handleFormPost(formsEnv(), request, addressOf(request));
}
// No other method: Next.js answers 405 to them.
