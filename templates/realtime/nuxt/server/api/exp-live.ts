// The live events of the signed-in user (--realtime): the site's event stream with the user's token, added here on the
// server from the session cookie; the browser never holds a token. Any method but GET: 405 (liveProxy answers it).
import { notConfigured } from '../exponential/editor-auth';
import { forwardLive } from '../exponential/live';

export default defineEventHandler(async (event) => {
  let answer: Response;
  try {
    answer = await forwardLive(toWebRequest(event));
  } catch (error) {
    answer = notConfigured(error);
  }
  return sendWebResponse(event, answer);
});
