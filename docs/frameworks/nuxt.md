# Nuxt starter (`--framework nuxt`)

A Nuxt 4 site on Exponential: pages rendered on the server from the app's own `/api/page`, which keeps published
pages in Nitro's cache storage with a tag index, a webhook route that drops exactly the pages a change concerns,
draft previews for editors, and the generated TypeScript types of the site's content classes.

## Make it

```sh
EXPONENTIAL_API_KEY=expk_... npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework nuxt --url http://localhost:8080 --siteaccess site --key-env EXPONENTIAL_API_KEY --install --yes
cd my-site
npm run dev
```

Open http://localhost:3000. Nuxt 4 needs Node.js 22.22.3 or later, or 24.15 or later. The site is set in `.env`
(the file Nuxt reads); every variable is explained in `.env.example`.

## What you get

| Path | What it does |
|---|---|
| `app/pages/[...path].vue` | every page: `useFetch('/api/page')` with the URL alias; 404 for an unknown alias; `Cache-Tag` and `Cache-Control` on the HTML |
| `app/components/ContentView.vue` | the content of a page (rich text already rendered to safe HTML on the server) |
| `server/api/page.get.ts` | the data of a page: from the cache, or from Exponential and then cached; drafts never cached |
| `server/api/revalidate.post.ts` | Exponential's webhook: drops the cached pages of the tags of a change |
| `server/api/preview.get.ts`, `preview/exit.get.ts` | enter and leave a preview |
| `server/exponential/client.ts` | the client, the cache storage and the tag index |
| `server/exponential/content.ts` | the page query (typed, values as variables) and its types |
| `shared/exponential/view.ts` | what `/api/page` sends to the pages |
| `shared/exponential/types.ts` | the generated types (`npm run codegen`) |

The browser never talks to Exponential: on a client-side navigation the page asks this app's `/api/page`.

## Caching and revalidation

`server/api/page.get.ts` keys each published page as `exp-page:<hash of the alias>` in `useStorage('cache')` and
notes the key under each purge tag of Exponential's answer with `createTagIndex()` of `@exponentialcms/nuxt` (one
storage item per tag and key, so two renders never overwrite each other's entries). `/api/revalidate` checks the
signature over the raw body (`toWebRequest(event)` keeps it as sent), maps the event to its tags and calls
`index.invalidate(tags)`, which removes exactly those pages. The HTML also carries `Cache-Tag` and `s-maxage=3600`
for a CDN: purge the same tags there in `invalidate()`.

Nitro's `cache` storage is in memory by default. Several instances: configure a shared driver (Redis, ...) in
`nitro.storage` of `nuxt.config.ts`, and the tag index and the pages are shared too.

## Draft previews

`/api/preview?token=<preview token>&to=/path` checks the token with the site, sets the HttpOnly, SameSite=Lax
cookie `exp_preview` and redirects to a path of this site. With the cookie, `/api/page` loads the draft (never from
or into the cache), and the page is sent `Cache-Control: private, no-store` without `Cache-Tag`. `useFetch` forwards
the cookie on the server (`useRequestHeaders(['cookie'])`). `/api/preview/exit` removes it.

The route also sets `exp_preview_sig`, an HMAC of the token with a key of this server (`EXPONENTIAL_PREVIEW_SECRET`,
or one derived from `EXPONENTIAL_WEBHOOK_SECRET`; with neither the preview route answers 503). `/api/page` bypasses
its cache only for a token with a valid signature: a made-up cookie gets the cached page and costs no request to the
site.

## Exponential Layouts and live edit (--layouts)

With `--layouts` the starter draws a page's layout (zones and blocks) below its content: `app/components/ExpLayout.vue` and `ExpBlock.vue` (the kinds of blocks in `app/exponential/blocks.ts`); `/api/page` returns the layout with the page. A signed-in editor
opens `/exp-edit/<path>`: the `<exp-live-edit>` overlay saves edits as drafts without a reload, and only its
Publish button publishes. The sign-in goes through the site's web form (two-step sign-in stays there); the tokens stay
in an encrypted cookie on the server, and the edit page writes through the app's `/api/exp-edit` proxy. `server/middleware/exp-edit.ts` sends visitors of `/exp-edit` who are not signed in to `/auth/login`; `/api/exp-edit-layout` answers signed-in editors only.
Set `APP_URL`, `EXPONENTIAL_OAUTH_CLIENT_ID`, `EXPONENTIAL_OAUTH_CLIENT_SECRET` and `AUTH_SECRET`; see
[options/layouts.md](../options/layouts.md) ([Deutsch](../de/options/layouts.md)).

