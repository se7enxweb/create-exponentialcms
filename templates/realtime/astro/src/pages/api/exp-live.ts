// The live events of the signed-in user (--realtime): the site's event stream with the user's token, added here on the
// server from the session cookie; the browser never holds a token. Other methods: liveProxy answers 405.
import type { APIRoute } from 'astro';
import { notConfigured } from '../../exponential/editor-auth';
import { forwardLive } from '../../exponential/live';

export const prerender = false;

export const ALL: APIRoute = async ({ request }) => {
  try {
    return await forwardLive(request);
  } catch (error) {
    return notConfigured(error);
  }
};
