// The live edit pages (/exp-edit/...) are for signed-in editors only: anyone else is sent to /auth/login and comes
// back after the site's web form. A refreshed session cookie is passed on; the answer is private, no-store.
// /exp-edit is a reserved path of this app: content at that URL alias in Exponential is not reachable.
import { defineMiddleware } from 'astro:middleware';
import { EditorAuthNotConfigured, notConfigured } from './exponential/editor-auth';
import { auth } from './exponential/editor';

export const onRequest = defineMiddleware(async (context, next) => {
  const path = context.url.pathname;
  if (!/^\/exp-edit(?:\/|$)/.test(path)) return next();
  let session;
  try {
    session = await auth().getSession(context.request);
  } catch (error) {
    if (error instanceof EditorAuthNotConfigured) return notConfigured(error);
    throw error;
  }
  const response = session.tokens
    ? await next()
    : new Response(null, { status: 302, headers: { Location: `/auth/login?returnTo=${encodeURIComponent(path)}` } });
  response.headers.set('Cache-Control', 'private, no-store');
  for (const cookie of session.setCookie) response.headers.append('Set-Cookie', cookie);
  return response;
});
