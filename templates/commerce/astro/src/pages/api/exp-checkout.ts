// The checkout route (--commerce): places the order of this browser's basket and answers 303 to the payment
// provider's hosted page (EXPONENTIAL_PAYMENT_HOSTS). The app never takes card data. Another method: 405.
import type { APIRoute } from 'astro';
import { commerceEnv } from '../../exponential/commerce-env';
import { handleCheckoutPost } from '../../exponential/commerce';
import { optionalAuth } from '../../exponential/session';

export const prerender = false;

export const ALL: APIRoute = async ({ request }) => handleCheckoutPost(commerceEnv(), request, optionalAuth());
