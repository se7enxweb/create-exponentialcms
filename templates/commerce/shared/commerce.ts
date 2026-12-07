// The shop of this app (--commerce, server only): prices, the basket and the checkout through the kernel's API
// contract, the feature set `commerce` (Exponential 6.0.15 or later), with @exponentialcms/commerce over the
// typed operations of @exponentialcms/api. On a site without the set no price and no basket form is shown, and the
// routes answer the basket page with exp_basket=error.
//
// The basket token. An anonymous basket is reached with a secret token the site answers once. It never leaves this
// server: it is kept in a store here (memoryBasketStore of @exponentialcms/commerce/server) under a random id, and the
// browser holds only that id, in the cookie __Host-exp_basket (HttpOnly: no script reads it; Secure; SameSite=Lax;
// Path=/, no Domain: a sibling host cannot plant it). A signed-in user's basket is the user's own on the site (the
// session's token, never a token of the browser); an anonymous basket is merged into it after the sign-in.
//
// Prices. Every price comes from the site: the browser sends content ids, quantities and item ids, never a price, a
// total, a discount or a customer group. A signed-in customer gets the discount the SITE's discount rules give the
// session's user; nothing in a request can choose it. Company price lists (B2B) are not in Exponential yet: the basket page
// names a company only on a site that offers one. A product page shows the list price (anonymous, cached with the
// page); the basket page shows the customer's own prices, private and never cached.
//
// The routes, POST only (405): Origin = APP_URL (403), a form body (415) of at most 16 KiB (413), only the fields named
// below (400: a price, a total or a group in a request is refused), the CSRF token (403). The "add to basket" form of a
// product page is cached with the page, so its token is bound to the product; every other form carries the token of
// this browser's basket cookie. Both answer 303 back to /basket?exp_basket=<state>.
//
// Checkout makes the site's temporary order, compares its total with the one the customer saw (price_changed when it
// differs, nothing charged), confirms it and answers 303 to the payment provider's hosted page (an https address of
// EXPONENTIAL_PAYMENT_HOSTS). This app never shows, takes or stores card data; the order becomes paid when the
// provider tells the site, never because a browser comes back.
//
// The store, the limits and the idempotency of this process live in its memory: an app on several instances needs a
// shared store (Redis, a database) behind the BasketTokenStore interface.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { AuthHandlers } from '@exponentialcms/auth/server';
import { createClient, anonymous, type AuthStrategy } from '@exponentialcms/client';
import { KernelPieceMissingError, PriceChangedError, commerceErrorOf, createCommerceClient, formatMoney, isBasketGone, toDecimal, type Basket, type CommerceClient, type Money, type ProductPrice } from '@exponentialcms/commerce';
import { BasketStoreFullError, memoryBasketStore, type BasketTokenStore } from '@exponentialcms/commerce/server';
import type { BasketView, ProductPriceView, RenderedPrice } from './commerce-view';

/** The variables the shop reads (all server-side; none has a public prefix). */
export interface CommerceEnv {
  EXPONENTIAL_URL?: string | undefined;
  EXPONENTIAL_SITEACCESS?: string | undefined;
  /** The address of this app as the browser sees it: the only Origin a basket post is taken from. */
  APP_URL?: string | undefined;
  /** The key of the CSRF tokens: random, at least 32 characters (AUTH_SECRET is used when it is empty). */
  COMMERCE_SECRET?: string | undefined;
  AUTH_SECRET?: string | undefined;
  /** The classes whose pages show a price and an "add to basket" form, comma-separated (default product). */
  EXPONENTIAL_PRODUCT_CLASSES?: string | undefined;
  /** The hosts of the payment provider's hosted pages, comma-separated: checkout redirects to no other address. */
  EXPONENTIAL_PAYMENT_HOSTS?: string | undefined;
  /** The locale prices are written in (default en-GB). */
  COMMERCE_LOCALE?: string | undefined;
}

