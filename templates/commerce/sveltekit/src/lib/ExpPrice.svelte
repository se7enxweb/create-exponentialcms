<script lang="ts">
  // The price of a product page and its "add to basket" form (--commerce), prepared on the server by +page.server.ts:
  // the list price (anonymous) and a CSRF token bound to the product. A customer's own price (the site's discount rules)
  // is shown in the basket, which is private.
  import type { ProductPriceView } from './exponential/commerce-view';

  let { product }: { product: ProductPriceView } = $props();
</script>

<section class="exp-price" data-exp-product={product.contentId} data-exp-price-gross={product.price.grossAmount}>
  <p>
    <strong>{product.price.gross}</strong> <small>incl. {product.price.vatPercent} % VAT ({product.price.net} net)</small>
  </p>
  <form method="post" action={product.action}>
    <input type="hidden" name="exp_token" value={product.token} />
    <input type="hidden" name="exp_action" value="add" />
    <input type="hidden" name="content_id" value={product.contentId} />
    <label>Quantity <input type="number" name="quantity" min="1" max="999" value="1" /></label>
    <button type="submit">Add to basket</button>
  </form>
  <p><small><a href={product.returnTo}>Basket</a>. Business customers see their own prices there.</small></p>
</section>
