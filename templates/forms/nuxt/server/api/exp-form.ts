// The form route (--forms): the browser posts a page's form here, never to the site. handleFormPost checks the
// Origin (APP_URL), the size, the CSRF token and the form, sends the values the site's definition lists (nothing else,
// never a hidden field) and answers 303 back to the page with the status in its query. Another method gets 405 from
// handleFormPost: the file has no method suffix on purpose (exp-form.post.ts would leave GET to Nitro, which answers 404).
//
// The visitor's address (for the per-visitor limit) is the socket's. Behind a proxy every visitor would share the
// proxy's: then take the proxy's X-Forwarded-For (getRequestIP(event, { xForwardedFor: true })) once the proxy sets it
// and drops one the visitor sent.
import { formsEnv } from '../exponential/forms-env';
import { handleFormPost } from '../exponential/forms';

export default defineEventHandler(async (event) => {
  const answer = await handleFormPost(formsEnv(), toWebRequest(event), getRequestIP(event) ?? 'unknown');
  return sendWebResponse(event, answer);
});
