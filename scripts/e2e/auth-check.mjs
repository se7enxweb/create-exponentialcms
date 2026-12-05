// The checks of --auth against the mock site (scripts/e2e/server-check.mjs runs them with --auth): the account page
// signed out (the site's own registration and password reset pages, no password field of its own), social sign-in
// through the site, the sign-in through the site's web form back to /account, who is signed in (currentUser with the
// user's token, which never reaches the page), the site's two-step sign-in and passkey pages, the refusal of a
// cross-site sign-out, an Origin-only same-origin sign-out, and the sign-in with an external OpenID Connect provider
// (the mock's, at <mock>/oidc) to the end: discovery, PKCE and a nonce, the RS256 id_token checked through the JWKS,
// and the refusal of an id_token with a bad signature, another nonce, another audience, another issuer, or expired.
// A live run checks the signed-out page and the external sign-in's 503 while it is not configured (the live site
// has no client for the app).
import { Buffer } from 'node:buffer';
import { URLSearchParams } from 'node:url';
import { Jar, isPrivate } from './layouts-check.mjs';

/** The extra variables of an --auth app: the social providers of the account page. */
export function authEnv() {
  return { EXPONENTIAL_SOCIAL_PROVIDERS: 'google, github, not a key' };
}

const OIDC_CLIENT = { clientId: 'e2e-oidc-app', clientSecret: 'e2e-oidc-secret-not-a-real-one' };
const OIDC_USER = { login: 'ada', password: 'e2e-ada-password', sub: 'oidc-user-ada', email: 'ada@example.org', name: 'Ada' };

/** The options of the mock's external OpenID Connect provider for an app at `base`. */
export function oidcOptions(base) {
  return { clients: [{ ...OIDC_CLIENT, redirectUris: [`${base}/auth/oidc/callback`] }], users: [OIDC_USER] };
}

/** The variables of the app's external sign-in against the mock's provider. */
export function oidcEnv(mockUrl) {
  return { EXPONENTIAL_OIDC_ISSUER: `${mockUrl}/oidc`, EXPONENTIAL_OIDC_CLIENT_ID: OIDC_CLIENT.clientId, EXPONENTIAL_OIDC_CLIENT_SECRET: OIDC_CLIENT.clientSecret };
}

const hiddenFields = (html) => {
  const fields = new URLSearchParams();
  for (const m of html.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)">/g)) fields.set(m[1], m[2].replace(/&#(\d+);/g, (_, c) => String.fromCharCode(Number(c))));
  return fields;
};

/**
 * The external sign-in from /auth/oidc/login through the provider's form: returns the authorization request, the
 * app's answer to the callback and the browser's cookies after it.
 */
async function oidcSignIn(base, get) {
  const jar = new Jar();
  const login = await get('/auth/oidc/login?returnTo=%2Faccount');
  jar.take(login.headers);
  const authorize = new URL(login.headers.get('location') ?? '', base);
  const form = await fetch(authorize, { redirect: 'manual' });
  const fields = hiddenFields(await form.text());
  fields.set('login', OIDC_USER.login);
  fields.set('password', OIDC_USER.password);
  const signedIn = await fetch(authorize.origin + authorize.pathname, { method: 'POST', redirect: 'manual', body: fields });
  const callback = new URL(signedIn.headers.get('location') ?? '', base);
  const done = await get(callback.pathname + callback.search, { Cookie: jar.header() });
  const before = jar.header();
  jar.take(done.headers);
  return { login, authorize, callback, done, jar, before };
}

const oidcSessionSet = (headers) => (headers.getSetCookie?.() ?? []).some((c) => /^exp-oidc-session=[^;]+/.test(c) && !/max-age=0/i.test(c));

