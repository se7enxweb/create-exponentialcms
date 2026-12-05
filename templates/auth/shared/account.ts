// The account page of this app (server only). Who is signed in comes from the site (GraphQL currentUser, asked with
// the user's own token on the server); registration, password reset, two-step sign-in, passkeys and sessions are the
// SITE's own pages, linked from here: this app never shows or posts those forms, and no password or one-time code
// passes through it. Social sign-in goes through the site too (its user2fa/oauth/<provider> page), so the site keeps
// one account per person and its two-step sign-in. An external OpenID Connect provider (EXPONENTIAL_OIDC_*) signs a
// person in to this app only: it does not sign them in to Exponential.
import { accountLinks, exponentialServer, fetchCurrentUser, type AccountLinks, type CurrentUser } from '@exponentialcms/auth';
import { discover } from '@exponentialcms/auth/oidc';
import { createAuthHandlers, type AuthHandlers } from '@exponentialcms/auth/server';
import { createClient } from '@exponentialcms/client';

/** The variables of the account page (all server-side; none has a public prefix). */
export interface AccountEnv {
  EXPONENTIAL_URL?: string | undefined;
  EXPONENTIAL_SITEACCESS?: string | undefined;
  APP_URL?: string | undefined;
  AUTH_SECRET?: string | undefined;
  /** The social providers the site has switched on (sevenx_authentication_2fa), comma-separated: google,github. */
  EXPONENTIAL_SOCIAL_PROVIDERS?: string | undefined;
  /** Optional: an external OpenID Connect provider (https issuer, its client id and secret). */
  EXPONENTIAL_OIDC_ISSUER?: string | undefined;
  EXPONENTIAL_OIDC_CLIENT_ID?: string | undefined;
  EXPONENTIAL_OIDC_CLIENT_SECRET?: string | undefined;
}

/** What the account page shows. Holds no token. */
export interface AccountView {
  /** Signed in to Exponential (through /auth/login). */
  signedIn: boolean;
  /** Who, from the site; null when signed out or when the site could not be asked. */
  user: CurrentUser | null;
  /** The site's account pages; null until EXPONENTIAL_URL is set. */
  links: AccountLinks | null;
  /** Social sign-in through the site: the provider keys and this app's sign-in address for each. */
  providers: { key: string; href: string }[];
  /** The external provider: configured, and the subject of a signed-in person (its id_token's sub). */
  oidc: { configured: boolean; subject: string | null };
  /** Set-Cookie values to add to the answer (a refreshed or cleared session). */
  setCookie: string[];
}

const PROVIDER = /^[A-Za-z0-9_-]{1,64}$/;

/** The social providers of EXPONENTIAL_SOCIAL_PROVIDERS (invalid keys are left out). */
export function socialProviders(env: AccountEnv): string[] {
  return (env.EXPONENTIAL_SOCIAL_PROVIDERS ?? '').split(',').map((p) => p.trim()).filter((p) => PROVIDER.test(p));
}

let oidcCache: { key: string; handlers: Promise<AuthHandlers> } | undefined;

/**
 * The sign-in with the external OpenID Connect provider at /auth/oidc/*, or undefined while EXPONENTIAL_OIDC_* is not
 * set. The provider's discovery document is read once (its issuer must be the one configured); every id_token is
 * checked (signature through the provider's JWKS, iss, aud, exp, nonce). Its session cookie is separate from the
 * Exponential one.
 */
export function oidcAuth(env: AccountEnv): Promise<AuthHandlers> | undefined {
  const { EXPONENTIAL_OIDC_ISSUER: issuer, EXPONENTIAL_OIDC_CLIENT_ID: clientId, EXPONENTIAL_OIDC_CLIENT_SECRET: clientSecret } = env;
  if (!issuer || !clientId || !env.APP_URL || !env.AUTH_SECRET || env.AUTH_SECRET.length < 32) return undefined;
  const key = JSON.stringify([issuer, clientId, env.APP_URL, env.AUTH_SECRET.length]);
  if (oidcCache?.key === key) return oidcCache.handlers;
  const appUrl = env.APP_URL.replace(/\/+$/, '');
  const handlers = discover(issuer).then((server) =>
    createAuthHandlers({
      server,
      client: { clientId, ...(clientSecret ? { clientSecret } : {}), redirectUri: `${appUrl}/auth/oidc/callback`, scope: 'openid profile email' },
      secrets: [env.AUTH_SECRET ?? ''],
      basePath: '/auth/oidc',
      cookieName: appUrl.startsWith('https:') ? '__Host-exp-oidc-session' : 'exp-oidc-session',
      transactionCookieName: appUrl.startsWith('https:') ? '__Host-exp-oidc-tx' : 'exp-oidc-tx',
      allowedOrigins: [new URL(appUrl).origin],
      defaultReturnTo: '/account',
      afterLogoutPath: '/account',
    }),
  );
  // a failed discovery is tried again on the next request
  handlers.catch(() => {
    if (oidcCache?.handlers === handlers) oidcCache = undefined;
  });
  oidcCache = { key, handlers };
  return handlers;
}

