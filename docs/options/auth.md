# --auth

*Deutsch: [de/options/auth.md](../de/options/auth.md)*

For the full-stack starters (`next`, `nuxt`, `sveltekit`, `astro`). Adds sign-in for everyone through the site's own
web form, an account page at `/account`, social sign-in through the site, links to the site's own account pages, and
an optional external OpenID Connect provider. Adds `@exponentialcms/auth`. Works alone or with `--layouts`; the
sign-in is added once and serves both.

```sh
npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework next --auth --url http://localhost:8080 --yes
```

## The account page

`/account` shows who is signed in, asked from the site (GraphQL `currentUser`) with the person's own token on the
server, a sign-in link and a sign-out button. It is `private, no-store`, and no token reaches the page.

## What stays on the site

Everything a password or a second factor touches stays on the **site's own pages**. The sign-in goes through the
site's web form (authorization code with PKCE): **two-step sign-in** and passkeys happen there and never through the
API, and no password or one-time code passes through the app. The account page links to the site's pages
(`accountLinks()` of `@exponentialcms/auth`):

| Signed out | Signed in |
|---|---|
| registration (`user/register`), password reset (`user/forgotpassword`) | password change (`user/password`), two-step sign-in (`user2fa/setup`), passkeys (`user/passkeys`), signed-in devices (`user/sessions`) |

After registering on the site, a person signs in again in the app.

## Social sign-in through the site

`EXPONENTIAL_SOCIAL_PROVIDERS` lists the providers the site has switched on (`google,github`; keys that are not
letters, digits, `_` and `-` are left out). Each button goes to `/auth/login?provider=<key>&returnTo=/account`, which
sends the browser to the site's `user2fa/oauth/<key>` page. The site signs the person in with its one account per
person (and its two-step sign-in), then continues the app's authorization, and the person comes back signed in.

## An external OpenID Connect provider (optional)

`EXPONENTIAL_OIDC_ISSUER`, `EXPONENTIAL_OIDC_CLIENT_ID` and `EXPONENTIAL_OIDC_CLIENT_SECRET`, with
`APP_URL/auth/oidc/callback` registered at the provider (Keycloak, Microsoft Entra, Google ...). The routes are
`/auth/oidc/login`, `/auth/oidc/callback`, `POST /auth/oidc/logout`. The provider's discovery document is read once
(its `issuer` must be the one configured), and every `id_token` is checked: signature with a key of the provider's
JWKS, issuer, audience, expiry and the nonce of the sign-in. Its session is a separate encrypted cookie. It signs a
person in to **the app only**: it does not sign them in to Exponential. Until the variables are set, `/auth/oidc/*`
answers 503.

## Settings

1. Register the app in Exponential (Setup, oAuth admin) as a confidential client with `APP_URL/auth/callback` as its
   end point.
2. Set the variables in `.env.local` (Nuxt: `.env`):

| Variable | What it is |
|---|---|
| `APP_URL` | the app's address as the browser sees it (https; http only on localhost); Astro reads it at build time too |
| `EXPONENTIAL_OAUTH_CLIENT_ID`, `EXPONENTIAL_OAUTH_CLIENT_SECRET` | the registered application |
| `AUTH_SECRET` | the key of the session cookies: at least 32 random characters (`openssl rand -base64 48`) |
| `EXPONENTIAL_SOCIAL_PROVIDERS` | optional: the site's social providers, comma-separated |
| `EXPONENTIAL_OIDC_ISSUER`, `EXPONENTIAL_OIDC_CLIENT_ID`, `EXPONENTIAL_OIDC_CLIENT_SECRET` | optional: the external provider |

Until the first four are set, `/auth/*` answers 503 and the account page shows the site's links only.

## Security

- **No token in the browser.** The tokens stay in encrypted HttpOnly cookies on the server (`__Host-` names on
  https). The account page asks the site on the server.
- **Sign-out is a same-origin POST.** `/auth/logout` and `/auth/oidc/logout` refuse a POST from another origin (with or
  without `Sec-Fetch-Site`); a same-origin POST with only an `Origin` header passes.
- **No password field in the app.** Registration, password reset and two-step sign-in are the site's pages.
- `/auth` and `/account` are reserved paths of the app: content at those URL aliases is not reachable.

## What waits for the kernel

Exponential as an OpenID Connect provider (discovery, JWKS, `id_token`, UserInfo), a list of the site's social
providers (`idp_hint`), registration that ends signed in (`prompt=create`), and token revocation on sign-out (see
`docs/design.md` section 4 of `@exponentialcms/auth`). Until then the account page asks `currentUser`, the providers
come from the environment, and sign-out ends the app's session (the site's own session ends on its sign-out page).

The end-to-end test runs against `@exponentialcms/mock`: the account page signed out (the site's links, the social
buttons, no password field), social sign-in through the site's `user2fa/oauth/<key>` page (the mock's) with PKCE and
back to `/account` signed in, the sign-in through the mock's login form back to `/account`, the user from
`currentUser`, and the sign-out (cross-site refused, Origin-only passes). The external sign-in runs to the end against
the mock's OpenID Connect provider (issuer `<mock>/oidc`): discovery, scope `openid` with PKCE S256, a nonce and a
state, the RS256 id_token checked through the provider's JWKS, the subject on `/account`, no token in the page, a
replayed callback refused, and the provider's sign-out (cross-site refused). An id_token with a bad signature (a key
the JWKS does not publish), another nonce, another audience, another issuer, or one that has expired is each refused:
the callback answers 400, sets no session, and `/account` stays signed out. The live job checks the signed-out account
page and the 503 of `/auth/oidc/*` without `EXPONENTIAL_OIDC_*`; the signed-in way there waits for an application
registered for the test app on the demo site.
