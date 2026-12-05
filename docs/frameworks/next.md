# Next.js starter (`--framework next`)

A Next.js 16 App Router site on Exponential: pages rendered on the server and kept in the Next.js cache by
Exponential's cache tags, a webhook route that revalidates exactly the pages a content change concerns, draft
previews for editors, and the generated TypeScript types of the site's content classes.

## Make it

```sh
# Exponential 6 on http://localhost:8080 (or use your own site)
npx github:se7enxweb/create-exponentialcms server --admin-key

# the starter, with the types generated from the site (the key only in the environment)
EXPONENTIAL_API_KEY=expk_... npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework next --url http://localhost:8080 --siteaccess site --key-env EXPONENTIAL_API_KEY --install --yes

cd my-site
npm run dev
```

Open http://localhost:3000. Without a key the types file is a placeholder (the classes of a standard install) and
everything still runs; generate it later with `EXPONENTIAL_API_KEY=expk_... npm run codegen`. Against a site of
your own use its address: `--url https://www.example.com`.

## What you get

| Path | What it does |
|---|---|
| `src/app/[[...path]]/page.tsx` | every published page: `/` is the content at the URL alias `''`, `/news/hello-world` the one at `news/hello-world` |
| `src/app/not-found.tsx` | the 404 page of an unknown alias |
| `src/app/exp-draft/[[...path]]/page.tsx` | the draft of a page, only in Next.js draft mode (404 otherwise) |
| `src/proxy.ts` | sends requests with the preview cookie and the draft-mode cookie to `/exp-draft` (same address in the browser) |
| `src/app/api/revalidate/route.ts` | Exponential's webhook: `revalidateTag()` for the tags of a change |
| `src/app/api/preview/route.ts`, `exit/route.ts` | enter and leave a preview |
| `src/exponential/client.ts` | the client, `server-only`, from `EXPONENTIAL_URL`, `EXPONENTIAL_SITEACCESS`, `EXPONENTIAL_READ_KEY` |
| `src/exponential/content.ts` | the page query (typed, values as variables) and its types, built from `types.ts` |
| `src/exponential/view.tsx` | the content of a page, a server component: name, image and rich text with `ExpImage` and `RichText` of `@exponentialcms/react/server` (the entry that is safe in React Server Components), children |
| `src/exponential/types.ts` | the generated types (`npm run codegen`) |

## Caching and revalidation

`next.config.ts` turns on Cache Components. The page function is `'use cache'`: it loads the page, labels the cache
entry with `cacheTag(...tagsOf(loaded))` (the purge tags Exponential sent with the answer: `c51`, `l61`, `pl60` ...)
and returns the page. `ensureStatic = 'navigation'` makes the first request of a page wait for the complete render,
so an unknown alias answers a real 404 (not a streamed shell with status 200); later requests come from the cache.
The front page is rendered at build time, so `npm run build` needs the site.

Exponential calls `/api/revalidate` on every content change. `createRevalidateHandler()` of `@exponentialcms/next`
checks the signature over the raw body and the timestamp, drops repeated deliveries, maps the event to its tags
(`tagsForEvent()`) and calls `revalidateTag(tag, { expire: 0 })` for each: the next request renders the page again.
Register the route in Exponential (Setup, Webhooks, or `php bin/php/console exp:graphql:webhooks --add`) and put
the signing secret into `EXPONENTIAL_WEBHOOK_SECRET`. Without it the route answers 503; a request it cannot verify
gets 401.

Several instances: the Next.js cache is per instance unless you configure a shared cache handler
(`cacheHandlers` in `next.config.ts`); then `revalidateTag` reaches all of them.

## Draft previews

