// The checks of --commerce against the mock site (scripts/e2e/server-check.mjs runs them with --commerce; the mock's
// option commerce: the feature set commerce of the API contract of Exponential 6.0.15 or later): the list price
// and the "add to basket" form of a product page, none on other pages; the refusals of /api/exp-basket and
// /api/exp-checkout (GET 405, another Origin 403, no or a wrong CSRF token 403, too large 413, a price or a customer
// group in the request 400) with nothing sent to the site; an anonymous basket: the cookie (HttpOnly, Secure,
// SameSite), the basket page private, the basket token (X-Exponential-Basket) never in a page, a cookie or the
// JavaScript; a quantity changed; checkout answers 303 to the hosted payment page and the site has the order, no card
// field anywhere; two signed-in customers get the two prices of their discount rules, and neither can choose a group
// or a price through the request. Company price lists (B2B) are not in Exponential yet: the basket names no company. A
// live run checks the refusals and that a site without the shop API switched on shows no price.
import { URLSearchParams } from 'node:url';
import { Jar, isPrivate } from './layouts-check.mjs';
import { MEMBER, signIn } from './realtime-check.mjs';

/** The CSRF key of the e2e apps (at least 32 characters). */
const COMMERCE_SECRET = 'e2e-commerce-secret-0123456789abcdefghijkl';
/** The product of the run and its address. */
const PRODUCT = { id: 900, alias: 'harbour-mug', title: 'Harbour Mug' };
const PAYMENT = 'https://pay.example.test/checkout/session';

/** The variables of a --commerce app. */
export function commerceEnv() {
  return { COMMERCE_SECRET, EXPONENTIAL_PRODUCT_CLASSES: 'article', EXPONENTIAL_PAYMENT_HOSTS: 'pay.example.test', COMMERCE_LOCALE: 'en-GB' };
}

/** The example site with a product (an article the shop prices) below the root. */
export function withCommerce(site) {
  return site.article({ id: PRODUCT.id, title: PRODUCT.title, urlAlias: PRODUCT.alias, intro: 'A mug from the harbour.' });
}

/**
 * The mock's option commerce (the API contract): a list price, the discount rules of two customers (the editor 20 %,
 * the member 10 %: the kernel's only customer-specific prices on the contract), a hosted payment page.
 */
export function commerceOptions() {
  return {
    products: { [PRODUCT.id]: { price: '100.00', vatIncluded: false } },
    vatRules: [{ country: '*', vatPercent: 19 }],
    discounts: { 14: 20, [MEMBER.userId]: 10 },
    payment: { redirectUrl: PAYMENT },
  };
}

