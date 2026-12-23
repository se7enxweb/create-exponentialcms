# Changelog

## Unreleased

- Fixed: The end-to-end test and the README of a new app use `getVersion()`, which every site's OpenAPI document
  has, instead of `healthReady()`, which a site's own document carries only when it switched on the feature set
  health; the live integration failed against a site that serves its own document without it.
- Fixed: The SvelteKit layouts starter's `Block.svelte` no longer uses `{@const}`, which Svelte deprecates in runes
  mode; `svelte-check --fail-on-warnings` failed the typecheck of every new app.

## 1.0.1 (2026-12-10)

The first release on npm. The GitHub tag v1.0.0 marks an earlier state of this work and was never published
to npm; everything since the start of the package is listed here.

- Updated: Every command in the README, the guides, `--help` and the README of a new app is `npm create
  exponentialcms@latest -- ...`; the notes on running the GitHub copy with `--sdk-source github` before the npm
  release are gone. A new app depends on the @exponentialcms packages with `^1.0.2`, the first version on npm.
- Fixed: `E2E_SDK_SOURCE=npm` installs the harness's `@exponentialcms/mock` and `@exponentialcms/client` from the
  registry too, so the npm run takes nothing from GitHub (`EXPONENTIAL_MOCK_SPEC` still overrides the mock).
- Updated: `VERSION` (and `--version`) is read from package.json, so the release changes the version in one place
  only; a version written into package.json by hand no longer fails the tests.
- Added: `E2E_SDK_SOURCE=npm` makes the end-to-end test install the @exponentialcms packages from the registry npm
  is set to, so the release packs can be checked from a local registry before they are published.
- Updated: The README follows the standard of every @exponentialcms package: install with `npm create
  exponentialcms@latest`, a quick start, options and configuration, the exit codes, the API reference, related
  packages and the Exponential documentation. The note on how to run it before the npm release goes away with the
  release.
- Added: docs/api-reference.md, the library exports generated from their TSDoc comments (`npm run docs:api`); CI
  fails when it and the source disagree (`npm run docs:check`).
- Updated: The docs, comments and messages of `--commerce`, `--forms` and `--realtime` name the Exponential release
  that has the feature set (6.0.15 or later, `[ApiOperationSettings] EnabledSetList[]=<set>` in rest.ini) instead
  of kernel pull requests.
- Updated: The license expression is `MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later`, in that order everywhere.
  LICENSING.md explains the choice, the texts are in the root (LICENSE-*) and in LICENSES/ with REUSE.toml, so
  GitHub and npm both detect the licenses.
- Added: CONTRIBUTING.md, and the release workflow: a tag `v<version>` on main publishes the package to npm with
  provenance after the release gates (metadata, license, docs, npm pack contents, publint, Are the types wrong?).
- Updated: `--sdk-source github` pins `@exponentialcms/api` at 28ab35b (a dependency of the app with `--commerce` and
  `--forms`): its reference document (since 96dacee) names the problems of the commerce operations (each lists its 401, 404, 409,
  422, 500 and 503 answers, and `Problem.code` has `basket_empty`, `basket_gone`, `basket_token_invalid`,
  `basket_token_required`, `checkout_running`, `no_checkout`, `sign_in_required`). `@exponentialcms/commerce` is
  pinned at 7ad5555, whose tests hold the mock to that document exactly.
- Updated: `--commerce` speaks the kernel's API contract, the feature set `commerce` of se7enxweb/exponential#420
  (products, prices, the customer's orders) and #422 (baskets with signed tokens, checkout to the gateway's https
  page), through `@exponentialcms/commerce` (pinned at 072acb1, its contract client) and `@exponentialcms/api` (a
  dependency of the app now). A product's main node is read over GraphQL (the contract addresses products by node);
  the site's refusals arrive as `CommerceError` codes (`isBasketGone` replaces a gone token once, `running` for a
  basket whose checkout waits for its payment). Checkout makes the temporary order, cancels it when its total is not
  the one the customer saw (`price_changed`), else confirms it and answers 303 to the hosted payment page. A signed-in
  customer's own prices are the site's discount rules; company price lists (B2B) have no kernel PR, so the basket page
  names no company on the contract. e2e `commerce-check.mjs` runs against the mock's option `commerce` (mock pinned
  at b2669f5): the token travels in `X-Exponential-Basket` and never reaches a page, two customers get the prices of
  their discount rules. Docs EN and DE; the live entry stays PENDING #420 and #422 on the kernel's main branch.
