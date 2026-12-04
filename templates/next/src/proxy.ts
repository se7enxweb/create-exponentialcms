// Runs only for requests that carry the preview cookie (see config.has): their pages are answered by /exp-draft,
// which renders the draft for the token in the cookie. Every other request goes to the cached pages untouched.
import { NextResponse, type NextRequest } from 'next/server';

export function proxy(request: NextRequest): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = `/exp-draft${url.pathname === '/' ? '' : url.pathname}`;
  const response = NextResponse.rewrite(url);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

// the matcher must be a literal: exp_preview is PREVIEW_COOKIE of @exponentialcms/next
export const config = {
  matcher: [{ source: '/((?!api/|exp-draft|_next/|favicon.ico).*)', has: [{ type: 'cookie', key: 'exp_preview' }] }],
};
