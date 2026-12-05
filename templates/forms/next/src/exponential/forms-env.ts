// The variables of the forms (--forms), on the server only: none has the NEXT_PUBLIC_ prefix, so Next.js never puts
// them into the JavaScript the browser downloads.
import 'server-only';
import type { FormsEnv } from './forms';

/** The variables the forms read, from the environment of the server process. */
export function formsEnv(): FormsEnv {
  const names = [
    'EXPONENTIAL_URL',
    'EXPONENTIAL_SITEACCESS',
    'EXPONENTIAL_READ_KEY',
    'APP_URL',
    'FORMS_SECRET',
    'AUTH_SECRET',
    'EXPONENTIAL_FORM_CLASSES',
    'EXPONENTIAL_HIDDEN_FIELDS',
    'FORMS_RATE_LIMIT',
    'FORMS_RATE_WINDOW',
  ] as const;
  return Object.fromEntries(names.map((name) => [name, process.env[name]])) as FormsEnv;
}