/** The address the basket forms post to, the checkout's and the basket page's. */
export const BASKET_ACTION = '/api/exp-basket';
export const CHECKOUT_ACTION = '/api/exp-checkout';
export const BASKET_PAGE = '/basket';
/** The cookie with this browser's basket id (never the token). */
export const BASKET_COOKIE = '__Host-exp_basket';
/** The largest body the routes read. */
export const BASKET_BODY_LIMIT = 16 * 1024;
const TTL_SECONDS = 30 * 24 * 3600;
const BROWSER_ID = /^[A-Za-z0-9_-]{43}$/;
const NEW_BASKETS_PER_MINUTE = 10;

// the basket tokens of this process, by browser id; one owner (address) keeps at most 20, a full store refuses. Kept
// on globalThis: a framework may bundle the routes and the pages separately, each with its own copy of this module.
const shared = globalThis as typeof globalThis & { __expCommerce?: { store: BasketTokenStore; newBaskets: Map<string, number[]> } };
shared.__expCommerce ??= { store: memoryBasketStore({ maxEntries: 50_000, maxPerOwner: 20 }), newBaskets: new Map() };
const { store, newBaskets } = shared.__expCommerce;

function list(text: string | undefined): string[] {
  return (text ?? '').split(',').map((s) => s.trim()).filter(Boolean);
}

function secretOf(env: CommerceEnv): string | undefined {
  const secret = env.COMMERCE_SECRET || env.AUTH_SECRET;
  return secret && secret.length >= 32 ? secret : undefined;
}

function configured(env: CommerceEnv): env is CommerceEnv & { EXPONENTIAL_URL: string; APP_URL: string } {
  return Boolean(secretOf(env) && env.APP_URL && env.EXPONENTIAL_URL);
}

function sign(secret: string, payload: string): string {
  return createHmac('sha256', secret).update(`exp-basket/1\n${payload}`).digest('base64url');
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** The token of a product's "add to basket" form (cached with the page: bound to the product, not to a browser). */
export function addToken(secret: string, contentId: number): string {
  return `p${contentId}.${sign(secret, `product\n${contentId}`)}`;
}

/** The token of this browser's basket forms: bound to its basket cookie. */
export function basketToken(secret: string, browserId: string): string {
  return `b.${sign(secret, `browser\n${browserId}`)}`;
}

/** This browser's basket id from its cookie, or undefined. */
export function browserIdOf(request: Request): string | undefined {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === BASKET_COOKIE) {
      const value = part.slice(eq + 1).trim();
      return BROWSER_ID.test(value) ? value : undefined;
    }
  }
  return undefined;
}

/** A new browser id and the cookie that keeps it. */
export function newBrowserCookie(): { id: string; cookie: string } {
  const id = randomBytes(32).toString('base64url');
  return { id, cookie: `${BASKET_COOKIE}=${id}; Path=/; Max-Age=${TTL_SECONDS}; HttpOnly; Secure; SameSite=Lax` };
}

/**
 * For the basket page, before it renders (a proxy or middleware that can still set cookies): this browser's basket
 * cookie when it has none, the request's Cookie header with it, and the refreshed session cookies.
 */
export async function basketPageCookies(request: Request, auth: AuthHandlers | undefined): Promise<{ setCookie: string[]; cookieHeader: string }> {
  const setCookie: string[] = [];
  let cookieHeader = request.headers.get('cookie') ?? '';
  if (!browserIdOf(request)) {
    const made = newBrowserCookie();
    setCookie.push(made.cookie);
    cookieHeader = `${cookieHeader ? `${cookieHeader}; ` : ''}${BASKET_COOKIE}=${made.id}`;
  }
  if (auth) setCookie.push(...(await auth.getSession(request)).setCookie);
  return { setCookie, cookieHeader };
}

/** The options of the basket cookie, for a framework that sets cookies by name (SvelteKit's cookies.set). */
export const BASKET_COOKIE_OPTIONS = { path: '/', maxAge: TTL_SECONDS, httpOnly: true, secure: true, sameSite: 'lax' } as const;

function siteClient(env: CommerceEnv, auth: AuthStrategy = anonymous()) {
  return createClient({ url: env.EXPONENTIAL_URL ?? '', ...(env.EXPONENTIAL_SITEACCESS ? { siteaccess: env.EXPONENTIAL_SITEACCESS } : {}), auth });
}

