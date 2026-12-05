# SvelteKit starter (`--framework sveltekit`)

A SvelteKit 3 (Svelte 5) site on Exponential with adapter-node: pages loaded on the server, the purge tags of every
page in a `Cache-Tag` header for a CDN, a webhook route that hands the tags of a change to your CDN's purge, draft
previews for editors, and the generated TypeScript types of the site's content classes.

## Make it

```sh
EXPONENTIAL_API_KEY=expk_... npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework sveltekit --url http://localhost:8080 --siteaccess site --key-env EXPONENTIAL_API_KEY --install --yes
cd my-site
npm run dev
```

Open http://localhost:5173. SvelteKit 3 needs Node.js 22.17 or later and TypeScript 6 (the starter pins it).

## What you get

| Path | What it does |
|---|---|
| `src/routes/[...path]/+page.server.ts` | every page, loaded on the server; 404 for an unknown alias |
| `src/routes/[...path]/+page.svelte`, `src/lib/ContentView.svelte` | the content of a page |
| `src/hooks.server.ts` | `exponentialHandle()`: `Cache-Tag` on every page; previews `private, no-store`, no tags |
| `src/routes/api/revalidate/+server.ts` | Exponential's webhook: the tags of a change, for your CDN's purge |
| `src/routes/api/preview/+server.ts`, `exit/+server.ts` | enter and leave a preview |
| `src/env.ts` | the environment variables (`defineEnvVars`); none is public |
| `src/lib/exponential/client.ts` | the client, from `$app/env/private` (refused in browser code by SvelteKit) |
| `src/lib/exponential/content.ts`, `view.ts` | the page query and its types; the view sent to the page |
| `src/lib/exponential/types.ts` | the generated types (`npm run codegen`) |

## Caching and revalidation

The load function runs the page query through `exponentialQuery()` of `@exponentialcms/sveltekit`: it uses
SvelteKit's `fetch` without the visitor's cookies and collects the purge tags of the answer for the request.
`exponentialHandle()` writes them once as `Cache-Tag` (with `s-maxage=3600` from the load). A CDN that purges by tag
(Cloudflare, Fastly with `header: 'Surrogate-Key'`, Bunny ...) keeps each page until `/api/revalidate` purges its
tags: put your CDN's purge call into `invalidate()` there. The route checks the signature over the raw body and the
timestamp first; without `EXPONENTIAL_WEBHOOK_SECRET` it answers 503.

## Draft previews

`/api/preview?token=<preview token>&to=/path` (`exponentialPreviewHandler`) checks the token, sets the HttpOnly,
SameSite=Lax cookie `exp_preview` and redirects to a path of this site. With the cookie the load reads the draft,
and the handle hook sends `Cache-Control: private, no-store` without `Cache-Tag`. `/api/preview/exit` removes it.

## Exponential Layouts and live edit (--layouts)

With `--layouts` the starter draws a page's layout (zones and blocks) below its content: `src/lib/Layout.svelte` and `Block.svelte` (the kinds of blocks in `src/lib/blocks.ts`); the layout's tags join the page's `Cache-Tag` through the tag set of `exponentialHandle()`. A signed-in editor
opens `/exp-edit/<path>`: the `<exp-live-edit>` overlay saves edits as drafts without a reload, and only its
Publish button publishes. The sign-in goes through the site's web form (two-step sign-in stays there); the tokens stay
in an encrypted cookie on the server, and the edit page writes through the app's `/api/exp-edit` proxy. `src/hooks.server.ts` answers `/auth/*` and sends visitors of `/exp-edit` who are not signed in to `/auth/login`.
Set `APP_URL`, `EXPONENTIAL_OAUTH_CLIENT_ID`, `EXPONENTIAL_OAUTH_CLIENT_SECRET` and `AUTH_SECRET`; see
[options/layouts.md](../options/layouts.md) ([Deutsch](../de/options/layouts.md)).

## Sign-in and the account page (--auth)

