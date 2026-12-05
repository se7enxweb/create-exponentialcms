// The sign-in of this app, from the environment (server only: astro:env/server).
import { APP_URL, AUTH_SECRET, EXPONENTIAL_OAUTH_CLIENT_ID, EXPONENTIAL_OAUTH_CLIENT_SECRET, EXPONENTIAL_SITEACCESS, EXPONENTIAL_URL } from 'astro:env/server';
// @exp-if auth
import { EXPONENTIAL_OIDC_CLIENT_ID, EXPONENTIAL_OIDC_CLIENT_SECRET, EXPONENTIAL_OIDC_ISSUER, EXPONENTIAL_SOCIAL_PROVIDERS } from 'astro:env/server';
import type { AccountEnv } from './account';
// @exp-endif
import type { AuthHandlers } from '@exponentialcms/auth/server';
import { EditorAuthNotConfigured, editorAuth } from './editor-auth';

/** The auth handlers (throws EditorAuthNotConfigured while a variable is missing). */
export function auth(): AuthHandlers {
  return editorAuth({ EXPONENTIAL_URL, EXPONENTIAL_SITEACCESS, EXPONENTIAL_OAUTH_CLIENT_ID, EXPONENTIAL_OAUTH_CLIENT_SECRET, AUTH_SECRET, APP_URL });
}

/** The auth handlers, or undefined while the sign-in is not configured. */
export function optionalAuth(): AuthHandlers | undefined {
  try {
    return auth();
  } catch (error) {
    if (error instanceof EditorAuthNotConfigured) return undefined;
    throw error;
  }
}
// @exp-if auth

/** The variables of the account page and the external sign-in. */
export function accountEnv(): AccountEnv {
  return {
    EXPONENTIAL_URL,
    EXPONENTIAL_SITEACCESS,
    APP_URL,
    AUTH_SECRET,
    EXPONENTIAL_SOCIAL_PROVIDERS,
    EXPONENTIAL_OIDC_ISSUER,
    EXPONENTIAL_OIDC_CLIENT_ID,
    EXPONENTIAL_OIDC_CLIENT_SECRET,
  };
}
// @exp-endif