1. An editor opens `/api/preview?token=<preview token>&to=/news/hello-world` (the token from the mutation
   `createPreviewToken`; Exponential's preview links carry it).
2. The route checks the token with the site, switches Next.js draft mode on, sets the `exp_preview` cookie (HttpOnly,
   SameSite=Lax, ten minutes) and redirects to `to`, a path of this site only.
3. `src/proxy.ts` sees both cookies (`exp_preview` and Next.js's own `__prerender_bypass`) and renders the request
   from `/exp-draft`: the draft that the token names when it is the content at that alias, else the published page.
   `/exp-draft` answers 404 unless draft mode is on (Next.js signs its cookie), so a made-up `exp_preview` cookie
   alone gets the cached page and costs no request to the site. Next.js sends `Cache-Control: private, no-cache,
   no-store` for it and it never enters the cache.
4. `/api/preview/exit?to=/news/hello-world` turns draft mode off and removes the cookie.

Next.js marks its draft-mode cookie `Secure`: preview over https, or on localhost.

## Exponential Layouts and live edit (--layouts)

With `--layouts` the starter draws a page's layout (zones and blocks) below its content: `src/exponential/blocks.tsx` (the block components and `LayoutView`, a server component on the published pages). A signed-in editor
opens `/exp-edit/<path>`: the `<exp-live-edit>` overlay saves edits as drafts without a reload, and only its
Publish button publishes. The sign-in goes through the site's web form (two-step sign-in stays there); the tokens stay
in an encrypted cookie on the server, and the edit page writes through the app's `/api/exp-edit` proxy. `src/proxy.ts` sends visitors of `/exp-edit` who are not signed in to `/auth/login`; the page is dynamic, so Next.js sends it `private, no-store`.
Set `APP_URL`, `EXPONENTIAL_OAUTH_CLIENT_ID`, `EXPONENTIAL_OAUTH_CLIENT_SECRET` and `AUTH_SECRET`; see
[options/layouts.md](../options/layouts.md) ([Deutsch](../de/options/layouts.md)).

## Sign-in and the account page (--auth)

With `--auth` everyone can sign in through the site's own web form (two-step sign-in and passkeys stay there, never
the API) and see `/account`: who is signed in (from `currentUser`, asked on the server with the person's own token),
sign-out, social sign-in through the site's `user2fa/oauth/<provider>` page, and links to the site's registration,
password reset, two-step sign-in and passkey pages. `src/app/account/page.tsx` renders the page on the server; `src/proxy.ts` refreshes the session cookies before it renders (a server component cannot set cookies), and the account data comes from `src/exponential/account.ts`. An external OpenID Connect provider is optional
(`EXPONENTIAL_OIDC_*`, routes `/auth/oidc/*`). With `--layouts` too, both use the same sign-in. See
[options/auth.md](../options/auth.md) ([Deutsch](../de/options/auth.md)).

## Forms (--forms)

With `--forms` a page of a form class (`feedback_form` by default) shows its form from the site's API contract
(`formsDefinition`): only the fields the site lists, never one graphql.ini hides (the recipient address), and nothing
when the site says the form is not `apiSubmittable`. `ExpForm` in `src/exponential/view.tsx` is an async server
component and is cached with the page (its CSRF token is bound to the form, not to a visitor); `form-status.tsx`, a
client component, reads the status of a submission from the address. The browser posts to
`src/app/api/exp-form/route.ts`, which checks the Origin (`APP_URL`), the size, the token and the form, and sends the
definition's fields only. The per-visitor limit counts the first `X-Forwarded-For` address: run the app behind a proxy
that sets it. Set `APP_URL` and `FORMS_SECRET`; see [options/forms.md](../options/forms.md)
([Deutsch](../de/options/forms.md)).

## Live events (--realtime)

With `--realtime`, `/live` shows the live events of the signed-in user. `src/app/api/exp-live/route.ts` (a route handler that reads its request, so never cached) answers the stream; `src/app/live/page.tsx` is static and renders the client component `src/exponential/live-view.tsx`, which opens it with `live-feed.ts`. `src/proxy.ts` leaves `/live` out of the preview. The route adds the user's token from the
session cookie on the server and passes the site's stream through unbuffered (`X-Accel-Buffering: no`,
`Cache-Control: no-store`); the browser never holds a token. It uses the sign-in of the app (`APP_URL`,
`EXPONENTIAL_OAUTH_CLIENT_ID`, `EXPONENTIAL_OAUTH_CLIENT_SECRET`, `AUTH_SECRET`); see
[options/realtime.md](../options/realtime.md) ([Deutsch](../de/options/realtime.md)), also for proxies and PHP-FPM.

## Shop (--commerce)

With `--commerce`, a page of a product class (`EXPONENTIAL_PRODUCT_CLASSES`, default `product`) shows its list price and an "Add to basket" form (`ExpPrice` of `src/exponential/price-view.tsx`, cached with the page: the price is anonymous and the form's CSRF token is bound to the product). `src/app/basket/page.tsx` is the basket: rendered for every request, private; `src/proxy.ts` sets the basket cookie (`__Host-exp_basket`, an id, never the token) and refreshes the session before it renders, since a server component cannot set cookies. The forms post to `src/app/api/exp-basket/route.ts` and `src/app/api/exp-checkout/route.ts` (POST only; Next.js answers 405 to the rest), which answer 303 to `/basket` or to the payment provider's hosted page. The address of a visitor for the limit of new baskets is the first `X-Forwarded-For` entry (a route handler has no socket address). Prices come from the site (its API contract), a signed-in customer's with the discount the site gives the session's user; the
routes refuse a price, a total or a customer group in a request (400). See
[options/commerce.md](../options/commerce.md) ([Deutsch](../de/options/commerce.md)).

## Production

```sh
EXPONENTIAL_URL=https://www.example.com npm run build
npm start            # next start: PORT, -H; reads .env.local too
```

Deploy wherever Next.js runs with the Node.js runtime (Cache Components need it); Node.js 22 or later. `/api/*` and
`/exp-draft` are **reserved paths** of this app: content at those URL aliases in Exponential is not reachable.

## Security

- Every Exponential variable is read on the server; none starts with `NEXT_PUBLIC_`, and `src/exponential/client.ts`
  imports `server-only`, so a client component that imports it fails the build.
- `EXPONENTIAL_READ_KEY`: a read key of a user who may only read (the cached pages are shown to everybody).
- The webhook secret is the only proof that a call comes from your site; the route never purges without it.
- Previews need a valid token; redirects go only to paths of this site (`//host`, `/\host`, `https://...` lead to
  `/`); drafts are never cached.

## Troubleshooting

| Symptom | Cause |
|---|---|
| `npm run build` fails with `EXPONENTIAL_URL is not set` | the front page is prerendered: set the variable for the build |
| A change does not show | the webhook end point is not registered, or its secret differs (`/api/revalidate` answers 401) |
| Type errors after `npm run codegen` | your site has other classes than `article`, `folder`, `image`: change the fragments in `content.ts` |
| A preview shows the published page | the token names another content than the page, or it expired (ten minutes by default) |
| Every page answers 404 during a preview after a new deployment | each build signs draft mode anew: open `/api/preview/exit`, then the preview link again |