/** The account page's data for a request. `auth` is the Exponential sign-in (undefined while it is not configured). */
export async function loadAccount(request: Request, auth: AuthHandlers | undefined, env: AccountEnv): Promise<AccountView> {
  const site = env.EXPONENTIAL_URL;
  const siteaccess = env.EXPONENTIAL_SITEACCESS || undefined;
  const server = site ? exponentialServer(site, siteaccess ? { siteaccess } : {}) : undefined;
  const view: AccountView = {
    signedIn: false,
    user: null,
    links: server ? accountLinks(server) : null,
    providers: auth ? socialProviders(env).map((key) => ({ key, href: `/auth/login?provider=${encodeURIComponent(key)}&returnTo=/account` })) : [],
    oidc: { configured: false, subject: null },
    setCookie: [],
  };
  if (auth && site) {
    const session = await auth.clientAuth(request);
    view.signedIn = session.authenticated;
    if (session.authenticated) {
      try {
        const client = createClient({ url: site, ...(siteaccess ? { siteaccess } : {}), auth: session.auth });
        const user = await fetchCurrentUser(client);
        view.user = user.anonymous ? null : user;
        view.signedIn = !user.anonymous;
      } catch {
        // the site could not be asked: the page still shows the sign-out button
      }
    }
    view.setCookie.push(...session.cookies());
  }
  const oidc = oidcAuth(env);
  if (oidc) {
    view.oidc.configured = true;
    try {
      const session = await (await oidc).getSession(request);
      view.oidc.subject = session.tokens ? (session.subject ?? null) : null;
      view.setCookie.push(...session.setCookie);
    } catch {
      // the provider could not be reached: shown as signed out
    }
  }
  return view;
}

/** Answers /auth/oidc/* with the external provider's sign-in: undefined for other paths, 503 while not configured. */
export async function handleOidc(request: Request, env: AccountEnv): Promise<Response | undefined> {
  if (!/^\/auth\/oidc(?:\/|$)/.test(new URL(request.url).pathname)) return undefined;
  const oidc = oidcAuth(env);
  const unavailable = (message: string): Response =>
    new Response(`${message}\n`, { status: 503, headers: { 'Content-Type': 'text/plain; charset=UTF-8', 'Cache-Control': 'no-store' } });
  if (!oidc) return unavailable('the external sign-in needs EXPONENTIAL_OIDC_ISSUER, EXPONENTIAL_OIDC_CLIENT_ID, APP_URL and AUTH_SECRET (see .env.example)');
  let handlers: AuthHandlers;
  try {
    handlers = await oidc;
  } catch {
    return unavailable('the external provider could not be discovered');
  }
  return (await handlers.handle(request)) ?? new Response('Not found\n', { status: 404 });
}

/**
 * Refreshes the sessions of a request (Exponential's and the external provider's) and returns their Set-Cookie
 * values: for a gate in front of the account page where the page itself cannot set cookies. A refresh the page does
 * after it gets the same tokens from the BFF's refresh coordinator.
 */
export async function accountCookies(request: Request, auth: AuthHandlers | undefined, env: AccountEnv): Promise<string[]> {
  const cookies: string[] = [];
  if (auth) cookies.push(...(await auth.getSession(request)).setCookie);
  const oidc = oidcAuth(env);
  if (oidc) {
    try {
      cookies.push(...(await (await oidc).getSession(request)).setCookie);
    } catch {
      // the provider could not be reached
    }
  }
  return cookies;
}
