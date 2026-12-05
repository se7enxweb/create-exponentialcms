// The write proxy of the live edit page (server only): POST /api/exp-edit takes a GraphQL request of the page in
// the browser and sends it to the site with the signed-in editor's token, which never leaves the server. The site
// checks the editor's own rights: the proxy adds no rights of its own and holds no key.
//
// Only this app's own pages may call it: the Origin must be APP_URL's, the header X-Exp-Edit must be there (a form
// of another site cannot set it, and a script of another site cannot send it without a preflight that is refused),
// and the body must be a JSON GraphQL request of at most 256 KiB. A subscription is refused.
import type { AuthHandlers } from '@exponentialcms/auth/server';

const MAX_BODY = 256 * 1024;

function answer(status: number, message: string, code: string, setCookie: readonly string[] = []): Response {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=UTF-8', 'Cache-Control': 'private, no-store' });
  for (const cookie of setCookie) headers.append('Set-Cookie', cookie);
  return new Response(JSON.stringify({ errors: [{ message, extensions: { code } }] }), { status, headers });
}

/** Options of {@link editProxy}. */
export interface EditProxyOptions {
  auth: AuthHandlers;
  /** The site (EXPONENTIAL_URL) and its siteaccess. */
  site: string;
  siteaccess?: string | undefined;
  /** The address of this app (APP_URL): requests must come from its origin. */
  appUrl: string;
  fetch?: typeof fetch;
}

/** Answers POST /api/exp-edit. */
export async function editProxy(request: Request, options: EditProxyOptions): Promise<Response> {
  if (request.method !== 'POST') return answer(405, 'POST only.', 'METHOD_NOT_ALLOWED');
  const origin = request.headers.get('origin');
  if (origin === null || origin !== new URL(options.appUrl).origin) return answer(403, 'Only the pages of this app may write.', 'FORBIDDEN');
  const site = request.headers.get('sec-fetch-site');
  if (site !== null && site !== 'same-origin') return answer(403, 'Only the pages of this app may write.', 'FORBIDDEN');
  if (request.headers.get('x-exp-edit') !== '1') return answer(403, 'The header X-Exp-Edit is missing.', 'FORBIDDEN');
  if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) return answer(415, 'Send JSON.', 'BAD_USER_INPUT');
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > MAX_BODY) return answer(413, 'The request is too large.', 'BAD_USER_INPUT');
  const text = await request.text();
  if (text.length > MAX_BODY) return answer(413, 'The request is too large.', 'BAD_USER_INPUT');
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return answer(400, 'The body is not JSON.', 'BAD_USER_INPUT');
  }
  const query = typeof body === 'object' && body !== null ? (body as Record<string, unknown>)['query'] : undefined;
  if (typeof query !== 'string' || query.trim() === '') return answer(400, 'A GraphQL query is required.', 'BAD_USER_INPUT');
  if (/\bsubscription\b/.test(query.replace(/#[^\n\r]*/g, ' ').replace(/"(?:[^"\\]|\\.)*"/g, '""'))) {
    return answer(400, 'Subscriptions are not sent through the edit proxy.', 'BAD_USER_INPUT');
  }
  const session = await options.auth.getSession(request);
  if (!session.tokens) return answer(401, 'Sign in first.', 'UNAUTHENTICATED', session.setCookie);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Authorization: `Bearer ${session.tokens.accessToken}`,
  };
  if (options.siteaccess) headers['X-Siteaccess'] = options.siteaccess;
  const upstream = await (options.fetch ?? fetch)(`${options.site.replace(/\/+$/, '')}/api/graphql`, { method: 'POST', headers, body: text, redirect: 'error' });
  const out = new Headers({ 'Content-Type': upstream.headers.get('content-type') ?? 'application/json', 'Cache-Control': 'private, no-store' });
  for (const name of ['x-request-id', 'x-graphql-schema', 'x-exponential-cache-tags']) {
    const value = upstream.headers.get(name);
    if (value !== null) out.set(name, value);
  }
  for (const cookie of session.setCookie) out.append('Set-Cookie', cookie);
  return new Response(await upstream.text(), { status: upstream.status, headers: out });
}
