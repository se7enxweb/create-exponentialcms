// The variables of the forms (--forms), on the server only (Nitro never bundles server/ into the browser).
import type { FormsEnv } from './forms';

/** The variables the forms read, from the environment of the server process. */
export function formsEnv(): FormsEnv {
  return process.env;
}
