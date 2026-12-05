/**
 * The questions of the wizard (readline), for every option the command line left open.
 */

import { createInterface } from 'node:readline/promises';
import type { Readable, Writable } from 'node:stream';
import { checkDir, checkSiteaccess, checkUrl, DEFAULTS, FRAMEWORKS, isFullStack, UsageError, type Framework, type ProjectOptions } from './options.js';

/** Asks one question and returns the answer (the default when the answer is empty). */
export type Ask = (question: string, fallback: string) => Promise<string>;

/**
 * A question asker on a terminal.
 *
 * @example
 * ```ts
 * const { ask, close } = terminalAsk(process.stdin, process.stdout);
 * const name = await ask('Directory', 'my-site');
 * close();
 * ```
 */
export function terminalAsk(input: Readable, output: Writable): { ask: Ask; close: () => void } {
  const rl = createInterface({ input, output });
  return {
    ask: async (question, fallback) => {
      const answer = (await rl.question(`${question}${fallback ? ` (${fallback})` : ''}: `)).trim();
      return answer === '' ? fallback : answer;
    },
    close: () => rl.close(),
  };
}

async function askChecked<T>(ask: Ask, question: string, fallback: string, check: (value: string) => T): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const answer = await ask(question, fallback);
    try {
      return check(answer);
    } catch (error) {
      if (attempt >= 2 || !(error instanceof UsageError)) throw error;
      // asked again with the reason
      await ask(`  ${error.message}. Press Enter to try again`, '');
    }
  }
}

function yesNo(value: string): boolean {
  if (/^(y|yes)$/i.test(value)) return true;
  if (/^(n|no)$/i.test(value)) return false;
  throw new UsageError('answer y or n');
}

/**
 * Asks for every option not given on the command line.
 *
 * @example
 * ```ts
 * const answers = await askMissing({ framework: 'vue' }, ask); // asks the directory, the site ...
 * ```
 */
export async function askMissing(partial: Partial<ProjectOptions>, ask: Ask): Promise<Partial<ProjectOptions>> {
  const out: Partial<ProjectOptions> = { ...partial };
  out.dir ??= await askChecked(ask, 'Directory', DEFAULTS.dir, checkDir);
  out.framework ??= await askChecked(ask, `Framework: ${FRAMEWORKS.join(', ')} (next, nuxt, sveltekit, astro: full-stack starters)`, DEFAULTS.framework, (v): Framework => {
    const found = FRAMEWORKS.find((f) => f === v);
    if (found) return found;
    throw new UsageError(`answer ${FRAMEWORKS.join(', ')}`);
  });
  const fullStack = isFullStack(out.framework);
  out.url ??= await askChecked(ask, 'Address of the Exponential site', DEFAULTS.url, checkUrl);
  out.siteaccess ??= await askChecked(ask, 'Siteaccess (empty: the host\'s own)', DEFAULTS.siteaccess, checkSiteaccess);
  out.codegen ??= await askChecked(
    ask,
    fullStack
      ? 'Generate the TypeScript types of the content classes now (needs a signed-in key; else a placeholder)? y/n'
      : 'Generate TypeScript types of the content classes (needs a signed-in key)? y/n',
    fullStack ? 'y' : 'n',
    yesNo,
  );
  // the full-stack starters always have their webhook route
  if (!fullStack) out.webhooks ??= await askChecked(ask, 'Add a webhook receiver that purges a CDN? y/n', 'n', yesNo);
  out.aiTools ??= await askChecked(ask, 'Add the read tools for AI agents? y/n', 'n', yesNo);
  if (fullStack) out.layouts ??= await askChecked(ask, 'Add Exponential Layouts with live edit for signed-in editors? y/n', 'n', yesNo);
  if (fullStack) out.auth ??= await askChecked(ask, 'Add sign-in and an account page (through the site\'s own web form)? y/n', 'n', yesNo);
  if (fullStack) out.forms ??= await askChecked(ask, 'Add the forms of the site\'s pages (feedback and contact forms)? y/n', 'n', yesNo);
  if (fullStack) out.realtime ??= await askChecked(ask, 'Add live events for signed-in users (the site\'s event stream)? y/n', 'n', yesNo);
  if (fullStack) out.commerce ??= await askChecked(ask, 'Add a shop (prices, a basket, checkout on the payment provider\'s page)? y/n', 'n', yesNo);
  out.install ??= await askChecked(ask, 'Install the dependencies now? y/n', 'y', yesNo);
  return out;
}
