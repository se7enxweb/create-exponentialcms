// Runs only for requests in a preview (see config): their pages are answered by /exp-draft, which renders the draft
// for the token in the cookie. Every other request goes to the cached pages untouched.
//
// Both cookies must be there: exp_preview (the token) and __prerender_bypass (Next.js draft mode, signed by Next.js
// and set by /api/preview only after the site accepted the token). A forged exp_preview alone never gets past the
// cache. /exp-draft is a reserved path of this app: content at that URL alias in Exponential is not reachable.
import { NextResponse, type NextRequest } from 'next/server';

export function proxy(request: NextRequest): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = `/exp-draft${url.pathname === '/' ? '' : url.pathname}`;
  const response = NextResponse.rewrite(url);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

// The matcher must be a literal: exp_preview is PREVIEW_COOKIE of @exponentialcms/next. Paths left out: the API
// routes, /exp-draft itself, Next.js assets and every file with an extension.
export const config = {
  matcher: [
    {
      source: '/((?!api/|exp-draft(?:/|$)|_next/|favicon\\.ico|.*\\.[a-z0-9]+$).*)',
      has: [
        { type: 'cookie', key: 'exp_preview' },
        { type: 'cookie', key: '__prerender_bypass' },
      ],
    },
  ],
};
