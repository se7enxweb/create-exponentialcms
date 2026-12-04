// The preview route: /api/preview?token=<preview token>&to=/path. It checks the token with the site, keeps it in an
// HttpOnly cookie and redirects to the page (a path of this site only). Editors get the token from the mutation
// createPreviewToken (Exponential's preview links).
import { exponentialPreviewHandler } from '@exponentialcms/sveltekit';
import { exponential } from '../../../lib/exponential/client';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = (event) => exponentialPreviewHandler({ client: exponential() })(event);
