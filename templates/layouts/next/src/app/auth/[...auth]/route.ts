// The editor sign-in: /auth/login?returnTo=/exp-edit/..., /auth/callback (the site redirects here after its web
// form), POST /auth/logout, /auth/refresh, /auth/session. 503 until the variables of the sign-in are set.
import { notConfigured } from '../../../exponential/editor-auth';
import { auth } from '../../../exponential/editor';

async function route(request: Request): Promise<Response> {
  try {
    return await auth().routes.GET(request);
  } catch (error) {
    return notConfigured(error);
  }
}

export const GET = route;
export const POST = route;
