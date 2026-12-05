// The sign-in: /auth/login?returnTo=/path (&provider=google: social sign-in through the site), /auth/callback (the
// site redirects here after its web form), POST /auth/logout, /auth/refresh, /auth/session. 503 until the variables
// of the sign-in are set.
// @exp-if auth
// /auth/oidc/*: the same routes for the external OpenID Connect provider (EXPONENTIAL_OIDC_*).
import { handleOidc } from '../../../exponential/account';
import { accountEnv } from '../../../exponential/session';
// @exp-endif
import { notConfigured } from '../../../exponential/editor-auth';
import { auth } from '../../../exponential/session';

async function route(request: Request): Promise<Response> {
  // @exp-if auth
  const oidc = await handleOidc(request, accountEnv());
  if (oidc) return oidc;
  // @exp-endif
  try {
    return await auth().routes.GET(request);
  } catch (error) {
    return notConfigured(error);
  }
}

export const GET = route;
export const POST = route;
