/**
 * The options of the wizard: parsed from the command line, checked, and completed by the prompts. Every prompt has a
 * flag, so CI runs without a terminal.
 */

import { parseArgs } from 'node:util';
import type { SdkSource } from './sdk.js';

/** The frameworks of the templates: two single-page apps on Vite, four full-stack starters. */
export type Framework = 'react' | 'vue' | FullStackFramework;
/** The full-stack starters: server-rendered pages, cache tags, a webhook route, draft previews, codegen. */
export type FullStackFramework = 'next' | 'nuxt' | 'sveltekit' | 'astro';
/** The package managers the next steps and the install use. */
export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun';

/** Every framework, in the order the prompt and the usage list them. */
export const FRAMEWORKS: readonly Framework[] = ['react', 'vue', 'next', 'nuxt', 'sveltekit', 'astro'];

/**
 * Whether a framework is one of the full-stack starters (pages rendered on the server, webhook route, previews).
 *
 * @example
 * ```ts
 * isFullStack('next');  // true
 * isFullStack('react'); // false
 * ```
 */
export function isFullStack(framework: Framework): framework is FullStackFramework {
  return framework === 'next' || framework === 'nuxt' || framework === 'sveltekit' || framework === 'astro';
}

/** What the wizard makes: every value checked. */
export interface ProjectOptions {
  /** The target directory, as given (relative to the working directory or absolute). */
  dir: string;
  /** The package name of the app (from the directory's last part). */
  name: string;
  framework: Framework;
  /** The site's address: http or https, no credentials, no query. */
  url: string;
  /** The siteaccess (empty: the host's default). */
  siteaccess: string;
  codegen: boolean;
  webhooks: boolean;
  aiTools: boolean;
  /**
   * Full-stack starters: Exponential Layouts (a page's zones and blocks) with live edit for signed-in editors
   * (drafts, no reload, a Publish button), and the editor sign-in through the site's web form.
   */
  layouts?: boolean;
  /**
   * Full-stack starters: the sign-in through the site's web form for everyone (an /account page, social sign-in
   * through the site, links to the site's registration, password reset, two-step sign-in and passkey pages), and an
   * optional external OpenID Connect provider.
   */
  auth?: boolean;
  /**
   * Full-stack starters: the forms of the site's pages (feedback and contact forms) through the API contract's feature
   * set forms, posted to a route of this app (CSRF token, Origin, limits, honeypot), never a hidden field.
   */
  forms?: boolean;
  /**
   * Full-stack starters: the live events of the signed-in user (/live), the site's event stream proxied by a route of
   * this app that adds the user's token on the server (never in the browser).
   */
  realtime?: boolean;
  /**
   * Full-stack starters: the shop (prices, a basket, checkout to the payment provider's hosted page) through the
   * kernel's API contract (feature set commerce) with @exponentialcms/commerce; the basket token stays on the server,
   * prices and the customer's discount come from the site and the session, never from a request.
   */
  commerce?: boolean;
  packageManager: PackageManager;
  sdkSource: SdkSource;
  /** Install the dependencies after writing the files. */
  install: boolean;
}

/** The command line as given: what is undefined is asked (or defaulted with --yes). */
export interface ParsedArgs {
  partial: Partial<ProjectOptions>;
  /** The name of the environment variable that holds a signed-in API key (for --codegen). */
  keyEnv: string | undefined;
  /** A file that holds that key. */
  keyFile: string | undefined;
  yes: boolean;
  help: boolean;
  version: boolean;
}

/** A wrong command line: the message is shown with the usage, exit code 2. */
export class UsageError extends Error {
  override name = 'UsageError';
}

/** The defaults of --yes and of the prompts. */
export const DEFAULTS = {
  dir: 'my-exponential-app',
  framework: 'react' as Framework,
  url: 'http://localhost:8080',
  siteaccess: '',
  packageManager: 'npm' as PackageManager,
  sdkSource: 'npm' as SdkSource,
};