- Added: `--commerce` for the full-stack starters: a product page (`EXPONENTIAL_PRODUCT_CLASSES`) shows its list price
  and an "Add to basket" form, `/basket` the basket (private) and the checkout. The anonymous basket's token stays in a
  store on the server; the browser holds only an id in `__Host-exp_basket` (HttpOnly, Secure, SameSite=Lax). The
  routes `/api/exp-basket` and `/api/exp-checkout` take POST only, from `APP_URL` only, a form body of at most 16 KiB,
  only the fields of the forms (never a price, a total or a customer group) and a CSRF token (bound to the product on
  a cached product page, else to the browser's basket cookie), and answer 303. Checkout answers 303 to the payment
  provider's hosted page (an https address of `EXPONENTIAL_PAYMENT_HOSTS`); the app never takes card data. A signed-in
  business customer gets the price list of the company the site knows for the session's user. The sign-in is shared
  with `--layouts`, `--auth` and `--realtime` (added once). `@exponentialcms/commerce` pinned at a7eac59. e2e
  `commerce-check.mjs` against the mock's option `shop`; CI `*-commerce` for every starter; the live entry checks the
  refusals and is PENDING the kernel shop (se7enxweb/exponential#420, #422; B2B without a kernel PR).
- Updated: `@exponentialcms/forms` pinned at 113c19b (its doc comments import `createFormsApi` from
  `@exponentialcms/api/forms`).
- Updated: `--realtime` points at the kernel PR that brings recipient-only events, se7enxweb/exponential#441
  (`headless-notifications-stream`; a kind declared with `'recipient' => true`, the first `notification.created`).
  `EXPONENTIAL_LIVE_NOTIFICATIONS=true` adds that kind (fields `id`, `type`, `source`, `reference`) to the fixed
  subscription of `/api/exp-live`; empty by default, since a site without it refuses the subscription. The e2e emits
  the member's and the editor's notifications with the mock's `mock.notify` (mock pinned at the kind as #441 declares
  it) and checks the fields and that no recipient field reaches a stream; the live entry is PENDING #441.
- Added: `--realtime` for the full-stack starters: `/live` shows the live events of the signed-in user. The browser
  opens the app's `/api/exp-live` without a token; the route checks the request (GET only, same site, a session) and
  opens the site's `/api/graphql/subscribe` with the user's own token from the session cookie and a subscription fixed
  on the server, and passes the stream through unbuffered (`text/event-stream`, `Cache-Control: no-store`,
  `X-Accel-Buffering: no`). The sign-in is shared with `--layouts` and `--auth` (added once). `@exponentialcms/realtime`
  (pinned at cca7cc6) reconnects and resumes with `Last-Event-ID`. The README and the option pages (EN, DE) say how to
  keep the stream unbuffered behind proxies and PHP-FPM. e2e `realtime-check.mjs` against the mock (pinned at 4929959,
  recipient-only events): two users, each stream through the proxy, an event for everyone seen by both, a
  recipient-only event by its recipient only, the refusals, `Last-Event-ID`; CI `*-realtime` for every starter; the
  live entry checks the page and the refusals and is PENDING the kernel piece for recipient-only events.
- Added: `--forms` for the full-stack starters: a page of a form class (`feedback_form`, `EXPONENTIAL_FORM_CLASSES`)
  shows its form from the API contract's feature set `forms` (`formsDefinition` of @exponentialcms/api, kernel PR
  se7enxweb/exponential#419), only the fields the site's definition lists (never a field graphql.ini hides, nothing
  when the form is not `apiSubmittable`), with a CSRF token bound to the form and a hidden honeypot. The browser posts
  to the app's `/api/exp-form` (405, Origin = `APP_URL`, 415, 64 KiB, token, 404, 409), which validates the values
  (@exponentialcms/forms), sends the definition's fields only with `formsSubmit` (a posted `recipient` is never
  forwarded), sends repeated values once, limits each visitor, and answers 303 back to the page with codes, never a
  value; a 422 `unknown_field` of the site (a field it hid after the form was read) is shown as `UNKNOWN_FIELD` of
  that field. `@exponentialcms/forms` (pinned at fa381b3) is added and `@exponentialcms/api` (re-pinned at dab502b, the
  fixed contract of #419: 409, 422 `invalid` and `unknown_field`, the full `Problem.code`) becomes a runtime dependency.
  Astro without `--layouts`/`--auth` gets `appSecurity(APP_URL)` too. EN and DE option pages, guide sections; e2e
  against the mock (pinned at f8337e9, option `forms`, which refuses an unoffered field with 422 `unknown_field`; `mock.forms.refuseNext` makes the site refuse a field the page shows, so the code reaches the page end to end) for every starter; the live job checks that no form is shown
  elsewhere and that the route refuses a post without a token, the rest waits for #419 on the demo site.
- Updated: the e2e of `--auth` runs the external OpenID Connect sign-in at `/auth/oidc/*` to the end against the mock's
  provider (@exponentialcms/mock 93c4453): discovery, PKCE, nonce, the RS256 id_token through the JWKS, the subject on
  `/account`, a replayed callback and a cross-site sign-out refused; an id_token with a bad signature, another nonce,
  audience or issuer, or an expired one is each refused (400, no session). The live job checks the 503 unconfigured.
- Updated: the e2e's forged-preview checks of Next.js and Nuxt assert exactly the requests a forged cookie could cause
  (one carrying the token or the made-up value, a preview read, a read of the page) and name any other request of the
  moment. The one CI failure (1 request) was not the cookie's: the "site down" check left a retry of the client's
  backoff under way, which reached the site later. That check now waits until the site has been quiet, and the real
  preview proves the detector recognizes a preview read.
- Added: `--auth` for the full-stack starters: sign-in for everyone through the site's web form, an `/account` page
  (who is signed in, from `currentUser` with the person's own token on the server), social sign-in through the site's
  `user2fa/oauth/<provider>` page (`EXPONENTIAL_SOCIAL_PROVIDERS`), links to the site's registration, password reset,
  password change, two-step sign-in, passkey and session pages, and an optional external OpenID Connect provider at
  `/auth/oidc/*` (`EXPONENTIAL_OIDC_*`, every id_token checked). Two-step sign-in stays on the site's web form, never
  the API. EN and DE option pages; e2e against the mock for every starter and for each starter with `--layouts`.
- Updated: the sign-in of `--layouts` and `--auth` is one set of files (`session.ts`, the `/auth/*` route,
  `editor-auth.ts`), added once when either option is on; lines of one option inside a shared file are kept only
  when that option is on (`@exp-if` blocks). Nuxt: `server/middleware/exp-edit.ts` is now `server/middleware/session.ts`.
- Updated: the Astro starter of `--layouts` gives Astro its `APP_URL` as `security.allowedDomains` (`appSecurity()` of
  @exponentialcms/astro), read at build time. Before, Astro's Node adapter took every request for
  `http://localhost:<port>`, and its origin check refused a same-origin sign-out POST that carried only an Origin
  header. The e2e posts Origin-only again and checks that a cross-site POST is refused.
- Added: `--layouts` for the full-stack starters: a page's Exponential Layouts (zones and blocks, linked zones, a block
  registry with title, text, manual lists and a two-column container), cached with `exp-layout-<id>` tags; live edit
  at `/exp-edit/<path>` for signed-in editors (drafts without a reload, a separate Publish button, private,
  no-store); the editor sign-in through the site's web form (`@exponentialcms/auth/server`, encrypted session
  cookie); writes through the same-origin proxy `/api/exp-edit`, which adds the editor's token on the server. EN and
  DE option pages; e2e against the mock runs sign-in, draft and Publish.
