// GET /api/account: the account page's data (who is signed in, asked from the site with the user's own token; the
// site's account pages; the sign-in choices). Holds no token. Private, no-store; a refreshed session cookie is set.
import { loadAccount } from '../exponential/account';
import { accountEnv, optionalAuth } from '../exponential/session';

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store');
  const { setCookie, ...view } = await loadAccount(toWebRequest(event), optionalAuth(), accountEnv());
  for (const cookie of setCookie) appendResponseHeader(event, 'Set-Cookie', cookie);
  return view;
});