With `--auth` everyone can sign in through the site's own web form (two-step sign-in and passkeys stay there, never
the API) and see `/account`: who is signed in (from `currentUser`, asked on the server with the person's own token),
sign-out, social sign-in through the site's `user2fa/oauth/<provider>` page, and links to the site's registration,
password reset, two-step sign-in and passkey pages. `src/routes/account/+page.server.ts` loads the data from `src/lib/server/account.ts`; `src/hooks.server.ts` answers `/auth/*` and `/auth/oidc/*` and refreshes the session cookies of `/account`. An external OpenID Connect provider is optional
(`EXPONENTIAL_OIDC_*`, routes `/auth/oidc/*`). With `--layouts` too, both use the same sign-in. See
[options/auth.md](../options/auth.md) ([Deutsch](../de/options/auth.md)).

## Forms (--forms)

With `--forms` a page of a form class (`feedback_form` by default) shows its form from the site's API contract
(`formsDefinition`): only the fields the site lists, never one graphql.ini hides (the recipient address), and nothing
when the site says the form is not `apiSubmittable`. `src/routes/[...path]/+page.server.ts` loads it,
`src/lib/ExpForm.svelte` renders it and the status of a submission (`page.url`). The browser posts to
`src/routes/api/exp-form/+server.ts` (SvelteKit's own CSRF check refuses a cross-site post first), which checks the
Origin (`APP_URL`), the size, the token and the form, and sends the definition's fields only. Set `APP_URL` and
`FORMS_SECRET` (declared in `src/env.ts`); see [options/forms.md](../options/forms.md)
([Deutsch](../de/options/forms.md)).

## Live events (--realtime)

With `--realtime`, `/live` shows the live events of the signed-in user. `src/routes/api/exp-live/+server.ts` answers the stream (GET only; SvelteKit answers 405 to the rest); `src/routes/live/+page.svelte` renders `src/lib/LiveFeed.svelte`, which opens it with `src/lib/exponential/live-feed.ts` after mounting. The route adds the user's token from the
session cookie on the server and passes the site's stream through unbuffered (`X-Accel-Buffering: no`,
`Cache-Control: no-store`); the browser never holds a token. It uses the sign-in of the app (`APP_URL`,
`EXPONENTIAL_OAUTH_CLIENT_ID`, `EXPONENTIAL_OAUTH_CLIENT_SECRET`, `AUTH_SECRET`); see
[options/realtime.md](../options/realtime.md) ([Deutsch](../de/options/realtime.md)), also for proxies and PHP-FPM.

## Shop (--commerce)

With `--commerce`, `+page.server.ts` of the content pages prepares the list price of a product page (only pages of `EXPONENTIAL_PRODUCT_CLASSES`) and `src/lib/ExpPrice.svelte` renders it with the "Add to basket" form. `src/routes/basket/+page.server.ts` sets the basket cookie (`__Host-exp_basket`, an id, never the token) with `cookies.set` when the browser has none; the hook refreshes the session for `/basket` and makes it private, no-store. `src/routes/api/exp-basket/+server.ts` and `src/routes/api/exp-checkout/+server.ts` answer POST (405 to the rest); SvelteKit's own CSRF check (`ORIGIN`) refuses a cross-site form post first. Prices come from the site (its API contract), a signed-in customer's with the discount the site gives the session's user; the
routes refuse a price, a total or a customer group in a request (400). See
[options/commerce.md](../options/commerce.md) ([Deutsch](../de/options/commerce.md)).

## Production

```sh
EXPONENTIAL_URL=https://www.example.com npm run build
ORIGIN=https://www.example.com npm start      # node --env-file-if-exists=.env.local build (PORT, HOST, ORIGIN)
```

## Security

- The variables come from `$app/env/private`: SvelteKit refuses a build in which browser code imports it.
- The page component gets a view prepared on the server (rich text as escaped HTML, checked image URLs); the client
  and its key never reach the browser.
- Previews: token checked, HttpOnly cookie, same-site redirects only, drafts never cached or tagged.

## Troubleshooting

| Symptom | Cause |
|---|---|
| `Cannot find module '$lib/...'` in code you add | SvelteKit 3 replaced `$lib` with `#lib` (package.json imports); the starter uses relative imports |
| No `Cache-Tag` on a page | the request had the preview cookie, or the page's load did not use `exponentialQuery()` |
| Forms answer 403 in production | set `ORIGIN` to the address the app is reached at |
