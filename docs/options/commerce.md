# --commerce

*Deutsch: [de/options/commerce.md](../de/options/commerce.md)*

For the full-stack starters (`next`, `nuxt`, `sveltekit`, `astro`). A shop: the list price and an "Add to basket"
form on product pages, a basket page (`/basket`) and checkout on the payment provider's hosted page. Adds
`@exponentialcms/commerce` and the sign-in of the app (`@exponentialcms/auth`, the same one `--layouts`, `--auth` and
`--realtime` use; with any of them it is added once), which gives a signed-in customer their own prices.

```sh
npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework next --commerce --url http://localhost:8080 --yes
```

The site needs the shop on its API contract: the feature set `commerce` of the kernel PRs se7enxweb/exponential#420
(products and prices, the customer's own orders) and #422 (baskets with signed tokens, checkout through the shop's
operations to the payment gateway's https page), switched on with `rest.ini [ApiOperationSettings]
EnabledSetList[]=commerce`. `@exponentialcms/commerce` speaks it through the typed operations of
`@exponentialcms/api` (both are dependencies of the app). Without it no price and no basket form is shown, and the
basket page says the shop is not available. The app reads a product's main node over GraphQL (the contract addresses
products by node).

## Prices

A page of a product class (`EXPONENTIAL_PRODUCT_CLASSES`, default `product`) asks the site for its price as an
anonymous visitor and shows it with VAT, and an "Add to basket" form. That price is the same for everyone, so it is
cached with the page. Every price is the site's: the app never computes one and never takes one from a browser.

**A customer's own prices.** A signed-in customer gets the discount the site's discount rules give that user (the
kernel's discount per user or user group, `discountPercent` on the contract). The app asks the site with the
session's token, and the site decides the prices from that user. Nothing in a request chooses them: the routes refuse
a price, a total, a discount, a customer group or a price list in a request (400), and nothing in a query or a header
changes them. The basket page shows the customer's own prices.

**Business customers (B2B): no kernel PR.** Company accounts, customer price lists, order approval and quotes are
neither in the kernel nor in the API contract. The basket page names a company and its price list only on a site
that offers them (the GraphQL proposal of `@exponentialcms/commerce`, `createGraphQLCommerceClient`); on the contract
it shows none.

## The basket

- **The basket token never reaches the browser.** The site answers an anonymous basket's token once. The app keeps it
  in a store on the server, under a random id, and the browser holds only that id in the cookie `__Host-exp_basket`:
  `HttpOnly` (no script reads it), `Secure`, `SameSite=Lax`, `Path=/` and no `Domain` (a sibling host cannot plant
  it). No page, no script and no other cookie carries the token. The store is in memory: run several instances with a
  shared store (Redis, a database) behind the `BasketTokenStore` interface.
- A signed-in user's basket is the user's own on the site; an anonymous basket of the same browser is merged into it
  (a signed-in request that sends the anonymous basket's token; that basket is gone afterwards).
- The site's basket ends after `site.ini [Session] SessionTimeout` without use; the app then starts a new one.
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
`limited`, `running`, `error`): fixed messages, never a value. `running`: a checkout of this basket waits for its
payment (the site refuses changes meanwhile, 409 `checkout_running`).

## Checkout

The checkout form asks for the delivery address and the total the customer saw. The site makes the temporary order of
the basket (`commerce.checkout.start`, with the shop's shipping and discounts; nothing is charged); when its total is
not the one the customer saw, the checkout is cancelled and the basket page says `price_changed`. Otherwise the site
runs its checkout (`commerce.checkout.confirm`), and a basket has one temporary order, so a double click places one
order. Then the route answers **303 to the payment provider's hosted page** (the gateway's `redirectUrl`): only an
`https` address of `EXPONENTIAL_PAYMENT_HOSTS` is followed. Anonymous buyers need `shop.ini [ShopSettings]
AllowGuestCheckout=true` on the site. **The app never shows, takes or stores card data**: no form has a card field, and the routes refuse any
field they do not name. An order becomes paid when the provider tells the site (its gateway callback or webhook),
never because a browser comes back. An order that needs no payment here (no payment workflow, an invoice) answers
`placed`.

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
the customer's own orders) and #422 (baskets with signed tokens, checkout to the gateway's https page, the wish list),
which `@exponentialcms/commerce` speaks. Until they are on Exponential's main branch the e2e runs against
@exponentialcms/mock (option `commerce`, the same operations and problems), and the live job checks the refusals and
that a site without the shop shows no price (PENDING #420 and #422). Companies and price lists (B2B) have no kernel PR.

## Tests

`scripts/e2e/commerce-check.mjs` (CI `*-commerce` for every starter): the list price of a product page and no price on
other pages; the refusals of both routes (GET 405, another or no Origin 403, no or a wrong CSRF token 403, the token
of another product 403, JSON 415, over 16 KiB 413, a price, a total, a group or a price list 400) with nothing sent to
the site; an anonymous basket: the cookie's attributes, the basket page private, a quantity changed, a form of one
browser refused with another cookie, the basket token never in a page, a cookie or the JavaScript; checkout: refused
cross-site, without the token and with a card field, a total of its own re-priced by the site, 303 to the hosted
payment page and the order at the site's own total, no card field anywhere; two customers with the two prices of their
discount rules, no company, unchanged by a group in the query, a header or the form.
