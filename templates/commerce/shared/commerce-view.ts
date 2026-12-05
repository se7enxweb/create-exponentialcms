// What the shop views render (--commerce): a product's price, the basket and the status of the last change, as the
// server prepared them. No import and no secret: this module runs in the browser too. The basket token is never
// here; the forms carry only a CSRF token, and no form ever asks for card data (payment happens on the payment
// provider's own page).

/** A price as a view shows it: amounts already formatted, and exact decimals for data attributes. */
export interface RenderedPrice {
  currency: string;
  gross: string;
  net: string;
  /** Exact decimal amounts (19.99), e.g. for data attributes. */
  grossAmount: string;
  netAmount: string;
  vatPercent: number;
  /** Where the price came from: PRICE (the API contract), MULTI_PRICE, PRICE_LIST (a customer's price list), QUOTE. */
  source: string;
  priceList: string | null;
}

/** The price of a product page and its "add to basket" form. */
export interface ProductPriceView {
  contentId: number;
  price: RenderedPrice;
  /** The form: posts to `action` with these hidden fields. */
  action: string;
  token: string;
  returnTo: string;
}

/** A line of the basket. */
export interface BasketLineView {
  id: number;
  contentId: number;
  name: string;
  quantity: number;
  unit: RenderedPrice;
  lineGross: string;
}

/** The basket page. */
export interface BasketView {
  /** The shop is configured here and the site answers its API (else the page says so and shows no form). */
  available: boolean;
  signedIn: boolean;
  /** The customer group of a signed-in business customer: the site's company of the session's user. */
  company: { name: string; priceList: string | null } | null;
  lines: BasketLineView[];
  currency: string | null;
  totalNet: string | null;
  totalVat: string | null;
  totalGross: string | null;
  /** The total the customer sees, sent back with the checkout and compared there (never used as a price). */
  expectedTotal: string | null;
  /** The CSRF token of this browser's basket forms (null: none can be sent from this page). */
  token: string | null;
  /** One key per checkout attempt: a double click places one order. */
  idempotencyKey: string;
  basketAction: string;
  checkoutAction: string;
}

/** The status of the last change, from the query of the basket page: fixed messages, never a value. */
export interface BasketStatus {
  state: string;
  message: string;
  error: boolean;
}

const MESSAGES: Readonly<Record<string, [string, boolean]>> = {
  added: ['The product is in the basket.', false],
  updated: ['The basket was updated.', false],
  removed: ['The product was removed.', false],
  placed: ['The order was placed. It waits for approval or an invoice; no payment is needed here.', false],
  price_changed: ['A price changed since you saw the basket: please check the new total.', true],
  invalid: ['Please check the address and the quantities.', true],
  empty: ['The basket is empty.', true],
  limited: ['Too many baskets from your address: please try again in a minute.', true],
  payment: ['The payment step could not be started: please try again later.', true],
  running: ['A checkout of this basket is waiting for its payment: finish it on the payment page, or try again later.', true],
  error: ['The shop did not answer: please try again later.', true],
};

/** The status of `?exp_basket=<state>`, or null. */
export function basketStatus(query: { get(name: string): string | null }): BasketStatus | null {
  const state = query.get('exp_basket');
  if (!state) return null;
  const known = MESSAGES[state];
  if (!known) return null;
  return { state, message: known[0], error: known[1] };
}
