// The editor sign-in: /auth/login?returnTo=/exp-edit/..., /auth/callback (the site redirects here after its web
// form), POST /auth/logout, /auth/refresh, /auth/session. 503 until the variables of the sign-in are set.
import { notConfigured } from '../../exponential/editor-auth';
import { auth } from '../../exponential/editor';

export default defineEventHandler(async (event) => {
  try {
    return await auth().routes.GET(toWebRequest(event));
  } catch (error) {
    return notConfigured(error);
  }
});
