# Astro starter (`--framework astro`)

An Astro 7 site on Exponential with the Node adapter: pages rendered on demand with the purge tags of every page in
a `Cache-Tag` header, a static page built from a content collection that `@exponentialcms/astro`'s content loader
reads, a webhook route for your CDN's purge (and your build hook), draft previews, and the generated TypeScript
types of the site's content classes.

## Make it

```sh
EXPONENTIAL_API_KEY=expk_... npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework astro --url http://localhost:8080 --siteaccess site --key-env EXPONENTIAL_API_KEY --install --yes
cd my-site
npm run dev
```

Open http://localhost:4321. Astro 7 needs Node.js 22.23.4 or later.

## What you get

| Path | What it does |
|---|---|
| `src/pages/[...path].astro` | every page, rendered on demand; `Cache-Tag`; 404 for an unknown alias |
| `src/pages/archive.astro` | a static page: the content below `EXPONENTIAL_SECTION_ID` (default 2, the front page) |
| `src/content.config.ts` | the collection `section`, read by `exponentialLoader()` at build time (cursor pages of 50) |
| `src/components/ContentView.astro` | the content of a page (server only) |
| `src/pages/api/revalidate.ts` | Exponential's webhook: the tags of a change, for your CDN's purge and your build hook |
| `src/pages/api/preview.ts`, `preview/exit.ts` | enter and leave a preview |
| `src/exponential/client.ts` | the client, from `astro:env/server` secrets (declared in `astro.config.mjs`) |
| `src/exponential/content.ts` | the page query and its types |
| `src/exponential/types.ts` | the generated types (`npm run codegen`) |

## Caching and revalidation

Pages: `cacheTagHeader([loaded])` of `@exponentialcms/astro` writes the purge tags of the answer as `Cache-Tag`, with
`s-maxage=3600`. A CDN that purges by tag keeps each page until `/api/revalidate` purges its tags: put your CDN's
purge call into `invalidate()`. The route (`exponentialWebhookEndpoint`) checks the signature over the raw body and
the timestamp first; without `EXPONENTIAL_WEBHOOK_SECRET` it answers 503.

The content collection: `exponentialLoader()` walks the children of the section with cursors, stores each entry with
a digest of its fields (unchanged entries are not parsed again), and deletes nothing after a walk that did not reach
the end. `/archive` is built once with the site; call your host's build hook from `invalidate()` when the section
changes. `npm run build` reads the site for it (without `EXPONENTIAL_URL` the collection stays empty, with a warning).

## Draft previews

`/api/preview?token=<preview token>&to=/path` checks the token, sets the HttpOnly, SameSite=Lax cookie
`exp_preview` and redirects to a path of this site. With the cookie the page reads the draft and is sent
`Cache-Control: private, no-store` without `Cache-Tag`. `/api/preview/exit` removes it.

## Exponential Layouts and live edit (--layouts)

With `--layouts` the starter draws a page's layout (zones and blocks) below its content: `src/components/ExpLayout.astro` and `ExpBlock.astro` (the kinds of blocks in `src/exponential/blocks.ts`); the layout's tags join the page's `Cache-Tag`. A signed-in editor
opens `/exp-edit/<path>`: the `<exp-live-edit>` overlay saves edits as drafts without a reload, and only its
Publish button publishes. The sign-in goes through the site's web form (two-step sign-in stays there); the tokens stay
in an encrypted cookie on the server, and the edit page writes through the app's `/api/exp-edit` proxy. `src/middleware.ts` sends visitors of `/exp-edit` who are not signed in to `/auth/login`; the edit page's script updates the other copies of an edited field (Astro renders no component in the browser).
Set `APP_URL`, `EXPONENTIAL_OAUTH_CLIENT_ID`, `EXPONENTIAL_OAUTH_CLIENT_SECRET` and `AUTH_SECRET`; see
[options/layouts.md](../options/layouts.md) ([Deutsch](../de/options/layouts.md)). `APP_URL` must also be set when
`npm run build` runs: astro.config.mjs passes it to `appSecurity()` of @exponentialcms/astro, which makes it Astro's
only `security.allowedDomains` entry. Without it, Astro's Node adapter takes every request for
`http://localhost:<port>`, and its origin check refuses a same-origin POST that sends only an `Origin` header (a
browser form passes, because it also sends `Sec-Fetch-Site`).

