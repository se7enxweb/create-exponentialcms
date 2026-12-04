// Leaves the preview: draft mode off, the token cookie removed, back to the page (a path of this site only).
import { cookies, draftMode } from 'next/headers';
import { PREVIEW_COOKIE, safeRedirectPath } from '@exponentialcms/next';

export async function GET(request: Request): Promise<Response> {
  (await draftMode()).disable();
  (await cookies()).delete(PREVIEW_COOKIE);
  const to = safeRedirectPath(new URL(request.url).searchParams.get('to'));
  return new Response(null, { status: 307, headers: { Location: to, 'Cache-Control': 'no-store' } });
}
