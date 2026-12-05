// The hooks of this app:
//
// - the editor sign-in (--layouts): /auth/login, /auth/callback, POST /auth/logout, /auth/refresh, /auth/session,
//   answered by @exponentialcms/auth/server; and the live edit pages /exp-edit/..., for signed-in editors only (anyone
//   else goes to /auth/login first), private, no-store. /exp-edit is a reserved path of this app.
// - exponentialHandle(): the purge tags of every query of a page's load, written once as Cache-Tag on the page;
//   previews private, no-store.
import { exponentialHandle, exponentialHandleFetch, type HandleEventLike, type ResolveLike } from '@exponentialcms/sveltekit';
import { EditorAuthNotConfigured, notConfigured } from './lib/server/editor-auth';
import { auth } from './lib/server/editor';

function privateResponse(response: Response, setCookie: readonly string[]): Response {
  response.headers.set('Cache-Control', 'private, no-store');
  for (const cookie of setCookie) response.headers.append('Set-Cookie', cookie);
  return response;
}

export async function handle<E extends HandleEventLike>({ event, resolve }: { event: E; resolve: ResolveLike<E> }): Promise<Response> {
  const cacheTags = exponentialHandle<E>();
  const path = new URL(event.request.url).pathname;
  if (/^\/auth(?:\/|$)/.test(path)) {
    try {
      return (await auth().handle(event.request)) ?? cacheTags({ event, resolve });
    } catch (error) {
      return notConfigured(error);
    }
  }
  if (!/^\/exp-edit(?:\/|$)/.test(path)) return cacheTags({ event, resolve });
  let session;
  try {
    session = await auth().getSession(event.request);
  } catch (error) {
    if (error instanceof EditorAuthNotConfigured) return notConfigured(error);
    throw error;
  }
  if (!session.tokens) {
    return privateResponse(new Response(null, { status: 302, headers: { Location: `/auth/login?returnTo=${encodeURIComponent(path)}` } }), session.setCookie);
  }
  return privateResponse(await cacheTags({ event, resolve }), session.setCookie);
}

export const handleFetch = exponentialHandleFetch();
