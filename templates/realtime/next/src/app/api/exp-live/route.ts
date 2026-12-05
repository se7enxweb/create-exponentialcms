// The live events of the signed-in user (--realtime): the site's event stream with the user's token, added here on the
// server from the session cookie; the browser never holds a token. Every request opens its own stream: a route
// handler that reads its request is never cached (Cache Components need no segment config for it).
import { notConfigured } from '../../../exponential/editor-auth';
import { forwardLive } from '../../../exponential/live';

export async function GET(request: Request): Promise<Response> {
  try {
    return await forwardLive(request);
  } catch (error) {
    return notConfigured(error);
  }
}
// No other method: Next.js answers 405 to them.
