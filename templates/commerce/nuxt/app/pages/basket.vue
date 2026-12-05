<script setup lang="ts">
// The basket page (--commerce): this browser's basket, or the signed-in user's with the prices of the user's company
// (the site decides them from the session, never from the request). Private, never cached. Checkout goes to the
// payment provider's own page: no card field here.
import { basketStatus, type BasketView } from '#shared/exponential/commerce-view';

const { data: view } = await useFetch<BasketView>('/api/exp-basket-view', { headers: useRequestHeaders(['cookie']) });
const route = useRoute();
const status = computed(() => basketStatus({ get: (name) => (typeof route.query[name] === 'string' ? route.query[name] : null) }));
useHead({ title: 'Basket' });
</script>

<template>
  <main v-if="view" :data-exp-basket="view.available ? 'available' : 'unavailable'">
    <h1>Basket</h1>
    <p v-if="status" :class="status.error ? 'exp-basket-error' : 'exp-basket-status'" :role="status.error ? 'alert' : 'status'" :data-exp-basket-status="status.state">
      {{ status.message }}
    </p>
    <p v-if="!view.available">The shop is not available right now.</p>
    <p v-if="view.company" :data-exp-company="view.company.priceList ?? ''">
      Prices for <strong>{{ view.company.name }}</strong><template v-if="view.company.priceList"> (price list {{ view.company.priceList }})</template>.
    </p>
    <p v-if="view.available && view.lines.length === 0">The basket is empty.</p>
    <template v-if="view.lines.length > 0 && view.token">
      <table>
        <thead>
          <tr><th>Product</th><th>Unit price</th><th>Quantity</th><th>Total</th></tr>
        </thead>
        <tbody>
          <tr v-for="line in view.lines" :key="line.id" :data-exp-line="line.contentId" :data-exp-unit-net="line.unit.netAmount" :data-exp-unit-gross="line.unit.grossAmount" :data-exp-price-source="line.unit.source">
            <td>{{ line.name }}</td>
            <td>{{ line.unit.gross }} <small>({{ line.unit.net }} + {{ line.unit.vatPercent }} % VAT)</small></td>
            <td>
              <form method="post" :action="view.basketAction">
                <input type="hidden" name="exp_token" :value="view.token">
                <input type="hidden" name="exp_action" value="update">
                <input type="hidden" name="item_id" :value="line.id">
                <input type="number" name="quantity" min="0" max="999" :value="line.quantity" :aria-label="`Quantity of ${line.name}`">
                <button type="submit">Update</button>
              </form>
              <form method="post" :action="view.basketAction">
                <input type="hidden" name="exp_token" :value="view.token">
                <input type="hidden" name="exp_action" value="remove">
                <input type="hidden" name="item_id" :value="line.id">
                <button type="submit">Remove</button>
              </form>
            </td>
            <td>{{ line.lineGross }}</td>
          </tr>
        </tbody>
      </table>
      <p :data-exp-total="view.expectedTotal ?? ''">Total <strong>{{ view.totalGross }}</strong> (net {{ view.totalNet }}, VAT {{ view.totalVat }})</p>
      <form method="post" :action="view.checkoutAction" class="exp-checkout">
        <h2>Delivery address</h2>
        <input type="hidden" name="exp_token" :value="view.token">
        <input type="hidden" name="expected_total" :value="view.expectedTotal ?? ''">
        <input type="hidden" name="idempotency_key" :value="view.idempotencyKey">
        <p><label>First name <input name="firstName" autocomplete="given-name" required></label></p>
        <p><label>Last name <input name="lastName" autocomplete="family-name" required></label></p>
        <p><label>E-mail <input type="email" name="email" autocomplete="email" required></label></p>
        <p><label>Street <input name="street1" autocomplete="address-line1" required></label></p>
        <p><label>Postcode <input name="zip" autocomplete="postal-code" required></label></p>
        <p><label>Place <input name="place" autocomplete="address-level2" required></label></p>
        <p><label>Country (two letters) <input name="country" autocomplete="country" pattern="[A-Za-z]{2}" required></label></p>
        <button type="submit">Continue to payment</button>
        <p><small>You pay on the payment provider's own page; this site never sees your card.</small></p>
      </form>
    </template>
  </main>
</template>