const MANAGERS: readonly PackageManager[] = ['npm', 'pnpm', 'yarn', 'bun'];

/**
 * Parses the wizard's command line (after the program name). The key itself is never an argument: `--key-env` names
 * the environment variable that holds it, `--key-file` a file.
 *
 * @example
 * ```ts
 * const args = parseCreateArgs(['my-site', '--framework', 'vue', '--yes']);
 * args.partial.framework; // 'vue'
 * ```
 * @throws UsageError on an unknown flag or a wrong value.
 */
export function parseCreateArgs(argv: readonly string[]): ParsedArgs {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv],
      allowPositionals: true,
      strict: true,
      options: {
        framework: { type: 'string' },
        url: { type: 'string' },
        siteaccess: { type: 'string' },
        'key-env': { type: 'string' },
        'key-file': { type: 'string' },
        key: { type: 'string' },
        codegen: { type: 'boolean' },
        'no-codegen': { type: 'boolean' },
        webhooks: { type: 'boolean' },
        'no-webhooks': { type: 'boolean' },
        'ai-tools': { type: 'boolean' },
        'no-ai-tools': { type: 'boolean' },
        layouts: { type: 'boolean' },
        'no-layouts': { type: 'boolean' },
        auth: { type: 'boolean' },
        'no-auth': { type: 'boolean' },
        forms: { type: 'boolean' },
        'no-forms': { type: 'boolean' },
        realtime: { type: 'boolean' },
        'no-realtime': { type: 'boolean' },
        commerce: { type: 'boolean' },
        'no-commerce': { type: 'boolean' },
        install: { type: 'boolean' },
        'no-install': { type: 'boolean' },
        yes: { type: 'boolean', short: 'y' },
        dir: { type: 'string' },
        'package-manager': { type: 'string' },
        'sdk-source': { type: 'string' },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
      },
    });
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
  const v = parsed.values;
  if (v.key !== undefined) {
    throw new UsageError('--key is not accepted: a key on the command line ends up in the shell history and the process list. Use --key-env NAME or --key-file PATH');
  }
  if (parsed.positionals.length > 1) {
    throw new UsageError(`one directory only, got: ${parsed.positionals.join(' ')}`);
  }
  const positional = parsed.positionals[0];
  if (positional !== undefined && v.dir !== undefined && positional !== v.dir) {
    throw new UsageError('give the directory once: as the argument or as --dir');
  }
  const partial: Partial<ProjectOptions> = {};
  const dir = v.dir ?? positional;
  if (dir !== undefined) partial.dir = checkDir(dir);
  if (v.framework !== undefined) partial.framework = oneOf(v.framework, FRAMEWORKS, '--framework');
  if (v.url !== undefined) partial.url = checkUrl(v.url);
  if (v.siteaccess !== undefined) partial.siteaccess = checkSiteaccess(v.siteaccess);
  if (v['package-manager'] !== undefined) partial.packageManager = oneOf(v['package-manager'], MANAGERS, '--package-manager');
  if (v['sdk-source'] !== undefined) partial.sdkSource = oneOf(v['sdk-source'], ['npm', 'github'] as const, '--sdk-source');
  const flag = (on: boolean | undefined, off: boolean | undefined, name: string): boolean | undefined => {
    if (on && off) throw new UsageError(`--${name} and --no-${name} contradict each other`);
    return on ? true : off ? false : undefined;
  };
  const codegen = flag(v.codegen, v['no-codegen'], 'codegen');
  const webhooks = flag(v.webhooks, v['no-webhooks'], 'webhooks');
  const aiTools = flag(v['ai-tools'], v['no-ai-tools'], 'ai-tools');
  const install = flag(v.install, v['no-install'], 'install');
  const layouts = flag(v.layouts, v['no-layouts'], 'layouts');
  if (codegen !== undefined) partial.codegen = codegen;
  if (webhooks !== undefined) partial.webhooks = webhooks;
  if (aiTools !== undefined) partial.aiTools = aiTools;
  if (install !== undefined) partial.install = install;
  if (layouts !== undefined) partial.layouts = layouts;
  const auth = flag(v.auth, v['no-auth'], 'auth');
  if (auth !== undefined) partial.auth = auth;
  const forms = flag(v.forms, v['no-forms'], 'forms');
  if (forms !== undefined) partial.forms = forms;
  const realtime = flag(v.realtime, v['no-realtime'], 'realtime');
  if (realtime !== undefined) partial.realtime = realtime;
  const commerce = flag(v.commerce, v['no-commerce'], 'commerce');
  if (commerce !== undefined) partial.commerce = commerce;
  if (v['key-env'] !== undefined && !/^[A-Za-z_][A-Za-z0-9_]{0,127}$/.test(v['key-env'])) {
    throw new UsageError(`--key-env takes the NAME of an environment variable (letters, digits, _), not the key: ${JSON.stringify(redact(v['key-env']))}`);
  }
  if (v['key-env'] !== undefined && v['key-file'] !== undefined) {
    throw new UsageError('--key-env and --key-file: give one');
  }
  return {
    partial,
    keyEnv: v['key-env'],
    keyFile: v['key-file'],
    yes: v.yes ?? false,
    help: v.help ?? false,
    version: v.version ?? false,
  };
}