- Added: the wizard `create-exponentialcms` (`npm create exponentialcms@latest`): readline prompts, and a flag for
  every prompt (`--framework`, `--url`, `--siteaccess`, `--codegen`, `--key-env`, `--key-file`, `--webhooks`,
  `--ai-tools`, `--dir`, `--package-manager`, `--sdk-source`, `--install`, `--yes`).
- Added: the templates `react-vite` and `vue-vite` (TypeScript, Vite 8, React 19 / Vue 3.5): a typed query of the
  front page and its children in about ten lines, `.env.example`, and a README with the 5-minute Hello World.
- Added: `--codegen` (content types from the site, the App switched to them), `--webhooks` (`server/revalidate.ts`,
  a CDN purge by cache tag) and `--ai-tools` (`ai/tools.ts`, the read tools for agents).
- Added: `--sdk-source github`, the SDK packages pinned to their pushed GitHub commits until they are on npm.
- Added: `create-exponentialcms server`: Exponential 6 with Velocity (or Apache) in a container, the GraphQL API
  switched on for the Vite origin, and the lines for `.env.local`; the keys are optional steps whose failure is a
  warning (a public read key through the kernel's `exp:graphql:public-key` where the image has it), re-runs list
  the keys made before, and an existing container is used with its own port and image.
- Added: safe writes (a new or empty target, no symbolic links, exclusive creates), keys never on the command line.
- Added: the full-stack starters `--framework next|nuxt|sveltekit|astro` (Next.js 16 App Router, Nuxt 4, SvelteKit 3,
  Astro 7; TypeScript 6 strict) on the SDK adapters: a home page and a catch-all page by URL alias (name, rich text,
  an image alias, the children as links, 404 for an unknown alias), server-side data with the framework's cache and
  Exponential's cache tags (Next.js `'use cache'` + `cacheTag()`; Nuxt's Nitro storage with a tag index; SvelteKit's
  handle hooks and `Cache-Tag`; Astro's content loader and `Cache-Tag`), `/api/revalidate` checking the HMAC
  signature over the raw body, draft previews (`/api/preview` with an HttpOnly cookie, same-site redirects, pages
  sent `private, no-store`, `/api/preview/exit`), the generated types of the site used by the page query (codegen
  on by default, a compiling placeholder without a key), `.env.example` with every variable, and a README.
- Added: one guide per starter (`docs/frameworks/`), and the starters in getting started, the options and the
  README.
- Added: the end-to-end test of the starters: each is scaffolded with `--sdk-source github`, installed,
  type-checked and built, and its production server is checked against `@exponentialcms/mock` (pages, 404, signed
  and badly signed webhooks and the purge, preview cookie, redirects and the draft); CI runs one job per starter, and
  the daily live job checks them against `EXPONENTIAL_LIVE_URL`.
- Added: the end-to-end test `npm run e2e` (scaffold, install from GitHub, typecheck, `vite build`, render against
  `@exponentialcms/mock`) and the daily live render test.
