// The preview route: /api/preview?token=<preview token>&to=/path. It checks the token with the site, keeps it in an
// HttpOnly cookie and redirects to the page (a path of this site only). Editors get the token from the mutation
// createPreviewToken (Exponential's preview links).
import type { APIRoute } from 'astro';
import { createPreviewHandler } from '@exponentialcms/client';
import { exponential } from '../../exponential/client';

export const prerender = false;

export const GET: APIRoute = ({ request }) => createPreviewHandler({ client: exponential() })(request);
