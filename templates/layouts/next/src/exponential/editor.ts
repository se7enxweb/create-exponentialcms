// The editor sign-in and the write proxy of this app, from the environment (server only: the route handlers and
// src/proxy.ts import it, never a client component).
import type { AuthHandlers } from '@exponentialcms/auth/server';
import { editorAuth, type EditorAuthEnv } from './editor-auth';
import { editProxy } from './edit-proxy';

/** The auth handlers (throws EditorAuthNotConfigured while a variable is missing). */
export function auth(): AuthHandlers {
  const env = (name: keyof EditorAuthEnv): string | undefined => process.env[name];
  return editorAuth({
    EXPONENTIAL_URL: env('EXPONENTIAL_URL'),
    EXPONENTIAL_SITEACCESS: env('EXPONENTIAL_SITEACCESS'),
    EXPONENTIAL_OAUTH_CLIENT_ID: env('EXPONENTIAL_OAUTH_CLIENT_ID'),
    EXPONENTIAL_OAUTH_CLIENT_SECRET: env('EXPONENTIAL_OAUTH_CLIENT_SECRET'),
    AUTH_SECRET: env('AUTH_SECRET'),
    APP_URL: env('APP_URL'),
  });
}

/** POST /api/exp-edit: a GraphQL request of the edit page, sent to the site with the editor's token. */
export function forwardEdit(request: Request): Promise<Response> {
  return editProxy(request, {
    auth: auth(),
    site: process.env['EXPONENTIAL_URL'] ?? '',
    siteaccess: process.env['EXPONENTIAL_SITEACCESS'],
    appUrl: process.env['APP_URL'] ?? '',
  });
}
