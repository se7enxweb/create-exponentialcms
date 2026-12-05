// The basket page (--commerce): this browser's basket, or the signed-in user's with the prices of the user's company
// (the site decides them from the session, never from the request). src/proxy.ts sets the basket cookie and refreshes
// the session before the page renders; the page is rendered for every request and never cached (private, no-store).
// Checkout goes to the payment provider's own page: no card field here.
import { Suspense } from 'react';
import { connection } from 'next/server';
import { headers } from 'next/headers';
import { loadBasket } from '../../exponential/commerce';
import { commerceEnv } from '../../exponential/commerce-env';
import { basketStatus } from '../../exponential/commerce-view';
import { optionalAuth } from '../../exponential/session';

async function Basket({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const request = new Request(`${process.env['APP_URL'] ?? 'http://localhost:3000'}/basket`, { headers: await headers() });
  const { view } = await loadBasket(commerceEnv(), request, optionalAuth());
  const query = await searchParams;
  const status = basketStatus({ get: (name) => (typeof query[name] === 'string' ? query[name] : null) });
  return (
    <main data-exp-basket={view.available ? 'available' : 'unavailable'}>
      <h1>Basket</h1>
      {status && (
        <p className={status.error ? 'exp-basket-error' : 'exp-basket-status'} role={status.error ? 'alert' : 'status'} data-exp-basket-status={status.state}>
          {status.message}
        </p>
      )}
      {!view.available && <p>The shop is not available right now.</p>}
      {view.company && (
        <p data-exp-company={view.company.priceList ?? ''}>
          Prices for <strong>{view.company.name}</strong>
          {view.company.priceList ? ` (price list ${view.company.priceList})` : ''}.
        </p>
      )}
      {view.available && view.lines.length === 0 && <p>The basket is empty.</p>}
      {view.lines.length > 0 && view.token && (
        <>
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Unit price</th>
                <th>Quantity</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {view.lines.map((line) => (
                <tr key={line.id} data-exp-line={line.contentId} data-exp-unit-net={line.unit.netAmount} data-exp-unit-gross={line.unit.grossAmount} data-exp-price-source={line.unit.source}>
                  <td>{line.name}</td>
                  <td>
                    {line.unit.gross} <small>({line.unit.net} + {line.unit.vatPercent} % VAT)</small>
                  </td>
                  <td>
                    <form method="post" action={view.basketAction}>
                      <input type="hidden" name="exp_token" value={view.token ?? ''} />
                      <input type="hidden" name="exp_action" value="update" />
                      <input type="hidden" name="item_id" value={line.id} />
                      <input type="number" name="quantity" min={0} max={999} defaultValue={line.quantity} aria-label={`Quantity of ${line.name}`} />
                      <button type="submit">Update</button>
                    </form>
                    <form method="post" action={view.basketAction}>
                      <input type="hidden" name="exp_token" value={view.token ?? ''} />
                      <input type="hidden" name="exp_action" value="remove" />
                      <input type="hidden" name="item_id" value={line.id} />
                      <button type="submit">Remove</button>
                    </form>
                  </td>
                  <td>{line.lineGross}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p data-exp-total={view.expectedTotal ?? ''}>
            Total <strong>{view.totalGross}</strong> (net {view.totalNet}, VAT {view.totalVat})
          </p>
          <form method="post" action={view.checkoutAction} className="exp-checkout">
            <h2>Delivery address</h2>
            <input type="hidden" name="exp_token" value={view.token} />
            <input type="hidden" name="expected_total" value={view.expectedTotal ?? ''} />
            <input type="hidden" name="idempotency_key" value={view.idempotencyKey} />
            <p><label>First name <input name="firstName" autoComplete="given-name" required /></label></p>
            <p><label>Last name <input name="lastName" autoComplete="family-name" required /></label></p>
            <p><label>E-mail <input type="email" name="email" autoComplete="email" required /></label></p>
            <p><label>Street <input name="street1" autoComplete="address-line1" required /></label></p>
            <p><label>Postcode <input name="zip" autoComplete="postal-code" required /></label></p>
            <p><label>Place <input name="place" autoComplete="address-level2" required /></label></p>
            <p><label>Country (two letters) <input name="country" autoComplete="country" pattern="[A-Za-z]{2}" required /></label></p>
            <button type="submit">Continue to payment</button>
            <p><small>You pay on the payment provider&apos;s own page; this site never sees your card.</small></p>
          </form>
        </>
      )}
    </main>
  );
}

export default function BasketPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<main><h1>Basket</h1></main>}>
      <Basket searchParams={searchParams} />
    </Suspense>
  );
}