export async function checkAuth({ base, mockUrl, check, get, live, mock }) {
  const site = `${mockUrl}/site`;
  const out = await get('/account');
  check('account: 200 signed out', out.status === 200 && /data-exp-account="signed-out"/.test(out.text), String(out.status));
  check('account: private, no-store', isPrivate(out.headers), out.headers.get('cache-control') ?? '');
  check('account: no password or code field of its own', !/type="password"|name="(password|otp|code)"/i.test(out.text));
  if (live) {
    // the external provider answers 503 until EXPONENTIAL_OIDC_* is set
    const oidc = await get('/auth/oidc/login?returnTo=%2Faccount');
    check('external sign-in: 503 while not configured', oidc.status === 503, String(oidc.status));
    return;
  }
  check('account: registration is the site\'s page', out.text.includes(`href="${site}/user/register"`));
  check('account: password reset is the site\'s page', out.text.includes(`href="${site}/user/forgotpassword"`));
  check('account: a sign-in link', /href="\/auth\/login\?returnTo=\/account"/.test(out.text));
  const providers = [...out.text.matchAll(/data-exp-provider="([^"]+)"/g)].map((m) => m[1]);
  check('account: the social providers of the environment, invalid keys left out', providers.join(',') === 'google,github', providers.join(','));
  check('account: the external sign-in offered', /data-exp-oidc="signed-out"/.test(out.text) && /href="\/auth\/oidc\/login\?returnTo=\/account"/.test(out.text));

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

  // the external OpenID Connect provider (the mock's at <mock>/oidc): discovery, PKCE and a nonce, the id_token checked
  const issuer = `${mockUrl}/oidc`;
  const good = await oidcSignIn(base, get);
  const asked = good.authorize.searchParams;
  check('oidc: to the provider\'s authorization endpoint from its discovery document', good.login.status === 302 && `${good.authorize.origin}${good.authorize.pathname}` === `${issuer}/authorize`, good.authorize.origin + good.authorize.pathname);
  check('oidc: scope openid, PKCE S256, a nonce and a state', /(^| )openid( |$)/.test(asked.get('scope') ?? '') && asked.get('code_challenge_method') === 'S256' && /^[A-Za-z0-9_-]{20,}$/.test(asked.get('nonce') ?? '') && (asked.get('state') ?? '').length >= 20, [...asked.keys()].join(','));
  check('oidc: the provider returns a code to the app\'s callback', good.callback.href.startsWith(`${base}/auth/oidc/callback?`) && good.callback.searchParams.has('code'), good.callback.origin + good.callback.pathname);
  check('oidc: the callback signs in and returns to /account', good.done.status === 302 && new URL(good.done.headers.get('location') ?? '', base).pathname === '/account' && oidcSessionSet(good.done.headers), `${good.done.status} ${good.done.headers.get('location') ?? ''}`);
  const issued = mock?.oidc?.issued.at(-1);
  check('oidc: the id_token was RS256 with the nonce of the request', issued !== undefined && issued.fault === undefined && JSON.parse(Buffer.from(issued.idToken.split('.')[0], 'base64url').toString()).alg === 'RS256' && JSON.parse(Buffer.from(issued.idToken.split('.')[1], 'base64url').toString()).nonce === asked.get('nonce'));
  const withOidc = await get('/account', { Cookie: good.jar.header() });
  good.jar.take(withOidc.headers);
  check('oidc: /account shows the provider\'s subject', /data-exp-oidc="signed-in"/.test(withOidc.text) && withOidc.text.includes(OIDC_USER.sub), withOidc.text.match(/data-exp-oidc="[^"]*"/)?.[0] ?? String(withOidc.status));
  check('oidc: no token in the page', !/eyJ[A-Za-z0-9_-]{10,}\.|oidcat_|id_token/.test(withOidc.text));
  check('oidc: the Exponential session is a separate one (signed out)', /data-exp-account="signed-out"/.test(withOidc.text));
  const replay = await get(good.callback.pathname + good.callback.search, { Cookie: good.before });
  check('oidc: the same callback a second time is refused', replay.status === 400 && !oidcSessionSet(replay.headers), String(replay.status));

  // an id_token the app must refuse: each made wrong in one way by the provider
  const faults = [
    ['signature', 'a bad signature (a key the JWKS does not publish)'],
    ['nonce', 'another nonce'],
    ['audience', 'another audience'],
    ['expired', 'an expired one'],
    ['issuer', 'another issuer'],
  ];
  for (const [fault, label] of faults) {
    if (!mock?.oidc) {
      check(`oidc: ${label} refused`, false, 'the mock has no OpenID Connect provider');
      continue;
    }
    mock.oidc.faultNextIdToken(fault);
    const bad = await oidcSignIn(base, get);
    const delivered = mock.oidc.issued.at(-1)?.fault === fault;
    const page = await get('/account', { Cookie: bad.jar.header() });
    check(`oidc: ${label} refused`, delivered && bad.done.status === 400 && !oidcSessionSet(bad.done.headers) && /data-exp-oidc="signed-out"/.test(page.text), `${delivered ? 'delivered' : 'NOT delivered'}, callback ${bad.done.status}, ${page.text.match(/data-exp-oidc="[^"]*"/)?.[0] ?? ''}`);
  }

  // the provider's sign-out: cross-site refused, then same-origin
  const crossOidc = await fetch(`${base}/auth/oidc/logout`, { method: 'POST', redirect: 'manual', headers: { Origin: 'https://evil.example', Cookie: good.jar.header() } });
  check('oidc: a cross-site sign-out is refused', crossOidc.status === 403, String(crossOidc.status));
  const outOidc = await fetch(`${base}/auth/oidc/logout`, { method: 'POST', redirect: 'manual', headers: { Origin: base, Cookie: good.jar.header() } });
  good.jar.take(outOidc.headers);
  const afterOidc = await get('/account', { Cookie: good.jar.header() });
  check('oidc: a same-origin sign-out signs out of the provider', outOidc.status < 400 && /data-exp-oidc="signed-out"/.test(afterOidc.text), String(outOidc.status));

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
