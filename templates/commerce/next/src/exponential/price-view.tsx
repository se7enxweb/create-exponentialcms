// The price of a product page and its "add to basket" form (--commerce), a server component cached with the page:
// the list price (anonymous) and a CSRF token bound to the product, never to a visitor. A customer's own price (a
// company's price list) is shown in the basket, which is private.
import { priceForPage } from './commerce';
import { commerceEnv } from './commerce-env';
import type { Page } from './content';

export async function ExpPrice({ page }: { page: Page }) {
  const product = await priceForPage(commerceEnv(), page.classIdentifier, page.id);
  if (!product) return null;
  const { price } = product;
  return (
    <section className="exp-price" data-exp-product={product.contentId} data-exp-price-gross={price.grossAmount}>
      <p>
        <strong>{price.gross}</strong> <small>incl. {price.vatPercent} % VAT ({price.net} net)</small>
      </p>
      <form method="post" action={product.action}>
        <input type="hidden" name="exp_token" value={product.token} />
        <input type="hidden" name="exp_action" value="add" />
        <input type="hidden" name="content_id" value={product.contentId} />
        <label>
          Quantity <input type="number" name="quantity" min={1} max={999} defaultValue={1} />
        </label>
        <button type="submit">Add to basket</button>
      </form>
      <p>
        <small>
          <a href={product.returnTo}>Basket</a>. Business customers see their own prices there.
        </small>
      </p>
    </section>
  );
}