/** Hides what looks like a key in a message. */
export function redact(text: string): string {
  return text.replace(/expk_[A-Za-z0-9_]+/g, 'expk_***');
}

function oneOf<T extends string>(value: string, allowed: readonly T[], flag: string): T {
  if ((allowed as readonly string[]).includes(value)) return value as T;
  throw new UsageError(`${flag} must be one of ${allowed.join(', ')}; got ${JSON.stringify(value)}`);
}

/**
 * Checks the address of a site: http or https, a host, no user name or password, no query or fragment, and none of
 * the characters a shell or a package.json script would read (it is written into the codegen script).
 *
 * @example
 * ```ts
 * checkUrl('https://www.example.com/'); // 'https://www.example.com'
 * ```
 * @throws UsageError when it is not such an address.
 */
export function checkUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new UsageError(`--url is not an address: ${JSON.stringify(value)}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new UsageError('--url must be http:// or https://');
  if (url.username || url.password) throw new UsageError('--url must not carry a user name or password');
  if (url.search || url.hash) throw new UsageError('--url must not have a query or a fragment');
  const text = url.href.replace(/\/+$/, '');
  if (/[^A-Za-z0-9._~:/[\]%@-]/.test(text)) throw new UsageError(`--url has characters that are not allowed: ${JSON.stringify(value)}`);
  return text;
}

/**
 * Checks a siteaccess name (letters, digits, `_` and `-`; empty: the host's default).
 *
 * @example
 * ```ts
 * checkSiteaccess('site'); // 'site'
 * ```
 * @throws UsageError on another character.
 */
export function checkSiteaccess(value: string): string {
  if (value === '' || /^[A-Za-z0-9_-]{1,64}$/.test(value)) return value;
  throw new UsageError(`--siteaccess takes letters, digits, _ and -; got ${JSON.stringify(value)}`);
}

/**
 * Checks the target directory: not empty, no control characters, no part that is `..`, and a last part usable as a
 * package name.
 *
 * @example
 * ```ts
 * checkDir('apps/my-site'); // 'apps/my-site'
 * ```
 * @throws UsageError when it is not safe.
 */
export function checkDir(value: string): string {
  if (value.trim() === '') throw new UsageError('the directory is empty');
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(value)) throw new UsageError('the directory name has control characters');
  if (value.split(/[\\/]+/).includes('..')) throw new UsageError('the directory must not contain ".."');
  packageName(value);
  return value;
}

/**
 * The npm package name of an app from its directory: the last part, lowercased; letters, digits, `.`, `_`, `-`.
 *
 * @example
 * ```ts
 * packageName('apps/My-Site'); // 'my-site'
 * ```
 * @throws UsageError when nothing usable is left.
 */
export function packageName(dir: string): string {
  const last = dir.split(/[\\/]+/).filter((p) => p !== '' && p !== '.').pop() ?? '';
  const name = last.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[._-]+/, '').slice(0, 214);
  if (name === '') throw new UsageError(`the directory ${JSON.stringify(dir)} gives no package name: end it with a name such as my-site`);
  return name;
}

/**
 * Detects the package manager that started the wizard (`npm create`, `pnpm create`, `yarn create`, `bun create`).
 *
 * @example
 * ```ts
 * detectPackageManager('pnpm/9.12.0 npm/? node/v22.12.0 linux x64'); // 'pnpm'
 * ```
 */
export function detectPackageManager(userAgent: string | undefined): PackageManager {
  const name = (userAgent ?? '').split('/')[0];
  return (MANAGERS as readonly string[]).includes(name ?? '') ? (name as PackageManager) : 'npm';
}

/** The usage text. */
export const USAGE = `Usage:
  create-exponentialcms [dir] [options]       an app on Exponential: a React or Vue SPA (Vite), or a
                                              Next.js, Nuxt, SvelteKit or Astro starter
  create-exponentialcms server [options]      Exponential 6 in a container (see: server --help)

Options:
  --framework react|vue|next|nuxt|sveltekit|astro
                               the template (default react). next, nuxt, sveltekit and astro are full-stack
                               starters: server-rendered pages with cache tags, a webhook route
                               (/api/revalidate), draft previews (/api/preview) and the generated types
  --url URL                    the site (default http://localhost:8080)
  --siteaccess NAME            the siteaccess (default: the host's own)
  --dir DIR                    the target directory (or the first argument; default my-exponential-app)
  --codegen / --no-codegen     generate the content types of the site (needs a signed-in key); the full-stack
                               starters always carry the types and run codegen when a key is given
  --key-env NAME               the environment variable that holds that key (never the key itself)
  --key-file PATH              a file that holds that key
  --webhooks                   react, vue: add server/revalidate.ts, a webhook receiver that purges a CDN
                               (the full-stack starters always have their /api/revalidate route)
  --ai-tools                   add ai/tools.ts, the read tools for AI agents
  --layouts                    next, nuxt, sveltekit, astro: render a page's Exponential Layouts (zones,
                               blocks) and add live edit for signed-in editors (/exp-edit: drafts without a
                               reload, a Publish button) with the editor sign-in through the site's web form
  --auth                       next, nuxt, sveltekit, astro: sign-in for everyone through the site's web form
                               (/account, social sign-in through the site, links to the site's register,
                               password reset, two-step sign-in and passkey pages; optional external OIDC)
  --forms                      next, nuxt, sveltekit, astro: the forms of the site's pages (feedback_form) from
                               the API contract, posted to /api/exp-form (CSRF token, Origin check, limits,
                               honeypot); only the fields the site shows, never a hidden one
  --realtime                   next, nuxt, sveltekit, astro: the live events of the signed-in user (/live): the
                               site's event stream through /api/exp-live, the user's token added on the server
  --commerce                   next, nuxt, sveltekit, astro: prices on product pages, a basket (/basket; its
                               token stays on the server) and checkout to the payment provider's hosted page;
                               a customer's own prices from the site and the session, never from a request
  --package-manager npm|pnpm|yarn|bun   (default: the one that started the wizard)
  --sdk-source npm|github      where the @exponentialcms packages come from (default npm;
                               github: pinned commits, until the packages are on npm)
  --install / --no-install     install the dependencies (asked; default no with --yes)
  --yes, -y                    take the defaults, ask nothing
  --help, -h                   this text
  --version, -v                the version

Examples:
  npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework react --url http://localhost:8080 --yes
  npm create exponentialcms@latest my-site -- --framework react --url http://localhost:8080 --yes   (after the npm release)
  npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework vue --codegen --key-env EXPONENTIAL_API_KEY --install
  npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework next --key-env EXPONENTIAL_API_KEY --install
`;
