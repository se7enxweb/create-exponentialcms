// The layout of the live edit page (?alias=news), for a signed-in editor only: read fresh for every request and never
// cached. 401 without a session.
import { exponential } from '../exponential/client';
import { aliasOf } from '../exponential/content';
import { EditorAuthNotConfigured } from '../exponential/editor-auth';
import { auth } from '../exponential/editor';
import { loadLayout } from '../exponential/layout';
import type { LayoutView } from '../../shared/exponential/view';

export default defineEventHandler(async (event): Promise<{ layout: LayoutView }> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store');
  let session;
  try {
    session = await auth().getSession(toWebRequest(event));
  } catch (error) {
    if (error instanceof EditorAuthNotConfigured) throw createError({ statusCode: 503, statusMessage: error.message });
    throw error;
  }
  for (const cookie of session.setCookie) appendResponseHeader(event, 'Set-Cookie', cookie);
  if (!session.tokens) throw createError({ statusCode: 401, statusMessage: 'Sign in first' });
  const raw = getQuery(event)['alias'];
  const alias = aliasOf(typeof raw === 'string' ? raw : '');
  if (alias === null) return { layout: null };
  try {
    return { layout: (await loadLayout(exponential(), alias)).layout };
  } catch (error) {
    console.error(error);
    throw createError({ statusCode: 502, statusMessage: 'The site could not be read' });
  }
});
