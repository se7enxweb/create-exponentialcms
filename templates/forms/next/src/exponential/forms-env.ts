// The variables of the forms (--forms), on the server only: none has the NEXT_PUBLIC_ prefix, so Next.js never puts
// them into the JavaScript the browser downloads.
import 'server-only';
import type { FormsEnv } from './forms';

/** The variables the forms read, from the environment of the server process. */
export function formsEnv(): FormsEnv {
  return process.env;
}
