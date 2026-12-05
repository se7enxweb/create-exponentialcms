# --commerce

*Deutsch: [de/options/commerce.md](../de/options/commerce.md)*

For the full-stack starters (`next`, `nuxt`, `sveltekit`, `astro`). A shop: the list price and an "Add to basket"
form on product pages, a basket page (`/basket`) and checkout on the payment provider's hosted page. Adds
`@exponentialcms/commerce` and the sign-in of the app (`@exponentialcms/auth`, the same one `--layouts`, `--auth` and
`--realtime` use; with any of them it is added once), which gives business customers their own prices.

```sh
npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework next --commerce --url http://localhost:8080 --yes
```

The site needs a shop on its API. `@exponentialcms/commerce` speaks the proposal of its docs/design.md (prices,
baskets with tokens, checkout, companies and price lists); without it no price and no basket form is shown, and the
basket page says the shop is not available.

## Prices

A page of a product class (`EXPONENTIAL_PRODUCT_CLASSES`, default `product`) asks the site for its price as an
anonymous visitor and shows it with VAT, and an "Add to basket" form. That price is the same for everyone, so it is
cached with the page. Every price is the site's: the app never computes one and never takes one from a browser.

**Business customers (B2B).** A signed-in user of a company gets the company's price list. The app asks the site with
the session's token, and the site decides the company and its prices from that user. The customer group is read from
the session only: the routes refuse a price, a total, a discount, a customer group or a price list in a request (400),
and nothing in a query or a header changes them. The basket page shows the customer's own prices and the company.

## The basket

- **The basket token never reaches the browser.** The site answers an anonymous basket's token once. The app keeps it
  in a store on the server, under a random id, and the browser holds only that id in the cookie `__Host-exp_basket`:
  `HttpOnly` (no script reads it), `Secure`, `SameSite=Lax`, `Path=/` and no `Domain` (a sibling host cannot plant
  it). No page, no script and no other cookie carries the token. The store is in memory: run several instances with a
  shared store (Redis, a database) behind the `BasketTokenStore` interface.
- A signed-in user's basket is the user's own on the site; an anonymous basket of the same browser is merged into it.
- `/basket` is rendered for every request and is private (`Cache-Control: private, no-store`).

## The routes

`/api/exp-basket` (add, change a quantity, remove) and `/api/exp-checkout` check every request in this order:

| Check | Answer |
| --- | --- |
| POST only | 405 |
| `Origin` = `APP_URL` | 403 |
| a form body (`application/x-www-form-urlencoded` or `multipart/form-data`) | 415 |
| at most 16 KiB, counted on the stream | 413 |
| only the fields of the forms (never a price, a total, a group) | 400 |
| the CSRF token | 403 |

The CSRF token is an HMAC of `COMMERCE_SECRET` (or `AUTH_SECRET`). The "Add to basket" form of a product page is
cached with the page, so its token is bound to the product; every other form carries a token bound to this browser's
basket cookie, so a form of one browser is refused with another's cookie. Both routes answer 303 to
`/basket?exp_basket=<state>` (`added`, `updated`, `removed`, `placed`, `price_changed`, `invalid`, `empty`,
`limited`, `error`): fixed messages, never a value.

## Checkout

The checkout form asks for the delivery address and the total the customer saw; the site re-prices the basket and
refuses a total that changed (`price_changed`), and one key per attempt places one order on a double click. Then the
route answers **303 to the payment provider's hosted page**: only an `https` address of `EXPONENTIAL_PAYMENT_HOSTS`
is followed. **The app never shows, takes or stores card data**: no form has a card field, and the routes refuse any
field they do not name. An order becomes paid when the provider tells the site (its gateway callback or webhook),
never because a browser comes back. An order that needs no payment here (approval by the customer's company, an
invoice) answers `placed`.

## Variables

| Variable | |
| --- | --- |
| `COMMERCE_SECRET` | the key of the CSRF tokens, at least 32 random characters (empty: `AUTH_SECRET`) |
| `EXPONENTIAL_PRODUCT_CLASSES` | the classes whose pages show a price, comma-separated (default `product`) |
| `EXPONENTIAL_PAYMENT_HOSTS` | the hosts of the hosted payment pages, comma-separated (`checkout.stripe.com`); empty: any https address the site answers |
| `COMMERCE_LOCALE` | the locale prices are written in (default `en-GB`) |
| `APP_URL`, `EXPONENTIAL_OAUTH_CLIENT_ID`, `EXPONENTIAL_OAUTH_CLIENT_SECRET`, `AUTH_SECRET` | the sign-in (see [--layouts](layouts.md)) |

## What waits for the kernel

The shop on the API comes with the kernel PRs se7enxweb/exponential#420 (feature set `commerce`: products and prices,
the customer's own orders) and #422 (baskets with signed tokens, checkout to the gateway's https page, the wish list).
They follow the API contract, not the GraphQL proposal `@exponentialcms/commerce` speaks today, so the package needs
an adapter for them. Companies and price lists (B2B) have no kernel PR yet. Until they are on Exponential's main branch
the e2e runs against @exponentialcms/mock (option `shop`), and the live job checks the refusals and that a site
without the shop shows no price (PENDING).

## Tests

`scripts/e2e/commerce-check.mjs` (CI `*-commerce` for every starter): the list price of a product page and no price on
other pages; the refusals of both routes (GET 405, another or no Origin 403, no or a wrong CSRF token 403, the token
of another product 403, JSON 415, over 16 KiB 413, a price, a total, a group or a price list 400) with nothing sent to
the site; an anonymous basket: the cookie's attributes, the basket page private, a quantity changed, a form of one
browser refused with another cookie, the basket token never in a page, a cookie or the JavaScript; checkout: refused
cross-site, without the token and with a card field, a total of its own re-priced by the site, 303 to the hosted
payment page and the order at the site's own total, no card field anywhere; two customers of two companies with two
B2B prices from their price lists, unchanged by a group in the query, a header or the form.
