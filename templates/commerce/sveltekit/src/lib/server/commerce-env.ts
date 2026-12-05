// The variables of the shop (--commerce), from $app/env/private: code that runs in the browser cannot import them.
import { APP_URL, AUTH_SECRET, COMMERCE_LOCALE, COMMERCE_SECRET, EXPONENTIAL_PAYMENT_HOSTS, EXPONENTIAL_PRODUCT_CLASSES, EXPONENTIAL_SITEACCESS, EXPONENTIAL_URL } from '$app/env/private';
import type { CommerceEnv } from './commerce';

/** The variables the shop reads. */
export function commerceEnv(): CommerceEnv {
  return { EXPONENTIAL_URL, EXPONENTIAL_SITEACCESS, APP_URL, COMMERCE_SECRET, AUTH_SECRET, EXPONENTIAL_PRODUCT_CLASSES, EXPONENTIAL_PAYMENT_HOSTS, COMMERCE_LOCALE };
}
