<script setup lang="ts">
// The price of a product page and its "add to basket" form (--commerce): the list price from this app's /api/exp-price
// (only on pages of the product classes) and a CSRF token bound to the product. A customer's own price (the site's discount rules) is shown in the basket, which is private.
import type { ProductPriceView } from '#shared/exponential/commerce-view';

const props = defineProps<{ classIdentifier: string; contentId: number }>();
const { data: product } = await useFetch<ProductPriceView | null>('/api/exp-price', {
  key: `exp-price:${props.contentId}`,
  query: { class: props.classIdentifier, id: props.contentId },
});
</script>

<template>
  <section v-if="product" class="exp-price" :data-exp-product="product.contentId" :data-exp-price-gross="product.price.grossAmount">
    <p>
      <strong>{{ product.price.gross }}</strong> <small>incl. {{ product.price.vatPercent }} % VAT ({{ product.price.net }} net)</small>
    </p>
    <form method="post" :action="product.action">
      <input type="hidden" name="exp_token" :value="product.token">
      <input type="hidden" name="exp_action" value="add">
      <input type="hidden" name="content_id" :value="product.contentId">
      <label>Quantity <input type="number" name="quantity" min="1" max="999" value="1"></label>
      <button type="submit">Add to basket</button>
    </form>
    <p><small><a :href="product.returnTo">Basket</a>. Business customers see their own prices there.</small></p>
  </section>
</template>
