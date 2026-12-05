// The write proxy of the live edit page, from the environment (server only: the route handlers and src/proxy.ts import
// it, never a client component). The sign-in is in session.ts.
import { auth } from './session';
import { editProxy } from './edit-proxy';

export { auth };

/** POST /api/exp-edit: a GraphQL request of the edit page, sent to the site with the editor's token. */
export function forwardEdit(request: Request): Promise<Response> {
  return editProxy(request, {
    auth: auth(),
    site: process.env['EXPONENTIAL_URL'] ?? '',
    siteaccess: process.env['EXPONENTIAL_SITEACCESS'],
    appUrl: process.env['APP_URL'] ?? '',
  });
}