// the contract addresses a product by its node: the main node of a content id, read over GraphQL as a page is
const NODE_QUERY = 'query ExpProductNode($id: Int!) { content(id: $id) { mainLocation { id } } }';

async function nodeIdOf(env: CommerceEnv, contentId: number): Promise<number | null> {
  const data = await siteClient(env).request<{ content: { mainLocation: { id: number } | null } | null }>(NODE_QUERY, { id: contentId });
  return data.content?.mainLocation?.id ?? null;
}

/** The shop over the API contract: anonymous (each browser's basket by its token), or as the session's user. */
function shopOf(env: CommerceEnv, auth?: AuthStrategy): CommerceClient {
  const hosts = list(env.EXPONENTIAL_PAYMENT_HOSTS);
  return createCommerceClient({
    baseUrl: env.EXPONENTIAL_URL ?? '',
    ...(env.EXPONENTIAL_SITEACCESS ? { siteaccess: env.EXPONENTIAL_SITEACCESS } : {}),
    ...(auth ? { auth } : {}),
    ...(hosts.length ? { paymentHosts: hosts } : {}),
    nodeIdOf: (contentId) => nodeIdOf(env, contentId),
  });
}

/** The company of a signed-in business customer, or null: B2B is not in Exponential yet, so a site without it has none. */
async function companyOf(user: CommerceClient): Promise<{ name: string; priceList: string | null } | null> {
  try {
    const company = await user.company();
    return company ? { name: company.name, priceList: company.priceList } : null;
  } catch (error) {
    if (error instanceof KernelPieceMissingError) return null;
    throw error;
  }
}

function rendered(env: CommerceEnv, price: ProductPrice): RenderedPrice {
  const locale = env.COMMERCE_LOCALE || 'en-GB';
  return {
    currency: price.currency,
    gross: formatMoney(price.unitGrossDiscounted, locale),
    net: formatMoney(price.unitNetDiscounted, locale),
    grossAmount: toDecimal(price.unitGrossDiscounted),
    netAmount: toDecimal(price.unitNetDiscounted),
    vatPercent: price.vatPercent,
    source: price.source,
    priceList: price.priceList,
  };
}

/**
 * The list price of a product page and its "add to basket" form, or null (not a product class, no price, the shop is
 * not configured, the site has no shop API). Anonymous: the same for every visitor, so it is cached with the page.
 */
export async function priceForPage(env: CommerceEnv, classIdentifier: string, contentId: number): Promise<ProductPriceView | null> {
  const classes = list(env.EXPONENTIAL_PRODUCT_CLASSES);
  if (!(classes.length ? classes : ['product']).includes(classIdentifier)) return null;
  const secret = secretOf(env);
  if (!secret || !configured(env)) return null;
  if (!Number.isSafeInteger(contentId) || contentId < 1) return null;
  try {
    const price = await shopOf(env).productPrice(contentId);
    if (!price) return null;
    return { contentId, price: rendered(env, price), action: BASKET_ACTION, token: addToken(secret, contentId), returnTo: BASKET_PAGE };
  } catch {
    return null;
  }
}

/** The shop of a request: the signed-in user's (the session's token) or none. */
async function userShop(env: CommerceEnv, request: Request, auth: AuthHandlers | undefined): Promise<{ shop: CommerceClient | undefined; cookies: () => string[] }> {
  if (!auth) return { shop: undefined, cookies: () => [] };
  const session = await auth.clientAuth(request);
  return { shop: session.authenticated ? shopOf(env, session.auth) : undefined, cookies: () => session.cookies() };
}

/** After the sign-in: the anonymous basket of this browser goes into the user's, and its token is forgotten. */
async function mergeInto(user: CommerceClient, browserId: string | undefined): Promise<void> {
  if (!browserId) return;
  const token = await store.get(browserId);
  if (!token) return;
  await store.delete(browserId);
  try {
    await user.mergeBasket(token);
  } catch (error) {
    if (!basketGone(error)) throw error;
  }
}

/** The site says the basket itself is gone (expired, checked out, merged, or its token no longer valid). */
function basketGone(error: unknown): boolean {
  return isBasketGone(error);
}

