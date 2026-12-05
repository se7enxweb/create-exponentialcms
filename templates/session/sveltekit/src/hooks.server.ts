// The hooks of this app:
//
// - the sign-in: /auth/login, /auth/callback, POST /auth/logout, /auth/refresh, /auth/session, answered by
//   @exponentialcms/auth/server.
// @exp-if auth
// - /auth/oidc/*: the same for the external OpenID Connect provider (EXPONENTIAL_OIDC_*); /account: the account
//   page, whose session cookies are refreshed here before it renders.
// @exp-endif
// @exp-if layouts
// - the live edit pages /exp-edit/..., for signed-in editors only (anyone else goes to /auth/login first). /exp-edit
//   is a reserved path of this app.
// @exp-endif
// @exp-if commerce
// - /basket: the basket page, whose session cookies are refreshed here before it renders; private, no-store.
// @exp-endif
// - exponentialHandle(): the purge tags of every query of a page's load, written once as Cache-Tag on the page;
//   previews private, no-store. Pages of a session are private, no-store.
import { exponentialHandle, exponentialHandleFetch, type HandleEventLike, type ResolveLike } from '@exponentialcms/sveltekit';
import { notConfigured } from './lib/server/editor-auth';
// @exp-if layouts
import { EditorAuthNotConfigured } from './lib/server/editor-auth';
// @exp-endif
import { auth } from './lib/server/session';
// @exp-if auth
import { accountCookies, handleOidc } from './lib/server/account';
import { accountEnv, optionalAuth } from './lib/server/session';
// @exp-endif
// @exp-if commerce
import { optionalAuth as optionalSession } from './lib/server/session';
// @exp-endif

function privateResponse(response: Response, setCookie: readonly string[]): Response {
  response.headers.set('Cache-Control', 'private, no-store');
  for (const cookie of setCookie) response.headers.append('Set-Cookie', cookie);
  return response;
}

export async function handle<E extends HandleEventLike>({ event, resolve }: { event: E; resolve: ResolveLike<E> }): Promise<Response> {
  const cacheTags = exponentialHandle<E>();
  const path = new URL(event.request.url).pathname;
  if (/^\/auth(?:\/|$)/.test(path)) {
    // @exp-if auth
    const oidc = await handleOidc(event.request, accountEnv());
    if (oidc) return oidc;
    // @exp-endif
    try {
      return (await auth().handle(event.request)) ?? cacheTags({ event, resolve });
    } catch (error) {
      return notConfigured(error);
    }
  }
  // @exp-if auth
  if (path === '/account') {
    const cookies = await accountCookies(event.request, optionalAuth(), accountEnv());
    return privateResponse(await resolve(event), cookies);
  }
  // @exp-endif
  // @exp-if commerce
  if (path === '/basket') {
    const session = optionalSession();
    const cookies = session ? (await session.getSession(event.request)).setCookie : [];
    return privateResponse(await resolve(event), cookies);
  }
  // @exp-endif
  // @exp-if layouts
  if (/^\/exp-edit(?:\/|$)/.test(path)) {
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
  // @exp-endif
  return cacheTags({ event, resolve });
}

export const handleFetch = exponentialHandleFetch();
