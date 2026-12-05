// The checks of --auth against the mock site (scripts/e2e/server-check.mjs runs them with --auth): the account page
// signed out (the site's own registration and password reset pages, no password field of its own), social sign-in
// through the site, the sign-in through the site's web form back to /account, who is signed in (currentUser with the
// user's token, which never reaches the page), the site's two-step sign-in and passkey pages, the refusal of a
// cross-site sign-out, an Origin-only same-origin sign-out, and the external OpenID Connect sign-in answering 503
// while it is not configured. A live run checks the signed-out page only (the live site has no client for the app).
import { URLSearchParams } from 'node:url';
import { Jar, isPrivate } from './layouts-check.mjs';

/** The extra variables of an --auth app: the social providers of the account page. */
export function authEnv() {
  return { EXPONENTIAL_SOCIAL_PROVIDERS: 'google, github, not a key' };
}

export async function checkAuth({ base, mockUrl, check, get, live }) {
  const site = `${mockUrl}/site`;
  const out = await get('/account');
  check('account: 200 signed out', out.status === 200 && /data-exp-account="signed-out"/.test(out.text), String(out.status));
  check('account: private, no-store', isPrivate(out.headers), out.headers.get('cache-control') ?? '');
  check('account: no password or code field of its own', !/type="password"|name="(password|otp|code)"/i.test(out.text));
  if (live) return;
  check('account: registration is the site\'s page', out.text.includes(`href="${site}/user/register"`));
  check('account: password reset is the site\'s page', out.text.includes(`href="${site}/user/forgotpassword"`));
  check('account: a sign-in link', /href="\/auth\/login\?returnTo=\/account"/.test(out.text));
  const providers = [...out.text.matchAll(/data-exp-provider="([^"]+)"/g)].map((m) => m[1]);
  check('account: the social providers of the environment, invalid keys left out', providers.join(',') === 'google,github', providers.join(','));
  check('account: no external sign-in while it is not configured', !/data-exp-oidc=/.test(out.text));

  // social sign-in goes through the site's own page, which returns to the authorization (PKCE) of this app
  const social = await get('/auth/login?provider=google&returnTo=%2Faccount');
  const target = new URL(social.headers.get('location') ?? '', base);
  const back = target.searchParams.get('RedirectURI') ?? '';
  check('social: to the site\'s user2fa/oauth/google', social.status >= 300 && social.status < 400 && target.href.startsWith(`${site}/user2fa/oauth/google?`), target.href.replace(/state=[^&]+/, 'state=<state>'));
  check('social: back through the site\'s authorization with PKCE', /^\/oauth\/authorize\?/.test(back) && /code_challenge_method=S256/.test(back), back.slice(0, 80));
  // the site's page signs the provider's user in (the mock's oauth.social) and continues the app's authorization
  const socialJar = new Jar();
  socialJar.take(social.headers);
  const sitePage = await fetch(target, { redirect: 'manual' });
  const toAuthorize = new URL(sitePage.headers.get('location') ?? '', target);
  const authorized = await fetch(toAuthorize, { redirect: 'manual', headers: { Cookie: (sitePage.headers.get('set-cookie') ?? '').split(';')[0] ?? '' } });
  const socialCallback = new URL(authorized.headers.get('location') ?? '', base);
  check('social: the site signs in and returns a code to the app', sitePage.status === 302 && authorized.status === 302 && socialCallback.href.startsWith(`${base}/auth/callback?`) && socialCallback.searchParams.has('code'), `${sitePage.status} ${authorized.status}`);
  const socialDone = await get(socialCallback.pathname + socialCallback.search, { Cookie: socialJar.header() });
  socialJar.take(socialDone.headers);
  const socialAccount = await get('/account', { Cookie: socialJar.header() });
  check('social: back on /account signed in', /data-exp-account="signed-in"/.test(socialAccount.text), String(socialAccount.status));
  const badProvider = await get('/auth/login?provider=..%2Fevil&returnTo=%2Faccount');
  check('social: a provider key that is not one is refused', badProvider.status >= 400 && badProvider.status < 500, String(badProvider.status));

  // the external provider answers 503 until EXPONENTIAL_OIDC_* is set
  const oidc = await get('/auth/oidc/login?returnTo=%2Faccount');
  check('external sign-in: 503 while not configured', oidc.status === 503, String(oidc.status));

  // the sign-in through the site's web form, back to /account
  const jar = new Jar();
  const login = await get('/auth/login?returnTo=%2Faccount');
  jar.take(login.headers);
  const authorize = new URL(login.headers.get('location') ?? '', base);
  const form = await fetch(authorize, { redirect: 'manual' });
  const html = await form.text();
  const fields = new URLSearchParams();
  for (const m of html.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)">/g)) fields.set(m[1], m[2].replace(/&#(\d+);/g, (_, c) => String.fromCharCode(Number(c))));
  fields.set('login', 'editor');
  fields.set('password', 'e2e-editor-password');
  const signedIn = await fetch(authorize.origin + authorize.pathname, { method: 'POST', redirect: 'manual', body: fields });
  const callback = new URL(signedIn.headers.get('location') ?? '', base);
  const done = await get(callback.pathname + callback.search, { Cookie: jar.header() });
  jar.take(done.headers);
  check('sign-in: back to /account with a session', done.status >= 300 && done.status < 400 && new URL(done.headers.get('location') ?? '', base).pathname === '/account', `${done.status} ${done.headers.get('location') ?? ''}`);

  const me = await get('/account', { Cookie: jar.header() });
  jar.take(me.headers);
  const name = /Signed in as <strong>([^<]*)<\/strong>/.exec(me.text)?.[1] ?? '';
  check('account: signed in, the user from the site', /data-exp-account="signed-in"/.test(me.text) && name !== '' && name !== 'a user of the site', name || me.text.slice(0, 200));
  check('account: private, no-store when signed in', isPrivate(me.headers), me.headers.get('cache-control') ?? '');
  check('account: no token in the page', !/mockat_|mockrt_|access_token|refresh_token/.test(me.text));
  check('account: two-step sign-in and passkeys are the site\'s pages', me.text.includes(`href="${site}/user2fa/setup"`) && me.text.includes(`href="${site}/user/passkeys"`));

  // sign-out: cross-site refused, the session survives; then an Origin-only same-origin POST
  const cross = await fetch(`${base}/auth/logout`, { method: 'POST', redirect: 'manual', headers: { Origin: 'https://evil.example', Cookie: jar.header() } });
  check('sign-out: a cross-site POST is refused', cross.status === 403, String(cross.status));
  const still = await get('/account', { Cookie: jar.header() });
  jar.take(still.headers);
  check('sign-out: the session survives the refused POST', /data-exp-account="signed-in"/.test(still.text));
  const logout = await fetch(`${base}/auth/logout`, { method: 'POST', redirect: 'manual', headers: { Origin: base, Cookie: jar.header() } });
  jar.take(logout.headers);
  const after = await get('/account', { Cookie: jar.header() });
  check('sign-out: an Origin-only same-origin POST signs out', logout.status < 400 && /data-exp-account="signed-out"/.test(after.text), `${logout.status}`);
}