## Sign-in and the account page (--auth)

With `--auth` everyone can sign in through the site's own web form (two-step sign-in and passkeys stay there, never
the API) and see `/account`: who is signed in (from `currentUser`, asked on the server with the person's own token),
sign-out, social sign-in through the site's `user2fa/oauth/<provider>` page, and links to the site's registration,
password reset, two-step sign-in and passkey pages. `app/pages/account.vue` reads `/api/account` (`server/api/account.get.ts`), which holds no token; `server/middleware/session.ts` refreshes the session cookies before the page renders. An external OpenID Connect provider is optional
(`EXPONENTIAL_OIDC_*`, routes `/auth/oidc/*`). With `--layouts` too, both use the same sign-in. See
[options/auth.md](../options/auth.md) ([Deutsch](../de/options/auth.md)).

## Forms (--forms)

With `--forms` a page of a form class (`feedback_form` by default) shows its form from the site's API contract
(`formsDefinition`): only the fields the site lists, never one graphql.ini hides (the recipient address), and nothing
when the site says the form is not `apiSubmittable`. `app/components/ExpForm.vue` asks
`server/api/exp-form-definition.get.ts` for it and shows the status of a submission from the address; the browser
posts to `server/api/exp-form.ts`, which checks the Origin (`APP_URL`), the size, the token and the form, and
sends the definition's fields only. Set `APP_URL` and `FORMS_SECRET`; see [options/forms.md](../options/forms.md)
([Deutsch](../de/options/forms.md)).

## Live events (--realtime)

With `--realtime`, `/live` shows the live events of the signed-in user. `server/api/exp-live.ts` answers the stream (no method suffix: the proxy answers 405 to anything but GET itself); `app/pages/live.vue` renders `app/components/ExpLiveFeed.vue`, which opens it with `app/exponential/live-feed.ts` after mounting, never on the server. The route adds the user's token from the
session cookie on the server and passes the site's stream through unbuffered (`X-Accel-Buffering: no`,
`Cache-Control: no-store`); the browser never holds a token. It uses the sign-in of the app (`APP_URL`,
`EXPONENTIAL_OAUTH_CLIENT_ID`, `EXPONENTIAL_OAUTH_CLIENT_SECRET`, `AUTH_SECRET`); see
[options/realtime.md](../options/realtime.md) ([Deutsch](../de/options/realtime.md)), also for proxies and PHP-FPM.

## Shop (--commerce)

With `--commerce`, `app/components/ExpPrice.vue` in the content view asks `server/api/exp-price.get.ts` for the list price of a product page (only pages of `EXPONENTIAL_PRODUCT_CLASSES`; Nitro keeps the answer for five minutes per product) and renders the "Add to basket" form. `app/pages/basket.vue` reads `server/api/exp-basket-view.get.ts` (private, no-store); the session middleware sets the basket cookie (`__Host-exp_basket`, an id, never the token) for `/basket` and passes it on to the page's own request. `server/api/exp-basket.ts` and `server/api/exp-checkout.ts` have no method suffix: they answer 405 to anything but POST themselves. Prices come from the site (its API contract), a signed-in customer's with the discount the site gives the session's user; the
routes refuse a price, a total or a customer group in a request (400). See
[options/commerce.md](../options/commerce.md) ([Deutsch](../de/options/commerce.md)).

## Production

```sh
EXPONENTIAL_URL=https://www.example.com npm run build
npm start            # node --env-file-if-exists=.env .output/server/index.mjs (PORT, HOST)
```

## Security

- `server/` is never bundled for the browser; the pages import only `shared/` (types and the view shape).
- `EXPONENTIAL_READ_KEY`: a read key of a user who may only read. The webhook secret stays on the server.
- Previews: token checked with the site, HttpOnly cookie, same-site redirects only, drafts never cached.

## Troubleshooting

| Symptom | Cause |
|---|---|
| `Cannot find name 'process'` in your own server code | `@types/node` is a dev dependency of the starter: run `npm install` |
| Pages stay old after a change | the webhook end point or its secret; or several instances with the memory storage |
| The engine warning on install | Node.js older than 22.22.3: update |
| A page answers 502 | the site could not be read (down, 5xx, network); the server log has the error |