function money(env: CommerceEnv, value: Money): string {
  return formatMoney(value, env.COMMERCE_LOCALE || 'en-GB');
}

/**
 * The basket page: this browser's basket (or the signed-in user's, with the company's prices), private. `browserId`:
 * the id the page has just set (else the request's cookie). `setCookie` holds the cookies to send with the page when
 * it can: the basket cookie when the browser had none (the page then carries a token for it), and a refreshed session.
 */
export async function loadBasket(env: CommerceEnv, request: Request, auth: AuthHandlers | undefined, browserId: string | undefined = browserIdOf(request)): Promise<{ view: BasketView; setCookie: string[] }> {
  const view: BasketView = {
    available: false,
    signedIn: false,
    company: null,
    lines: [],
    currency: null,
    totalNet: null,
    totalVat: null,
    totalGross: null,
    expectedTotal: null,
    token: null,
    idempotencyKey: randomBytes(18).toString('base64url'),
    basketAction: BASKET_ACTION,
    checkoutAction: CHECKOUT_ACTION,
  };
  const setCookie: string[] = [];
  const secret = secretOf(env);
  if (!secret || !configured(env)) return { view, setCookie };
  if (!browserId) {
    const made = newBrowserCookie();
    browserId = made.id;
    setCookie.push(made.cookie);
  }
  view.token = basketToken(secret, browserId);
  const { shop: user, cookies } = await userShop(env, request, auth);
  try {
    let basket: Basket | null = null;
    if (user) {
      view.signedIn = true;
      await mergeInto(user, browserId);
      view.company = await companyOf(user);
      basket = await user.basket();
    } else {
      const token = await store.get(browserId);
      if (token) {
        basket = await shopOf(env).basket({ token });
        if (!basket) await store.delete(browserId);
      }
    }
    view.available = true;
    if (basket) {
      view.currency = basket.currency;
      view.lines = basket.items.map((item) => ({
        id: item.id,
        contentId: item.contentId,
        name: item.name,
        quantity: item.quantity,
        unit: rendered(env, item.price),
        lineGross: money(env, item.lineGross),
      }));
      view.totalNet = money(env, basket.totalNet);
      view.totalVat = money(env, basket.totalVat);
      view.totalGross = money(env, basket.totalGross);
      view.expectedTotal = toDecimal(basket.totalGross);
    }
  } catch {
    // no shop API on the site, or it did not answer: the page says so and shows no form
    view.available = false;
  }
  setCookie.push(...cookies());
  return { view, setCookie };
}

function plain(status: number, text: string, headers: Record<string, string> = {}): Response {
  return new Response(`${text}\n`, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });
}

function back(state: string, cookies: readonly string[]): Response {
  const headers = new Headers({ Location: `${BASKET_PAGE}?exp_basket=${state}`, 'Cache-Control': 'no-store' });
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(null, { status: 303, headers });
}

