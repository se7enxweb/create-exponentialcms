// The live events of the signed-in user (--realtime): the site's event stream with the user's token, added here on the
// server from the session cookie; the browser never holds a token. Other methods: SvelteKit answers 405.
import { notConfigured } from '../../../lib/server/editor-auth';
import { forwardLive } from '../../../lib/server/live';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ request }) => {
  try {
    return await forwardLive(request);
  } catch (error) {
    return notConfigured(error);
  }
};
