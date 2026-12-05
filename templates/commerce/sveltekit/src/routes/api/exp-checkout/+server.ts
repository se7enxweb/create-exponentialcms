// The checkout route (--commerce): places the order of this browser's basket and answers 303 to the payment
// provider's hosted page (EXPONENTIAL_PAYMENT_HOSTS). The app never takes card data. Another method: 405.
import { commerceEnv } from '../../../lib/server/commerce-env';
import { handleCheckoutPost } from '../../../lib/server/commerce';
import { optionalAuth } from '../../../lib/server/session';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => handleCheckoutPost(commerceEnv(), request, optionalAuth());

export const fallback: RequestHandler = async ({ request }) => handleCheckoutPost(commerceEnv(), request, optionalAuth());
