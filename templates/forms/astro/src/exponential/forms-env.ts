// The variables of the forms (--forms), from astro:env/server: code that runs in the browser cannot import them.
import { APP_URL, EXPONENTIAL_FORM_CLASSES, EXPONENTIAL_HIDDEN_FIELDS, EXPONENTIAL_READ_KEY, EXPONENTIAL_SITEACCESS, EXPONENTIAL_URL, FORMS_RATE_LIMIT, FORMS_RATE_WINDOW, FORMS_SECRET } from 'astro:env/server';
// @exp-if session
import { AUTH_SECRET } from 'astro:env/server';
// @exp-endif
import type { FormsEnv } from './forms';

/** The variables the forms read. */
export function formsEnv(): FormsEnv {
  return {
    EXPONENTIAL_URL,
    EXPONENTIAL_SITEACCESS,
    EXPONENTIAL_READ_KEY,
    APP_URL,
    FORMS_SECRET,
    // @exp-if session
    AUTH_SECRET,
    // @exp-endif
    EXPONENTIAL_FORM_CLASSES,
    EXPONENTIAL_HIDDEN_FIELDS,
    FORMS_RATE_LIMIT,
    FORMS_RATE_WINDOW,
  };
}
