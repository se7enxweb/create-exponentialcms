// The account page's data (server only): who is signed in, asked from the site with the user's own token. The hook
// (src/hooks.server.ts) has refreshed the session cookies and made the answer private, no-store; a refresh here gets
// the same tokens from the BFF's refresh coordinator, so its cookies are not needed again.
import { loadAccount } from '../../lib/server/account';
import { accountEnv, optionalAuth } from '../../lib/server/session';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ request }) => {
  const { setCookie: _ignored, ...view } = await loadAccount(request, optionalAuth(), accountEnv());
  return { view };
};