const valueOf = (html, name) => {
  const m = new RegExp(`name="${name}"[^>]*value="([^"]*)"|value="([^"]*)"[^>]*name="${name}"`).exec(html);
  return (m?.[1] ?? m?.[2] ?? '').replace(/&amp;/g, '&');
};
const attrOf = (html, name) => new RegExp(`${name}="([^"]*)"`).exec(html)?.[1];
const CARD_FIELD = /name="(card[^"]*|cc[-_][^"]*|cvc|cvv|pan)"|autocomplete="cc-|autoComplete="cc-|data-stripe|stripe\.js/i;

export async function checkCommerce({ base, check, get, live, mock }) {
  const post = async (path, fields, { origin = base, cookie, type = 'application/x-www-form-urlencoded', body, method = 'POST' } = {}) => {
    const response = await fetch(`${base}${path}`, {
      method,
      redirect: 'manual',
      headers: { ...(origin ? { Origin: origin } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(method === 'GET' ? {} : { 'Content-Type': type }) },
      ...(method === 'GET' ? {} : { body: body ?? new URLSearchParams(fields).toString() }),
    });
    return { status: response.status, location: response.headers.get('location') ?? '', headers: response.headers, text: await response.text() };
  };
  const home = await get('/');
  check('commerce: no price on a page of another class', !/class="exp-price"|data-exp-product=/.test(home.text));
  check('commerce: GET /api/exp-basket 405', (await post('/api/exp-basket', {}, { method: 'GET' })).status === 405);
  check('commerce: GET /api/exp-checkout 405', (await post('/api/exp-checkout', {}, { method: 'GET' })).status === 405);
  check('commerce: a basket post without a token 403', (await post('/api/exp-basket', { exp_action: 'add', content_id: String(PRODUCT.id) })).status === 403);
  check('commerce: a checkout post without a token 403', (await post('/api/exp-checkout', { firstName: 'A' })).status === 403);
  const basketPage = await get('/basket');
  check('commerce: /basket 200, private', basketPage.status === 200 && isPrivate(basketPage.headers), `${basketPage.status} ${basketPage.headers.get('cache-control')}`);
  if (live) {
    check('commerce: a site without the shop API shows no price', !/data-exp-product=/.test(basketPage.text));
    return;
  }
  const before = mock.requests.at(-1);
  const since = () => mock.requests.slice(mock.requests.indexOf(before) + 1);
  const basketOps = () => since().filter((r) => /\/commerce\//.test(r.path ?? '') || /basket|checkout|productPrice/i.test(`${r.query ?? ''} ${r.body ?? ''}`));

  // the product page: the list price (anonymous) and its form
  const product = await get(`/${PRODUCT.alias}`);
  check('commerce: the product page 200', product.status === 200, String(product.status));
  check('commerce: the list price 119.00 (100.00 + 19 % VAT)', attrOf(product.text, 'data-exp-price-gross') === '119.00', attrOf(product.text, 'data-exp-price-gross') ?? 'none');
  const addToken = valueOf(product.text, 'exp_token');
  check('commerce: an add form with a token bound to the product', /^p900\./.test(addToken), addToken.slice(0, 8));
  const add = (fields, options) => post('/api/exp-basket', { exp_token: addToken, exp_action: 'add', content_id: String(PRODUCT.id), quantity: '1', ...fields }, options);

  // refusals before anything reaches the site
  const mark = basketOps().length;
  check('commerce: another Origin 403', (await add({}, { origin: 'https://evil.example' })).status === 403);
  check('commerce: no Origin 403', (await add({}, { origin: null })).status === 403);
  check('commerce: a wrong token 403', (await post('/api/exp-basket', { exp_token: `${addToken.slice(0, -2)}xx`, exp_action: 'add', content_id: String(PRODUCT.id) })).status === 403);
  check('commerce: the product token of another product 403', (await post('/api/exp-basket', { exp_token: addToken, exp_action: 'add', content_id: '901' })).status === 403);
  check('commerce: a body over 16 KiB 413', (await add({ quantity: `1${'0'.repeat(17 * 1024)}` })).status === 413);
  check('commerce: JSON 415', (await post('/api/exp-basket', {}, { type: 'application/json', body: '{}' })).status === 415);
  check('commerce: a price in the request 400', (await add({ price: '1.00' })).status === 400);
  check('commerce: a total in the request 400', (await add({ totalGross: '1.00' })).status === 400);
  check('commerce: a customer group in the request 400', (await add({ customer_group: 'gold' })).status === 400);
  check('commerce: a price list in the request 400', (await add({ priceList: 'gold' })).status === 400);
  check('commerce: no refusal reached the site', basketOps().length === mark, `${basketOps().length - mark}`);

  // an anonymous basket
  const jar = new Jar();
  const added = await add({});
  jar.take(added.headers);
  const setCookie = (added.headers.getSetCookie?.() ?? []).join('\n');
  check('commerce: add 303 to /basket', added.status === 303 && added.location.startsWith('/basket?exp_basket=added'), `${added.status} ${added.location}`);
  check('commerce: the basket cookie is __Host-, HttpOnly, Secure, SameSite=Lax', /__Host-exp_basket=[A-Za-z0-9_-]{43}; Path=\/;[^\n]*HttpOnly; Secure; SameSite=Lax/.test(setCookie), setCookie);
  const page = await get('/basket?exp_basket=added', { Cookie: jar.header() });
  check('commerce: the basket page private', isPrivate(page.headers), page.headers.get('cache-control') ?? '');
  check('commerce: the status of the change', /data-exp-basket-status="added"/.test(page.text));
  check('commerce: the line at the list price', attrOf(page.text, 'data-exp-unit-gross') === '119.00' && attrOf(page.text, 'data-exp-price-source') === 'PRICE', `${attrOf(page.text, 'data-exp-unit-gross')} ${attrOf(page.text, 'data-exp-price-source')}`);
  const token = valueOf(page.text, 'exp_token');
  const itemId = valueOf(page.text, 'item_id');
  check('commerce: the basket forms carry a browser token', /^b\./.test(token) && /^\d+$/.test(itemId), `${token.slice(0, 4)} ${itemId}`);
  const updated = await post('/api/exp-basket', { exp_token: token, exp_action: 'update', item_id: itemId, quantity: '2' }, { cookie: jar.header() });
  check('commerce: a quantity changed (303 updated)', updated.status === 303 && /exp_basket=updated/.test(updated.location), `${updated.status} ${updated.location}`);
  const two = await get('/basket', { Cookie: jar.header() });
  check('commerce: the total of two 238.00', attrOf(two.text, 'data-exp-total') === '238.00', attrOf(two.text, 'data-exp-total') ?? 'none');
  const otherBrowser = new Jar();
  otherBrowser.take(new globalThis.Headers([['set-cookie', `__Host-exp_basket=${'A'.repeat(43)}; Path=/`]]));
  check('commerce: the basket token of one browser is refused with another cookie (403)', (await post('/api/exp-basket', { exp_token: token, exp_action: 'remove', item_id: itemId }, { cookie: otherBrowser.header() })).status === 403);
  check('commerce: the basket forms need the browser token (403 with the product token)', (await post('/api/exp-basket', { exp_token: addToken, exp_action: 'remove', item_id: itemId }, { cookie: jar.header() })).status === 403);
  check('commerce: a price with a valid token is still refused (400), the total unchanged', (await post('/api/exp-basket', { exp_token: token, exp_action: 'update', item_id: itemId, quantity: '2', unitGross: '0.01' }, { cookie: jar.header() })).status === 400 && attrOf((await get('/basket', { Cookie: jar.header() })).text, 'data-exp-total') === '238.00');

  // the basket token: on this server only (the contract's header X-Exponential-Basket)
  const tokens = [...new Set(since().map((r) => r.headers?.['x-exponential-basket']).filter((t) => typeof t === 'string' && t.length >= 16))];
  check('commerce: the site was asked with a basket token', tokens.length > 0, String(tokens.length));
  const scripts = [...new Set([...`${product.text}${two.text}`.matchAll(/(?:src|href)="(\/[^"]+\.(?:m?js))"/g)].map((m) => m[1]))];
  let bundle = '';
  for (const src of scripts.slice(0, 60)) bundle += (await get(src)).text;
  const everything = `${product.text}\n${two.text}\n${setCookie}\n${jar.header()}\n${bundle}`;
  check('commerce: the basket token never in a page, a cookie or the JavaScript', tokens.every((t) => !everything.includes(t)), `${scripts.length} scripts`);
  check('commerce: no card field in a page or the JavaScript', !CARD_FIELD.test(`${product.text}${two.text}${bundle}`));

  // checkout: 303 to the hosted payment page
  const form = {
    exp_token: valueOf(two.text, 'exp_token'),
    expected_total: valueOf(two.text, 'expected_total'),
    idempotency_key: valueOf(two.text, 'idempotency_key'),
    firstName: 'Ada',
    lastName: 'Example',
    email: 'ada@example.test',
    street1: 'Harbour Road 1',
    zip: '10115',
    place: 'Berlin',
    country: 'DE',
  };
  check('commerce: checkout from another Origin 403', (await post('/api/exp-checkout', form, { cookie: jar.header(), origin: 'https://evil.example' })).status === 403);
  check('commerce: checkout without the token 403', (await post('/api/exp-checkout', { ...form, exp_token: '' }, { cookie: jar.header() })).status === 403);
  check('commerce: checkout with a card field 400', (await post('/api/exp-checkout', { ...form, cardNumber: '4242424242424242' }, { cookie: jar.header() })).status === 400);
  check('commerce: checkout with a total of its own is re-priced by the site (price changed)', /exp_basket=price_changed/.test((await post('/api/exp-checkout', { ...form, expected_total: '1.00', idempotency_key: `${form.idempotency_key}x` }, { cookie: jar.header() })).location));
  const orders = mock.commerceOrders().length;
  const paid = await post('/api/exp-checkout', form, { cookie: jar.header() });
  check('commerce: checkout 303 to the hosted payment page', paid.status === 303 && paid.location.startsWith(PAYMENT), `${paid.status} ${paid.location}`);
  const order = mock.commerceOrders().at(-1);
  check('commerce: the site has the order at its own total, waiting for the payment', mock.commerceOrders().length === orders + 1 && order?.totalIncVat === 238 && order?.temporary === true, JSON.stringify(order?.totalIncVat));
  const after = await get('/basket', { Cookie: jar.header() });
  check('commerce: the basket is empty after checkout', !/data-exp-line=/.test(after.text));

  // two customers, two prices from the site's discount rules, from the session only (company price lists, B2B, are
  // not in Exponential yet: no company is shown)
  const editor = await signIn(base, 'editor', 'e2e-editor-password');
  const member = await signIn(base, MEMBER.login, MEMBER.password);
  check('commerce: two customers signed in', editor.ok && member.ok);
  const prices = {};
  for (const [name, who, net] of [['editor', editor, '80.00'], ['member', member, '90.00']]) {
    const productPage = await get(`/${PRODUCT.alias}`, { Cookie: who.jar.header() });
    check(`commerce: ${name}: the product page shows the list price (cached for everyone)`, attrOf(productPage.text, 'data-exp-price-gross') === '119.00');
    const response = await add({}, { cookie: who.jar.header() });
    who.jar.take(response.headers);
    check(`commerce: ${name}: add 303`, response.status === 303 && /exp_basket=added/.test(response.location), `${response.status} ${response.location}`);
    // a group or a price list in the query of the page changes nothing
    const basket = await get(`/basket?customer_group=gold&priceList=gold&group=gold`, { Cookie: who.jar.header() });
    prices[name] = attrOf(basket.text, 'data-exp-unit-net');
    check(`commerce: ${name}: no company (B2B is not in Exponential yet)`, attrOf(basket.text, 'data-exp-company') === undefined, attrOf(basket.text, 'data-exp-company') ?? 'none');
    check(`commerce: ${name}: the unit price ${net} net after the discount rule`, prices[name] === net && attrOf(basket.text, 'data-exp-price-source') === 'PRICE', `${prices[name]} ${attrOf(basket.text, 'data-exp-price-source')}`);
    const tampered = await add({ customer_group: 'gold', priceList: 'gold' }, { cookie: who.jar.header() });
    check(`commerce: ${name}: a group in the request 400`, tampered.status === 400, String(tampered.status));
  }
  check('commerce: two customers, two prices', prices.editor !== prices.member, `${prices.editor} ${prices.member}`);
  const again = await get('/basket', { Cookie: member.jar.header(), 'X-Customer-Group': 'gold' });
  check('commerce: the member keeps the member\'s price whatever the request says', attrOf(again.text, 'data-exp-unit-net') === '90.00');
}
