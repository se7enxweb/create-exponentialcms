// The live edit pages (/exp-edit/...) are for signed-in editors only: anyone else is sent to /auth/login and comes
// back after the site's web form. A refreshed session cookie is passed on; the answer is private, no-store.
// /exp-edit is a reserved path of this app: content at that URL alias in Exponential is not reachable.
import { EditorAuthNotConfigured } from '../exponential/editor-auth';
import { auth } from '../exponential/editor';

export default defineEventHandler(async (event) => {
  const path = event.path.split('?')[0] ?? '';
  if (!/^\/exp-edit(?:\/|$)/.test(path)) return;
  setResponseHeader(event, 'Cache-Control', 'private, no-store');
  let session;
  try {
    session = await auth().getSession(toWebRequest(event));
  } catch (error) {
    if (error instanceof EditorAuthNotConfigured) throw createError({ statusCode: 503, statusMessage: error.message });
    throw error;
  }
  for (const cookie of session.setCookie) appendResponseHeader(event, 'Set-Cookie', cookie);
  if (!session.tokens) return sendRedirect(event, `/auth/login?returnTo=${encodeURIComponent(path)}`, 302);
});
