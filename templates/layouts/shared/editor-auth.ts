// The editor sign-in of this app (server only): a back end for front end (BFF) of @exponentialcms/auth. An editor
// signs in on the site's own web form (login, two-step sign-in, passkeys: the site does them, never this app), the
// site redirects to /auth/callback, and the tokens are kept in an encrypted HttpOnly cookie. They never reach the
// browser: the live edit page writes through /api/exp-edit, which adds the editor's token on the server.
//
// Routes (basePath /auth): /auth/login?returnTo=/path, /auth/callback, POST /auth/logout, /auth/refresh,
// /auth/session.
import { exponentialServer } from '@exponentialcms/auth';
import { createAuthHandlers, type AuthHandlers } from '@exponentialcms/auth/server';

/** The variables the sign-in reads (all server-side; none has a public prefix). */
export interface EditorAuthEnv {
  EXPONENTIAL_URL?: string | undefined;
  EXPONENTIAL_SITEACCESS?: string | undefined;
  /** The application registered in Exponential (Setup, oAuth admin) with APP_URL/auth/callback as its end point. */
  EXPONENTIAL_OAUTH_CLIENT_ID?: string | undefined;
  EXPONENTIAL_OAUTH_CLIENT_SECRET?: string | undefined;
  /** The key of the session cookie: random, at least 32 characters (openssl rand -base64 48). */
  AUTH_SECRET?: string | undefined;
  /** The address of this app as the browser sees it (https://www.example.com; http only on localhost). */
  APP_URL?: string | undefined;
}

/** Thrown when a variable of the sign-in is missing: the auth routes answer 503 then. */
export class EditorAuthNotConfigured extends Error {
  override name = 'EditorAuthNotConfigured';
}

let cached: { key: string; handlers: AuthHandlers } | undefined;

/** The auth handlers, made on first use from the environment (and again when it changed). */
export function editorAuth(env: EditorAuthEnv): AuthHandlers {
  const missing = (['EXPONENTIAL_URL', 'EXPONENTIAL_OAUTH_CLIENT_ID', 'EXPONENTIAL_OAUTH_CLIENT_SECRET', 'AUTH_SECRET', 'APP_URL'] as const).filter((name) => !env[name]);
  if (missing.length > 0) throw new EditorAuthNotConfigured(`the editor sign-in needs ${missing.join(', ')} (see .env.example)`);
  const secret = env.AUTH_SECRET ?? '';
  if (secret.length < 32) throw new EditorAuthNotConfigured('AUTH_SECRET must be at least 32 random characters (openssl rand -base64 48)');
  const key = JSON.stringify([env.EXPONENTIAL_URL, env.EXPONENTIAL_SITEACCESS, env.EXPONENTIAL_OAUTH_CLIENT_ID, env.APP_URL, secret.length]);
  if (cached?.key === key) return cached.handlers;
  const appUrl = (env.APP_URL ?? '').replace(/\/+$/, '');
  const siteaccess = env.EXPONENTIAL_SITEACCESS;
  const handlers = createAuthHandlers({
    server: exponentialServer(env.EXPONENTIAL_URL ?? '', siteaccess ? { siteaccess } : {}),
    client: {
      clientId: env.EXPONENTIAL_OAUTH_CLIENT_ID ?? '',
      clientSecret: env.EXPONENTIAL_OAUTH_CLIENT_SECRET ?? '',
      redirectUri: `${appUrl}/auth/callback`,
    },
    secrets: [secret],
    allowedOrigins: [new URL(appUrl).origin],
  });
  cached = { key, handlers };
  return handlers;
}

/** The answer of an auth route when the sign-in is not configured. */
export function notConfigured(error: unknown): Response {
  if (!(error instanceof EditorAuthNotConfigured)) throw error;
  return new Response(`${error.message}\n`, { status: 503, headers: { 'Content-Type': 'text/plain; charset=UTF-8', 'Cache-Control': 'no-store' } });
}
