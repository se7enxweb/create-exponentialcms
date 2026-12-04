// The preview route: /api/preview?token=<preview token>&to=/path. It checks the token with the site, keeps it in an
// HttpOnly cookie with this server's signature (server/exponential/preview.ts) and redirects to the page (a path of
// this site only). Editors get the token from the mutation createPreviewToken (Exponential's preview links).
import { createPreviewHandler, PREVIEW_COOKIE } from '@exponentialcms/client';
import { exponential } from '../exponential/client';
import { PREVIEW_SIGNATURE_COOKIE, signPreviewToken } from '../exponential/preview';

export default defineEventHandler(async (event) => {
  if (!signPreviewToken('probe')) {
    return new Response('previews need EXPONENTIAL_PREVIEW_SECRET or EXPONENTIAL_WEBHOOK_SECRET', { status: 503 });
  }
  const response = await createPreviewHandler({ client: exponential() })(toWebRequest(event));
  const token = getQuery(event)['token'];
  const cookie = response.headers.get('Set-Cookie');
  if (response.status === 307 && typeof token === 'string' && cookie?.startsWith(`${PREVIEW_COOKIE}=${token};`)) {
    // the same attributes (HttpOnly, SameSite, Max-Age, Secure) for the signature
    const signature = signPreviewToken(token) ?? '';
    response.headers.append('Set-Cookie', `${PREVIEW_SIGNATURE_COOKIE}=${signature}${cookie.slice(`${PREVIEW_COOKIE}=${token}`.length)}`);
  }
  return response;
});
