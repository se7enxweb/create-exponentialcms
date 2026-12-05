// The variables of the shop (--commerce), on the server only: none has the NEXT_PUBLIC_ prefix, so Next.js never puts
// them into the JavaScript the browser downloads.
import 'server-only';
import type { CommerceEnv } from './commerce';

/** The variables the shop reads, from the environment of the server process. */
export function commerceEnv(): CommerceEnv {
  const names = [
    'EXPONENTIAL_URL',
    'EXPONENTIAL_SITEACCESS',
    'APP_URL',
    'COMMERCE_SECRET',
    'AUTH_SECRET',
    'EXPONENTIAL_PRODUCT_CLASSES',
    'EXPONENTIAL_PAYMENT_HOSTS',
    'COMMERCE_LOCALE',
  ] as const;
  return Object.fromEntries(names.map((name) => [name, process.env[name]])) as CommerceEnv;
}
