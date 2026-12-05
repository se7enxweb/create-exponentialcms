// Runs for two kinds of requests (see config):
//
// - /exp-edit/...: the live edit pages. Only a signed-in editor gets them; anyone else is sent to /auth/login and
//   comes back after the site's web form. A refreshed session cookie is passed on; the answer is private, no-store.
// - requests in a preview: their pages are answered by /exp-draft, which renders the draft for the token in the
//   cookie. Both cookies must be there: exp_preview (the token) and __prerender_bypass (Next.js draft mode, signed by
//   Next.js and set by /api/preview only after the site accepted the token). A forged exp_preview alone never gets
//   past the cache. /exp-draft and /exp-edit are reserved paths of this app: content at those URL aliases in
//   Exponential is not reachable.
//
// Every other request goes to the cached pages untouched.
import { NextResponse, type NextRequest } from 'next/server';
import { EditorAuthNotConfigured } from './exponential/editor-auth';
import { auth } from './exponential/editor';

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
  for (const cookie of session.setCookie) response.headers.append('Set-Cookie', cookie);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  if (/^\/exp-edit(?:\/|$)/.test(request.nextUrl.pathname)) return editGate(request);
  const url = request.nextUrl.clone();
  url.pathname = `/exp-draft${url.pathname === '/' ? '' : url.pathname}`;
  const response = NextResponse.rewrite(url);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

// The matcher must be a literal: exp_preview is PREVIEW_COOKIE of @exponentialcms/next. Paths left out of the
// preview: the API and auth routes, /exp-draft and /exp-edit, Next.js assets and every file with an extension.
export const config = {
  matcher: [
    '/exp-edit',
    '/exp-edit/:path*',
    {
      source: '/((?!api/|auth/|exp-draft(?:/|$)|exp-edit(?:/|$)|_next/|favicon\\.ico|.*\\.[a-z0-9]+$).*)',
      has: [
        { type: 'cookie', key: 'exp_preview' },
        { type: 'cookie', key: '__prerender_bypass' },
      ],
    },
  ],
};
