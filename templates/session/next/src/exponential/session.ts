// The sign-in of this app, from the environment (server only: the route handlers, src/proxy.ts and server
// components import it, never a client component).
import type { AuthHandlers } from '@exponentialcms/auth/server';
import { EditorAuthNotConfigured, editorAuth, type EditorAuthEnv } from './editor-auth';
// @exp-if auth
import type { AccountEnv } from './account';
// @exp-endif

const env = (name: string): string | undefined => process.env[name];

/** The auth handlers (throws EditorAuthNotConfigured while a variable is missing). */
export function auth(): AuthHandlers {
  const names = ['EXPONENTIAL_URL', 'EXPONENTIAL_SITEACCESS', 'EXPONENTIAL_OAUTH_CLIENT_ID', 'EXPONENTIAL_OAUTH_CLIENT_SECRET', 'AUTH_SECRET', 'APP_URL'] as const;
  return editorAuth(Object.fromEntries(names.map((name) => [name, env(name)])) as EditorAuthEnv);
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
  const names = [
    'EXPONENTIAL_URL',
    'EXPONENTIAL_SITEACCESS',
    'APP_URL',
    'AUTH_SECRET',
    'EXPONENTIAL_SOCIAL_PROVIDERS',
    'EXPONENTIAL_OIDC_ISSUER',
    'EXPONENTIAL_OIDC_CLIENT_ID',
    'EXPONENTIAL_OIDC_CLIENT_SECRET',
  ] as const;
  return Object.fromEntries(names.map((name) => [name, env(name)])) as AccountEnv;
}
// @exp-endif
