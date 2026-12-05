// The write proxy of the live edit page (the sign-in is in session.ts), from the environment (server only: astro:env/server).
import { APP_URL, EXPONENTIAL_SITEACCESS, EXPONENTIAL_URL } from 'astro:env/server';
import { auth } from './session';
import { editProxy } from './edit-proxy';

export { auth };

/** POST /api/exp-edit: a GraphQL request of the edit page, sent to the site with the editor's token. */
export function forwardEdit(request: Request): Promise<Response> {
  return editProxy(request, { auth: auth(), site: EXPONENTIAL_URL ?? '', siteaccess: EXPONENTIAL_SITEACCESS, appUrl: APP_URL ?? '' });
}