async function readBody(request: Request): Promise<ArrayBuffer | 'too_large'> {
  if (Number(request.headers.get('content-length') ?? '0') > BASKET_BODY_LIMIT) return 'too_large';
  if (!request.body) return new ArrayBuffer(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > BASKET_BODY_LIMIT) {
      await reader.cancel();
      return 'too_large';
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out.buffer;
}

/** The checks both routes make before anything else; a Response is a refusal. */
async function checked(env: CommerceEnv, request: Request, allowed: readonly string[]): Promise<Response | { fields: Map<string, string>; secret: string }> {
  if (request.method !== 'POST') return plain(405, 'Method not allowed', { Allow: 'POST' });
  const secret = secretOf(env);
  if (!secret || !configured(env)) return plain(503, 'The shop is not configured');
  if (request.headers.get('origin') !== new URL(env.APP_URL).origin) return plain(403, 'Forbidden');
  const type = (request.headers.get('content-type') ?? '').toLowerCase();
  if (!type.startsWith('application/x-www-form-urlencoded') && !type.startsWith('multipart/form-data')) return plain(415, 'Unsupported media type');
  const body = await readBody(request);
  if (body === 'too_large') return plain(413, 'Payload too large');
  let posted: FormData;
  try {
    posted = await new Response(body, { headers: { 'Content-Type': request.headers.get('content-type') ?? '' } }).formData();
  } catch {
    return plain(400, 'Bad request');
  }
  const fields = new Map<string, string>();
  let refused = false;
  posted.forEach((value, name) => {
    // only the fields of the forms: a price, a total, a discount or a customer group never comes from a request
    if (!allowed.includes(name) || typeof value !== 'string' || fields.has(name)) refused = true;
    else fields.set(name, value);
  });
  if (refused) return plain(400, 'Bad request');
  return { fields, secret };
}

function positive(value: string | undefined, max: number): number | undefined {
  if (!value || !/^[0-9]{1,9}$/.test(value)) return undefined;
  const n = Number(value);
  return n >= 1 && n <= max ? n : undefined;
}

/** Counts a new anonymous basket of an address; true when it is one too many this minute. */
function tooManyBaskets(address: string, now: number): boolean {
  if (newBaskets.size > 10_000) for (const [k, t] of newBaskets) if (t.every((x) => now - x >= 60_000)) newBaskets.delete(k);
  const times = (newBaskets.get(address) ?? []).filter((t) => now - t < 60_000);
  const over = times.length >= NEW_BASKETS_PER_MINUTE;
  if (!over) times.push(now);
  newBaskets.set(address, times);
  return over;
}

function stateOf(error: unknown): string {
  if (error instanceof BasketStoreFullError) return 'limited';
  if (error instanceof PriceChangedError) return 'price_changed';
  if (error instanceof RangeError || error instanceof TypeError) return 'invalid';
  // the site's refusal (a problem of the API contract), by its code
  const e = commerceErrorOf(error);
  if (e?.code === 'basket_empty' || isBasketGone(e)) return 'empty';
  if (e?.code === 'invalid') return 'invalid';
  if (e?.code === 'rate_limited') return 'limited';
  if (e?.code === 'checkout_running') return 'running';
  return 'error';
}

/**
 * POST /api/exp-basket: add a product (exp_action add, content_id, quantity), change a quantity (update, item_id,
 * quantity; 0 removes) or remove one (remove, item_id). `address` is the visitor's address as the framework knows it
 * (for the limit of new baskets only).
 */
export async function handleBasketPost(env: CommerceEnv, request: Request, address: string, auth: AuthHandlers | undefined): Promise<Response> {
  const ok = await checked(env, request, ['exp_token', 'exp_action', 'content_id', 'item_id', 'quantity']);
  if (ok instanceof Response) return ok;
  const { fields, secret } = ok;
  const action = fields.get('exp_action') ?? '';
  const token = fields.get('exp_token') ?? '';
  let browserId = browserIdOf(request);
  const contentId = positive(fields.get('content_id'), 999_999_999);
  // the token of this browser's basket forms, or (to add a product) the token of that product's form
  const browserOk = browserId !== undefined && same(token, basketToken(secret, browserId));
  const productOk = action === 'add' && contentId !== undefined && same(token, addToken(secret, contentId));
  if (!browserOk && !productOk) return plain(403, 'Forbidden');
  const cookies: string[] = [];
  if (!browserId) {
    const made = newBrowserCookie();
    browserId = made.id;
    cookies.push(made.cookie);
  }
  const { shop: user, cookies: sessionCookies } = await userShop(env, request, auth);
  const done = (state: string): Response => back(state, [...cookies, ...sessionCookies()]);
  const id = browserId;
  try {
    let run: (shop: CommerceClient, basketToken: string | undefined) => Promise<Basket>;
    let state: string;
    if (action === 'add') {
      const quantity = fields.has('quantity') ? positive(fields.get('quantity'), 999) : 1;
      if (contentId === undefined || quantity === undefined) return done('invalid');
      run = (shop, t) => shop.addItem({ token: t, contentId, quantity });
      state = 'added';
    } else if (action === 'update' || action === 'remove') {
      const itemId = positive(fields.get('item_id'), 999_999_999);
      const quantity = action === 'remove' ? 0 : /^[0-9]{1,3}$/.test(fields.get('quantity') ?? '') ? Number(fields.get('quantity')) : undefined;
      if (itemId === undefined || quantity === undefined) return done('invalid');
      run = (shop, t) => (quantity === 0 ? shop.removeItem({ token: t, itemId }) : shop.updateItem({ token: t, itemId, quantity }));
      state = quantity === 0 ? 'removed' : 'updated';
    } else {
      return plain(400, 'Bad request');
    }
    if (user) {
      await mergeInto(user, id);
      await run(user, undefined);
      return done(state);
    }
    const anon = shopOf(env);
    const fresh = async (): Promise<string> => {
      if (tooManyBaskets(address, Date.now())) throw new BasketStoreFullError();
      const created = await anon.createBasket();
      if (!created.token) throw new Error('no basket token');
      await store.set(id, created.token, TTL_SECONDS, address);
      return created.token;
    };
    let current = await store.get(id);
    if (!current) {
      if (action !== 'add') return done('empty');
      current = await fresh();
    }
    try {
      await run(anon, current);
    } catch (error) {
      if (!basketGone(error)) throw error;
      await store.delete(id);
      if (action !== 'add') return done('empty');
      await run(anon, await fresh());
    }
    return done(state);
  } catch (error) {
    return done(stateOf(error));
  }
}

/**
 * POST /api/exp-checkout: places the order of this browser's basket (or the signed-in user's) with the address of the
 * form and answers 303 to the payment provider's hosted page. Never a card field: the form has none and the route
 * refuses any field it does not name.
 */
export async function handleCheckoutPost(env: CommerceEnv, request: Request, auth: AuthHandlers | undefined): Promise<Response> {
  const accountFields = ['firstName', 'lastName', 'email', 'street1', 'street2', 'zip', 'place', 'state', 'country', 'comment'] as const;
  const ok = await checked(env, request, ['exp_token', 'expected_total', 'idempotency_key', ...accountFields]);
  if (ok instanceof Response) return ok;
  const { fields, secret } = ok;
  const browserId = browserIdOf(request);
  if (!browserId || !same(fields.get('exp_token') ?? '', basketToken(secret, browserId))) return plain(403, 'Forbidden');
  const { shop: user, cookies } = await userShop(env, request, auth);
  const done = (state: string): Response => back(state, cookies());
  const text = (name: string): string => (fields.get(name) ?? '').trim().slice(0, 200);
  const optional = (name: string): string | null => text(name) || null;
  const account = {
    firstName: text('firstName'),
    lastName: text('lastName'),
    email: text('email'),
    street1: text('street1'),
    street2: optional('street2'),
    zip: text('zip'),
    place: text('place'),
    state: optional('state'),
    country: text('country').toUpperCase(),
    comment: optional('comment'),
  };
  const expectedTotal = text('expected_total');
  const idempotencyKey = text('idempotency_key');
  if (!account.firstName || !account.lastName || !/^[^\s@]+@[^\s@]+$/.test(account.email) || !account.street1 || !account.zip || !account.place || !/^[A-Z]{2}$/.test(account.country)) return done('invalid');
  if (!/^[0-9]{1,12}(\.[0-9]{1,4})?$/.test(expectedTotal) || !/^[A-Za-z0-9_-]{8,128}$/.test(idempotencyKey)) return done('invalid');
  try {
    let result;
    if (user) {
      await mergeInto(user, browserId);
      result = await user.checkout({ account, expectedTotal, idempotencyKey });
    } else {
      const token = await store.get(browserId);
      if (!token) return done('empty');
      try {
        result = await shopOf(env).checkout({ token, account, expectedTotal, idempotencyKey });
      } catch (error) {
        if (basketGone(error)) {
          await store.delete(browserId);
          return done('empty');
        }
        throw error;
      }
      // the basket is an order now: its token is spent
      await store.delete(browserId);
    }
    if (!result.payment) return done('placed');
    // only an https address of the payment hosts (createCommerceClient checked it; anything else is null here)
    if (!result.payment.redirectUrl) return done('payment');
    const headers = new Headers({ Location: result.payment.redirectUrl, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
    for (const c of cookies()) headers.append('Set-Cookie', c);
    return new Response(null, { status: 303, headers });
  } catch (error) {
    return done(stateOf(error));
  }
}
