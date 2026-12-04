// The preview route: /api/preview?token=<preview token>&to=/path. It checks the token with the site, switches
// Next.js draft mode on, keeps the token in an HttpOnly cookie and redirects to the page (a path of this site only).
// Editors get the token from the mutation createPreviewToken (Exponential's preview links).
import { draftMode } from 'next/headers';
import { createPreviewHandler } from '@exponentialcms/next';
import { exponential } from '../../../exponential/client';

export async function GET(request: Request): Promise<Response> {
  return createPreviewHandler({ client: exponential(), draftMode })(request);
}
