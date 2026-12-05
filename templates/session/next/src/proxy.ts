// Runs for these requests (see config):
//
// @exp-if layouts
// - /exp-edit/...: the live edit pages. Only a signed-in editor gets them; anyone else is sent to /auth/login and
//   comes back after the site's web form. /exp-edit is a reserved path of this app.
// @exp-endif
// @exp-if auth
// - /account: the account page. The session cookies are refreshed here, before the page renders (a server component
//   cannot set cookies), and the answer is private, no-store.
// @exp-endif
// @exp-if commerce
// - /basket: the basket page. The basket cookie (this browser's basket id, never the token) is set here when the
//   browser has none, and the session cookies are refreshed (a server component cannot set cookies); private, no-store.
// @exp-endif
// - requests in a preview: their pages are answered by /exp-draft, which renders the draft for the token in the
//   cookie. Both cookies must be there: exp_preview (the token) and __prerender_bypass (Next.js draft mode, signed by
//   Next.js and set by /api/preview only after the site accepted the token). A forged exp_preview alone never gets
//   past the cache. /exp-draft is a reserved path of this app: content at that URL alias in Exponential is not
//   reachable.
//
// Every other request goes to the cached pages untouched.
import { NextResponse, type NextRequest } from 'next/server';
// @exp-if layouts
import { EditorAuthNotConfigured } from './exponential/editor-auth';
import { auth } from './exponential/session';
// @exp-endif
// @exp-if auth
import { accountCookies } from './exponential/account';
import { accountEnv, optionalAuth } from './exponential/session';
// @exp-endif
// @exp-if commerce
import { basketPageCookies } from './exponential/commerce';
import { optionalAuth as optionalSession } from './exponential/session';
// @exp-endif

function privateResponse(response: NextResponse, setCookie: readonly string[]): NextResponse {
  for (const cookie of setCookie) response.headers.append('Set-Cookie', cookie);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
// @exp-if layouts

async function editGate(request: NextRequest): Promise<NextResponse> {
  let session;
  try {
    session = await auth().getSession(request);
  } catch (error) {
    if (error instanceof EditorAuthNotConfigured) {
      return new NextResponse(`${error.message}\n`, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
    throw error;
  }
  const response = session.tokens
    ? NextResponse.next()
    : NextResponse.redirect(new URL(`/auth/login?returnTo=${encodeURIComponent(request.nextUrl.pathname)}`, request.url));
  return privateResponse(response, session.setCookie);
}
// @exp-endif

export async function proxy(request: NextRequest): Promise<NextResponse> {
  // @exp-if layouts
  if (/^\/exp-edit(?:\/|$)/.test(request.nextUrl.pathname)) return editGate(request);
  // @exp-endif
  // @exp-if auth
  if (request.nextUrl.pathname === '/account') return privateResponse(NextResponse.next(), await accountCookies(request, optionalAuth(), accountEnv()));
  // @exp-endif
  // @exp-if commerce
  if (request.nextUrl.pathname === '/basket') {
    const { setCookie, cookieHeader } = await basketPageCookies(request, optionalSession());
    const headers = new Headers(request.headers);
    headers.set('cookie', cookieHeader);
    return privateResponse(NextResponse.next({ request: { headers } }), setCookie);
  }
  // @exp-endif
  const url = request.nextUrl.clone();
  url.pathname = `/exp-draft${url.pathname === '/' ? '' : url.pathname}`;
  return privateResponse(NextResponse.rewrite(url), []);
}

// The matcher must be a literal: exp_preview is PREVIEW_COOKIE of @exponentialcms/next. Paths left out of the
// preview: the API and auth routes, /account, /live, /basket (the pages of --auth, --realtime and --commerce), /exp-draft, Next.js assets and
// every file with an extension.
export const config = {
  matcher: [
    // @exp-if layouts
    '/exp-edit',
    '/exp-edit/:path*',
    // @exp-endif
    // @exp-if auth
    '/account',
    // @exp-endif
    // @exp-if commerce
    '/basket',
    // @exp-endif
    {
      source: '/((?!api/|auth/|account$|live$|basket$|exp-draft(?:/|$)|exp-edit(?:/|$)|_next/|favicon\\.ico|.*\\.[a-z0-9]+$).*)',
      has: [
        { type: 'cookie', key: 'exp_preview' },
        { type: 'cookie', key: '__prerender_bypass' },
      ],
    },
  ],
};
