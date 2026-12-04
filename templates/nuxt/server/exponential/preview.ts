// The preview cookie of this app is signed: /api/preview sets exp_preview (the token, checked by the site) and
// exp_preview_sig, an HMAC of the token with a key only this server knows. /api/page bypasses its cache only for a
// token with a valid signature, so a made-up cookie gets the cached published page and costs no request to the site.
//
// The key: EXPONENTIAL_PREVIEW_SECRET, or else one derived from EXPONENTIAL_WEBHOOK_SECRET. Without either, no preview.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const PREVIEW_SIGNATURE_COOKIE = 'exp_preview_sig';

const TOKEN = /^[\w.-]{1,4096}$/;

function signingKey(): string | undefined {
  const own = process.env['EXPONENTIAL_PREVIEW_SECRET'];
  if (own) return own;
  const webhook = process.env['EXPONENTIAL_WEBHOOK_SECRET'];
  return webhook ? createHmac('sha256', webhook).update('exponential preview cookie').digest('hex') : undefined;
}

/** The signature of a preview token, or undefined when no key is set (previews are off). */
export function signPreviewToken(token: string): string | undefined {
  const key = signingKey();
  return key ? createHmac('sha256', key).update(token).digest('hex') : undefined;
}

/** The token of the cookies when it is well formed and its signature is this server's; else undefined. */
export function verifiedPreviewToken(token: string | undefined, signature: string | undefined): string | undefined {
  if (!token || !signature || !TOKEN.test(token) || !/^[0-9a-f]{64}$/.test(signature)) return undefined;
  const expected = signPreviewToken(token);
  if (!expected) return undefined;
  return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex')) ? token : undefined;
}
