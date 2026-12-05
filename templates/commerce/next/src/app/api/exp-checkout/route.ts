// The checkout route (--commerce): places the order of this browser's basket and answers 303 to the payment
// provider's hosted page (EXPONENTIAL_PAYMENT_HOSTS). The app never takes card data.
import { commerceEnv } from '../../../exponential/commerce-env';
import { handleCheckoutPost } from '../../../exponential/commerce';
import { optionalAuth } from '../../../exponential/session';

export async function POST(request: Request): Promise<Response> {
  return handleCheckoutPost(commerceEnv(), request, optionalAuth());
}
// No other method: Next.js answers 405 to them.
