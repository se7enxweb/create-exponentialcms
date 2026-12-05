// The sign-in: /auth/login?returnTo=/path (&provider=google: social sign-in through the site), /auth/callback (the
// site redirects here after its web form), POST /auth/logout, /auth/refresh, /auth/session. 503 until the variables
// of the sign-in are set.
// @exp-if auth
// /auth/oidc/*: the same routes for the external OpenID Connect provider (EXPONENTIAL_OIDC_*).
import { handleOidc } from '../../exponential/account';
import { accountEnv } from '../../exponential/session';
// @exp-endif
import type { APIRoute } from 'astro';
import { notConfigured } from '../../exponential/editor-auth';
import { auth } from '../../exponential/session';

export const prerender = false;

export const ALL: APIRoute = async ({ request }) => {
  // @exp-if auth
  const oidc = await handleOidc(request, accountEnv());
  if (oidc) return oidc;
  // @exp-endif
  try {
    return (await auth().handle(request)) ?? new Response('Not found\n', { status: 404 });
  } catch (error) {
    return notConfigured(error);
  }
};
