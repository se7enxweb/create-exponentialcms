// The hooks of this app:
//
// - the editor sign-in (--layouts): /auth/login, /auth/callback, POST /auth/logout, /auth/refresh, /auth/session,
//   answered by @exponentialcms/auth/server; and the live edit pages /exp-edit/..., for signed-in editors only (anyone
//   else goes to /auth/login first), private, no-store. /exp-edit is a reserved path of this app.
// - exponentialHandle(): the purge tags of every query of a page's load, written once as Cache-Tag on the page;
//   previews private, no-store.
import { redirect, type Handle } from '@sveltejs/kit';
import { sequence } from '@sveltejs/kit/hooks';
import { exponentialHandle, exponentialHandleFetch } from '@exponentialcms/sveltekit';
import { EditorAuthNotConfigured, notConfigured } from './lib/server/editor-auth';
import { auth } from './lib/server/editor';

const editor: Handle = async ({ event, resolve }) => {
  const path = event.url.pathname;
  if (/^\/auth(?:\/|$)/.test(path)) {
    try {
      return (await auth().handle(event.request)) ?? resolve(event);
    } catch (error) {
      return notConfigured(error);
    }
  }
  if (!/^\/exp-edit(?:\/|$)/.test(path)) return resolve(event);
  let session;
  try {
    session = await auth().getSession(event.request);
  } catch (error) {
    if (error instanceof EditorAuthNotConfigured) return notConfigured(error);
    throw error;
  }
  if (!session.tokens) {
    const to = `/auth/login?returnTo=${encodeURIComponent(path)}`;
    if (session.setCookie.length === 0) redirect(302, to);
    const headers = new Headers({ Location: to, 'Cache-Control': 'private, no-store' });
    for (const cookie of session.setCookie) headers.append('Set-Cookie', cookie);
    return new Response(null, { status: 302, headers });
  }
  const response = await resolve(event);
  response.headers.set('Cache-Control', 'private, no-store');
  for (const cookie of session.setCookie) response.headers.append('Set-Cookie', cookie);
  return response;
};

export const handle = sequence(editor, exponentialHandle());
export const handleFetch = exponentialHandleFetch();
