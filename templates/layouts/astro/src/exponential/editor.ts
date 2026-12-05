// The editor sign-in and the write proxy of this app, from the environment (server only: astro:env/server).
import { APP_URL, AUTH_SECRET, EXPONENTIAL_OAUTH_CLIENT_ID, EXPONENTIAL_OAUTH_CLIENT_SECRET, EXPONENTIAL_SITEACCESS, EXPONENTIAL_URL } from 'astro:env/server';
import type { AuthHandlers } from '@exponentialcms/auth/server';
import { editorAuth } from './editor-auth';
import { editProxy } from './edit-proxy';

/** The auth handlers (throws EditorAuthNotConfigured while a variable is missing). */
export function auth(): AuthHandlers {
  return editorAuth({ EXPONENTIAL_URL, EXPONENTIAL_SITEACCESS, EXPONENTIAL_OAUTH_CLIENT_ID, EXPONENTIAL_OAUTH_CLIENT_SECRET, AUTH_SECRET, APP_URL });
}

/** POST /api/exp-edit: a GraphQL request of the edit page, sent to the site with the editor's token. */
export function forwardEdit(request: Request): Promise<Response> {
  return editProxy(request, { auth: auth(), site: EXPONENTIAL_URL ?? '', siteaccess: EXPONENTIAL_SITEACCESS, appUrl: APP_URL ?? '' });
}