## Sign-in and the account page (--auth)

With `--auth` everyone can sign in through the site's own web form (two-step sign-in and passkeys stay there, never
the API) and see `/account`: who is signed in (from `currentUser`, asked on the server with the person's own token),
sign-out, social sign-in through the site's `user2fa/oauth/<provider>` page, and links to the site's registration,
password reset, two-step sign-in and passkey pages. `src/pages/account.astro` loads the data from `src/exponential/account.ts` and sets the refreshed session cookies itself; `APP_URL` must be set at build time too (Astro's trusted host). An external OpenID Connect provider is optional
(`EXPONENTIAL_OIDC_*`, routes `/auth/oidc/*`). With `--layouts` too, both use the same sign-in. See
[options/auth.md](../options/auth.md) ([Deutsch](../de/options/auth.md)).

## Forms (--forms)

With `--forms` a page of a form class (`feedback_form` by default) shows its form from the site's API contract
(`formsDefinition`): only the fields the site lists, never one graphql.ini hides (the recipient address), and nothing
when the site says the form is not `apiSubmittable`. `src/components/ContentView.astro` awaits it and shows the status
of a submission (`Astro.url`). The browser posts to `src/pages/api/exp-form.ts` (Astro's origin check refuses a
cross-site post first), which checks the Origin (`APP_URL`), the size, the token and the form, and sends the
definition's fields only. `APP_URL` is read at build time too: astro.config.mjs gives it to Astro as its only allowed
domain (`appSecurity()`), or a same-origin post with only an Origin header would be refused. Set `APP_URL` and
`FORMS_SECRET` (declared in astro.config.mjs); see [options/forms.md](../options/forms.md)
([Deutsch](../de/options/forms.md)).

## Live events (--realtime)

With `--realtime`, `/live` shows the live events of the signed-in user. `src/pages/api/exp-live.ts` (`prerender = false`) answers the stream; `src/pages/live.astro` is a static page whose script opens it with `src/exponential/live-feed.ts`. The route adds the user's token from the
session cookie on the server and passes the site's stream through unbuffered (`X-Accel-Buffering: no`,
`Cache-Control: no-store`); the browser never holds a token. It uses the sign-in of the app (`APP_URL`,
`EXPONENTIAL_OAUTH_CLIENT_ID`, `EXPONENTIAL_OAUTH_CLIENT_SECRET`, `AUTH_SECRET`); see
[options/realtime.md](../options/realtime.md) ([Deutsch](../de/options/realtime.md)), also for proxies and PHP-FPM.

## Shop (--commerce)

With `--commerce`, `ContentView.astro` shows the list price of a product page (only pages of `EXPONENTIAL_PRODUCT_CLASSES`) and the "Add to basket" form. `src/pages/basket.astro` (`prerender = false`) is the basket, private, no-store; it sets the basket cookie (`__Host-exp_basket`, an id, never the token) itself. `src/pages/api/exp-basket.ts` and `src/pages/api/exp-checkout.ts` answer POST (405 to the rest); Astro's origin check (with `security.allowedDomains` from `APP_URL` at build time) refuses a cross-site form post first. Prices come from the site (its API contract), a signed-in customer's with the discount the site gives the session's user; the
routes refuse a price, a total or a customer group in a request (400). See
[options/commerce.md](../options/commerce.md) ([Deutsch](../de/options/commerce.md)).

## Production

```sh
EXPONENTIAL_URL=https://www.example.com npm run build
npm start            # node --env-file-if-exists=.env.local ./dist/server/entry.mjs (PORT, HOST)
```

## Security

- The variables are `astro:env` secrets (`context: 'server', access: 'secret'`): never inlined into a bundle, read
  at runtime.
- Pages and components render on the server; no script of this starter runs Exponential calls in the browser.
- Previews: token checked, HttpOnly cookie, same-site redirects only, drafts never cached or tagged.

## Troubleshooting

| Symptom | Cause |
|---|---|
| `The query has a complexity of ...` from the loader | lower `pageSize` in `src/content.config.ts` (the API limits the cost of a query) |
| `/archive` is empty | `EXPONENTIAL_URL` was not set for `npm run build`, or the section has no children |
| Astro refuses to start | Node.js older than 22.23.4 |
