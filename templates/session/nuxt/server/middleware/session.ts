// The pages of this app that need a session:
// @exp-if layouts
// - /exp-edit/...: the live edit pages, for signed-in editors only: anyone else is sent to /auth/login and comes back
//   after the site's web form. /exp-edit is a reserved path of this app.
// @exp-endif
// @exp-if auth
// - /account: the account page, for everyone; the session cookies are refreshed here before the page renders.
// @exp-endif
// @exp-if commerce
// - /basket: the basket page; the basket cookie (this browser's basket id, never the token) is set here when the
//   browser has none, and passed on to the page's own request.
// @exp-endif
// A refreshed session cookie is passed on; the answer is private, no-store.
// @exp-if layouts
import { EditorAuthNotConfigured } from '../exponential/editor-auth';
import { auth } from '../exponential/session';
// @exp-endif
// @exp-if auth
import { accountCookies } from '../exponential/account';
import { accountEnv, optionalAuth } from '../exponential/session';
// @exp-endif
// @exp-if commerce
import { basketPageCookies } from '../exponential/commerce';
import { optionalAuth as optionalSession } from '../exponential/session';
// @exp-endif

export default defineEventHandler(async (event) => {
  const path = event.path.split('?')[0] ?? '';
  // @exp-if commerce
  if (path === '/basket') {
    setResponseHeader(event, 'Cache-Control', 'private, no-store');
    const { setCookie, cookieHeader } = await basketPageCookies(toWebRequest(event), optionalSession());
    for (const cookie of setCookie) appendResponseHeader(event, 'Set-Cookie', cookie);
    // the page's own request to /api/exp-basket-view carries the cookie it has just been given
    event.node.req.headers.cookie = cookieHeader;
    return;
  }
  // @exp-endif
  // @exp-if auth
  if (path === '/account') {
    setResponseHeader(event, 'Cache-Control', 'private, no-store');
    for (const cookie of await accountCookies(toWebRequest(event), optionalAuth(), accountEnv())) appendResponseHeader(event, 'Set-Cookie', cookie);
    return;
  }
  // @exp-endif
  // @exp-if layouts
  if (!/^\/exp-edit(?:\/|$)/.test(path)) return;
  setResponseHeader(event, 'Cache-Control', 'private, no-store');
  let session;
  try {
    session = await auth().getSession(toWebRequest(event));
  } catch (error) {
    if (error instanceof EditorAuthNotConfigured) throw createError({ statusCode: 503, statusMessage: error.message });
    throw error;
  }
  for (const cookie of session.setCookie) appendResponseHeader(event, 'Set-Cookie', cookie);
  if (!session.tokens) return sendRedirect(event, `/auth/login?returnTo=${encodeURIComponent(path)}`, 302);
  // @exp-endif
});
