/**
 * The full-stack starters: `next` (Next.js App Router), `nuxt`, `sveltekit` and `astro`. Each renders its pages on
 * the server from a typed query, caches them by Exponential's cache tags, drops them from `/api/revalidate` on a
 * signed webhook, shows drafts through `/api/preview`, and carries the generated types of the site. Pure: the static
 * files come from src/generated/starter-files.ts (embedded from templates/), the rest is made from the options here.
 */

import { STARTER_FILES, type StarterGroup } from './generated/starter-files.js';
import { FULL_STACK_TYPESCRIPT, sdkSpec, TOOL_VERSIONS, type SdkPackage } from './sdk.js';
import { apiClientFile, CODEGEN_API_SCRIPT, CODEGEN_API_SCRIPT_FILE, codegenApiReadme, codegenApiScript } from './codegen-api.js';
import type { FullStackFramework, PackageManager, ProjectOptions } from './options.js';

/** One file of a new app: a path relative to the app's directory (always `/`), and its text. */
interface File {
  path: string;
  content: string;
}

/** The options a starter reads. */
export type StarterOptions = Omit<ProjectOptions, 'dir' | 'install' | 'framework'> & { framework: FullStackFramework };

/** What differs between the starters. */
export interface StarterSpec {
  /** The framework's name, for messages and the README. */
  title: string;
  /** The directory of content.ts (the page query) and, but for nuxt, of the generated types. */
  contentDir: string;
  /** Where `npm run codegen` writes the generated types. */
  typesFile: string;
  /** The file the scaffolder writes the site's address to (the framework's development server reads it). */
  envFile: '.env.local' | '.env';
  /** The address of the development server. */
  devUrl: string;
  /** The files of the app that run on the server only (the only ones that may read a server variable). */
  serverOnly: RegExp;
  /** --layouts, --auth, --forms: where the server modules (sign-in, write proxy, account, forms) and the browser modules (live edit) go. */
  layoutsDirs: { server: string; browser: string };
}

/** The facts of each starter. */
export const STARTERS: Readonly<Record<FullStackFramework, StarterSpec>> = {
  next: {
    title: 'Next.js',
    contentDir: 'src/exponential',
    typesFile: 'src/exponential/types.ts',
    envFile: '.env.local',
    devUrl: 'http://localhost:3000',
    serverOnly: /^(src\/exponential\/(client|editor|editor-auth|edit-proxy|session|account|forms|forms-env|live|live-proxy|commerce|commerce-env)\.ts|src\/proxy\.ts|src\/app\/.*\/route\.ts|src\/app\/.*page\.tsx|ai\/tools\.ts|scripts\/codegen-api\.mjs)$/,
    layoutsDirs: { server: 'src/exponential', browser: 'src/exponential' },
  },
  nuxt: {
    title: 'Nuxt',
    contentDir: 'server/exponential',
    typesFile: 'shared/exponential/types.ts',
    envFile: '.env',
    devUrl: 'http://localhost:3000',
    serverOnly: /^(server\/.*|ai\/tools\.ts|scripts\/codegen-api\.mjs)$/,
    layoutsDirs: { server: 'server/exponential', browser: 'app/exponential' },
  },
  sveltekit: {
    title: 'SvelteKit',
    contentDir: 'src/lib/exponential',
    typesFile: 'src/lib/exponential/types.ts',
    envFile: '.env.local',
    devUrl: 'http://localhost:5173',
    serverOnly: /^(src\/env\.ts|src\/lib\/exponential\/client\.ts|src\/routes\/.*\+(server|page\.server)\.ts|src\/hooks\.server\.ts|src\/lib\/server\/.*|ai\/tools\.ts|scripts\/codegen-api\.mjs)$/,
    layoutsDirs: { server: 'src/lib/server', browser: 'src/lib/exponential' },
  },
  astro: {
    title: 'Astro',
    contentDir: 'src/exponential',
    typesFile: 'src/exponential/types.ts',
    envFile: '.env.local',
    devUrl: 'http://localhost:4321',
    serverOnly: /^(astro\.config\.mjs|src\/exponential\/client\.ts|src\/content\.config\.ts|src\/pages\/.*|src\/components\/.*\.astro|src\/exponential\/(editor|editor-auth|edit-proxy|session|account|forms|forms-env|live|live-proxy|commerce|commerce-env)\.ts|src\/middleware\.ts|ai\/tools\.ts|scripts\/codegen-api\.mjs)$/,
    layoutsDirs: { server: 'src/exponential', browser: 'src/exponential' },
  },
};

/**
 * The codegen command of a starter's package.json (URL and siteaccess are checked: no shell characters).
 *
 * @example
 * ```ts
 * starterCodegenCommand({ framework: 'next', url: 'https://www.example.com', siteaccess: '' });
 * // 'exponential-codegen --url https://www.example.com --out src/exponential/types.ts'
 * ```
 */
export function starterCodegenCommand(o: Pick<StarterOptions, 'framework' | 'url' | 'siteaccess'>): string {
  return `exponential-codegen --url ${o.url}${o.siteaccess ? ` --siteaccess ${o.siteaccess}` : ''} --out ${STARTERS[o.framework].typesFile}`;
}

/**
 * Renders a full-stack starter: every file, in no particular order (renderProject sorts them).
 *
 * @example
 * ```ts
 * const files = renderStarter({ name: 'my-site', framework: 'next', url: 'http://localhost:8080', siteaccess: 'site',
 *   codegen: true, webhooks: true, aiTools: false, packageManager: 'npm', sdkSource: 'npm' }, aiToolsFile);
 * ```
 */
export function renderStarter(o: StarterOptions, aiTools: string): File[] {
  const spec = STARTERS[o.framework];
  const files: File[] = Object.entries(STARTER_FILES[o.framework]).map(([path, content]) => ({ path, content }));
  const typesImport = o.framework === 'nuxt' ? '../../shared/exponential/types' : './types';
  files.push(
    { path: `${spec.contentDir}/content.ts`, content: sharedFile('content.ts').replace("from './types';", `from '${typesImport}';`) },
    { path: spec.typesFile, content: sharedFile('types.ts') },
    { path: 'package.json', content: packageJson(o) },
    { path: '.gitignore', content: GITIGNORE },
    { path: '.env.example', content: envExample(o) },
    { path: spec.envFile, content: envLocal(o) },
    { path: 'README.md', content: readme(o) },
    { path: CODEGEN_API_SCRIPT_FILE, content: codegenApiScript(o.url, apiClientFile(spec.contentDir)) },
  );
  if (o.aiTools) {
    files.push({ path: 'ai/tools.ts', content: aiTools }, { path: 'tsconfig.ai.json', content: TSCONFIG_AI });
  }
  if (o.layouts || o.auth || o.realtime || o.commerce) overlay(files, sessionFiles(o.framework));
  if (o.layouts) overlay(files, layoutsFiles(o.framework));
  if (o.auth) overlay(files, authFiles(o.framework));
  if (o.forms) overlay(files, formsFiles(o.framework));
  if (o.realtime) overlay(files, realtimeFiles(o.framework));
  if (o.commerce) overlay(files, commerceFiles(o.framework));
  const flags: Readonly<Record<string, boolean>> = {
    layouts: o.layouts === true,
    auth: o.auth === true,
    forms: o.forms === true,
    realtime: o.realtime === true,
    commerce: o.commerce === true,
    // the sign-in files are there (--layouts, --auth, --realtime or --commerce)
    session: o.layouts === true || o.auth === true || o.realtime === true || o.commerce === true,
  };
  return files.map((f) => ({ path: f.path, content: optionBlocks(f.content, flags, f.path) }));
}

const BLOCK_IF = /^\s*(?:\/\/|<!--|\{\/\*)\s*@exp-if (\w+)\b.*$/;
const BLOCK_END = /^\s*(?:\/\/|<!--|\{\/\*)\s*@exp-endif\b.*$/;

/**
 * Keeps the lines between an `@exp-if <option>` and its `@exp-endif` comment only when that option is on, and drops the
 * marker lines (files shared by --layouts and --auth carry the parts of each). Blocks do not nest.
 *
 * @example
 * ```ts
 * optionBlocks('a\n// @exp-if auth\nb\n// @exp-endif\nc\n', { auth: false }, 'x.ts'); // 'a\nc\n'
 * ```
 */
export function optionBlocks(text: string, flags: Readonly<Record<string, boolean>>, path: string): string {
  if (!text.includes('@exp-')) return text;
  const out: string[] = [];
  let keep = true;
  let open: string | undefined;
  for (const line of text.split('\n')) {
    const start = BLOCK_IF.exec(line);
    if (start) {
      if (open !== undefined) throw new Error(`${path}: @exp-if ${start[1]} inside @exp-if ${open}`);
      const name = start[1] ?? '';
      if (!(name in flags)) throw new Error(`${path}: @exp-if of an unknown option ${name}`);
      open = name;
      keep = flags[name] === true;
      continue;
    }
    if (BLOCK_END.test(line)) {
      if (open === undefined) throw new Error(`${path}: @exp-endif without @exp-if`);
      open = undefined;
      keep = true;
      continue;
    }
    if (keep) out.push(line);
  }
  if (open !== undefined) throw new Error(`${path}: @exp-if ${open} is not closed`);
  return out.join('\n');
}

/** The sign-in, added once when --layouts or --auth is on: its settings in the server directory, then the framework's files. */
function sessionFiles(framework: FullStackFramework): File[] {
  const { server } = STARTERS[framework].layoutsDirs;
  return [
    { path: `${server}/editor-auth.ts`, content: group('session-shared', 'editor-auth.ts') },
    ...Object.entries(STARTER_FILES[`session-${framework}`]).map(([path, content]) => ({ path, content })),
  ];
}

/** The files --auth adds: the account module in the server directory, then the framework's account page. */
function authFiles(framework: FullStackFramework): File[] {
  const { server } = STARTERS[framework].layoutsDirs;
  return [
    { path: `${server}/account.ts`, content: group('auth-shared', 'account.ts') },
    ...Object.entries(STARTER_FILES[`auth-${framework}`]).map(([path, content]) => ({ path, content })),
  ];
}

/** Where --forms puts form-view.ts (the types and the status of a form, also used in the browser). */
function formViewDir(framework: FullStackFramework): string {
  return framework === 'nuxt' ? 'shared/exponential' : STARTERS[framework].layoutsDirs.browser;
}

/** The relative import path from a file in directory `from` to the module `to` (both relative to the app, `/`). */
function importPath(from: string, to: string): string {
  const a = from.split('/').filter(Boolean);
  const b = to.split('/').filter(Boolean);
  let common = 0;
  while (common < a.length && common < b.length - 1 && a[common] === b[common]) common++;
  const up = a.length - common;
  return `${up === 0 ? './' : '../'.repeat(up)}${b.slice(common).join('/')}`;
}

/**
 * The files --forms adds: the forms module in the server directory (it imports form-view.ts where the framework's
 * browser code finds it), form-view.ts, then the framework's route, environment and form view.
 */
function formsFiles(framework: FullStackFramework): File[] {
  const { server } = STARTERS[framework].layoutsDirs;
  const view = formViewDir(framework);
  return [
    { path: `${server}/forms.ts`, content: group('forms-shared', 'forms.ts').replace("from './form-view';", `from '${importPath(server, `${view}/form-view`)}';`) },
    { path: `${view}/form-view.ts`, content: group('forms-shared', 'form-view.ts') },
    ...Object.entries(STARTER_FILES[`forms-${framework}`]).map(([path, content]) => ({ path, content })),
  ];
}

/**
 * The files --commerce adds: the shop module in the server directory (it imports commerce-view.ts where the
 * framework's browser code finds it), commerce-view.ts, then the framework's routes, price view and basket page.
 */
function commerceFiles(framework: FullStackFramework): File[] {
  const { server } = STARTERS[framework].layoutsDirs;
  const view = formViewDir(framework);
  return [
    { path: `${server}/commerce.ts`, content: group('commerce-shared', 'commerce.ts').replace("from './commerce-view';", `from '${importPath(server, `${view}/commerce-view`)}';`) },
    { path: `${view}/commerce-view.ts`, content: group('commerce-shared', 'commerce-view.ts') },
    ...Object.entries(STARTER_FILES[`commerce-${framework}`]).map(([path, content]) => ({ path, content })),
  ];
}

/**
 * The files --realtime adds: the stream proxy in the server directory (the user's token added there), the feed in the
 * browser directory, then the framework's route, server module and page.
 */
function realtimeFiles(framework: FullStackFramework): File[] {
  const { server, browser } = STARTERS[framework].layoutsDirs;
  return [
    { path: `${server}/live-proxy.ts`, content: group('realtime-shared', 'live-proxy.ts') },
    { path: `${browser}/live-feed.ts`, content: group('realtime-shared', 'live-feed.ts') },
    ...Object.entries(STARTER_FILES[`realtime-${framework}`]).map(([path, content]) => ({ path, content })),
  ];
}

/** The files --layouts adds: the shared modules in the framework's directories, then its own files (replacing). */
function layoutsFiles(framework: FullStackFramework): File[] {
  const { server, browser } = STARTERS[framework].layoutsDirs;
  const shared = (name: string): string => group('layouts-shared', name);
  const files: File[] = [
    { path: `${browser}/layout.ts`, content: shared('layout.ts') },
    { path: `${browser}/live-edit.ts`, content: shared('live-edit.ts') },
    { path: `${server}/edit-proxy.ts`, content: shared('edit-proxy.ts') },
  ];
  if (server !== browser) files.push({ path: `${server}/layout.ts`, content: shared('layout.ts') });
  files.push(...Object.entries(STARTER_FILES[`layouts-${framework}`]).map(([path, content]) => ({ path, content })));
  return files;
}

/** Adds files, replacing a file of the same path. */
function overlay(files: File[], extra: File[]): void {
  for (const f of extra) {
    const at = files.findIndex((x) => x.path === f.path);
    if (at >= 0) files[at] = f;
    else files.push(f);
  }
}

function group(name: StarterGroup, file: string): string {
  const text = STARTER_FILES[name][file];
  if (text === undefined) throw new Error(`templates/${name.replace('-', '/')}/${file} is missing`);
  return text;
}

function sharedFile(name: string): string {
  return group('shared', name);
}

function packageJson(o: StarterOptions): string {
  const sdk = (name: SdkPackage): [string, string] => [`@exponentialcms/${name}`, sdkSpec(name, o.sdkSource)];
  const v = TOOL_VERSIONS;
  const dependencies: [string, string][] = [sdk('client'), sdk('richtext'), sdk(o.framework)];
  const devDependencies: [string, string][] = [sdk('codegen'), sdk('datatypes'), sdk('api'), ['typescript', FULL_STACK_TYPESCRIPT], ['@types/node', v['@types/node']]];
  let scripts: [string, string][];
  let engine: string;
  switch (o.framework) {
    case 'next':
      dependencies.push(['next', v.next], ['react', v.react], ['react-dom', v['react-dom']], ['server-only', v['server-only']], sdk('react'));
      devDependencies.push(['@types/react', v['@types/react']], ['@types/react-dom', v['@types/react-dom']]);
      scripts = [['dev', 'next dev'], ['build', 'next build'], ['start', 'next start'], ['typecheck', 'next typegen && tsc --noEmit']];
      engine = '>=22.0.0';
      break;
    case 'nuxt':
      dependencies.push(['nuxt', v.nuxt], ['vue', v.vue], ['vue-router', v['vue-router']]);
      devDependencies.push(['vue-tsc', v['vue-tsc']]);
      scripts = [
        ['dev', 'nuxt dev'],
        ['build', 'nuxt build'],
        ['start', 'node --env-file-if-exists=.env .output/server/index.mjs'],
        ['typecheck', 'nuxt typecheck'],
        ['postinstall', 'nuxt prepare'],
      ];
      engine = '^22.22.3 || ^24.15.0 || >=26.0.0';
      break;
    case 'sveltekit':
      devDependencies.push(
        ['@sveltejs/adapter-node', v['@sveltejs/adapter-node']],
        ['@sveltejs/kit', v['@sveltejs/kit']],
        ['@sveltejs/vite-plugin-svelte', v['@sveltejs/vite-plugin-svelte']],
        ['svelte', v.svelte],
        ['svelte-check', v['svelte-check']],
        ['vite', v.vite],
      );
      scripts = [
        ['dev', 'vite dev'],
        ['build', 'vite build'],
        ['start', 'node --env-file-if-exists=.env.local build'],
        ['typecheck', 'svelte-kit sync && svelte-check --tsconfig ./tsconfig.json --fail-on-warnings'],
      ];
      engine = '>=22.17.0';
      break;
    case 'astro':
      dependencies.push(['astro', v.astro], ['@astrojs/node', v['@astrojs/node']]);
      devDependencies.push(['@astrojs/check', v['@astrojs/check']]);
      scripts = [
        ['dev', 'astro dev'],
        ['build', 'astro build'],
        ['start', 'node --env-file-if-exists=.env.local ./dist/server/entry.mjs'],
        ['typecheck', 'astro check'],
      ];
      engine = '>=22.23.4';
      break;
  }
  if (o.layouts || o.auth || o.realtime || o.commerce) dependencies.push(sdk('auth'));
  if (o.realtime) dependencies.push(sdk('realtime'));
  if (o.commerce) dependencies.push(sdk('commerce'));
  if (o.layouts) dependencies.push(sdk('layouts'), sdk('write'), sdk('query'));
  if (o.forms) dependencies.push(sdk('forms'));
  if (o.forms || o.commerce) {
    // the forms and shop routes call the API contract at run time (formsSubmit; commerceBasketAdd, commerceCheckoutStart ...)
    dependencies.push(sdk('api'));
    devDependencies.splice(devDependencies.findIndex(([name]) => name === '@exponentialcms/api'), 1);
  }
  scripts.push(['codegen', starterCodegenCommand(o)], ['codegen:api', CODEGEN_API_SCRIPT]);
  if (o.aiTools) {
    dependencies.push(sdk('ai-tools'), sdk('query'));
    scripts.push(['ai', 'node ai/tools.ts']);
    const typecheck = scripts.find(([name]) => name === 'typecheck');
    if (typecheck) typecheck[1] += ' && tsc -p tsconfig.ai.json';
    // the .ts script of --ai-tools runs with Node's type stripping (22.18 and later)
    if (o.framework === 'next' || o.framework === 'sveltekit') engine = '>=22.18.0';
  }
  const sorted = (entries: [string, string][]): Record<string, string> =>
    Object.fromEntries([...entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  const pkg = {
    name: o.name,
    private: true,
    version: '0.0.0',
    type: 'module',
    engines: { node: engine },
    scripts: Object.fromEntries(scripts),
    dependencies: sorted(dependencies),
    devDependencies: sorted(devDependencies),
  };
  return `${JSON.stringify(pkg, null, 2)}\n`;
}

const GITIGNORE = `node_modules/
.env
*.local
.DS_Store
*.tsbuildinfo
# build output of the frameworks
.next/
next-env.d.ts
.nuxt/
.output/
.data/
.svelte-kit/
build/
.astro/
dist/
`;

function envExample(o: StarterOptions): string {
  const file = STARTERS[o.framework].envFile;
  return `# The variables of this app. Copy this file to ${file} and fill it in (${file} is not committed).
# Every one of them is read on the SERVER only: none has a public prefix (NEXT_PUBLIC_, NUXT_PUBLIC_, PUBLIC_, VITE_),
# so none is ever compiled into the JavaScript a browser downloads.

# The Exponential site the pages are read from.
EXPONENTIAL_URL=https://www.example.com
# The siteaccess to answer in; empty: the host's own.
EXPONENTIAL_SITEACCESS=
# Optional: the key the server reads with. A read key of a user who may only read (content/read): it stays on the
# server, but a page rendered with it is cached and shown to every visitor, so never use a personal, editor or
# admin key here. Empty: anonymous reads.
EXPONENTIAL_READ_KEY=
# The signing secret of the webhook end point in Exponential (Setup, Webhooks; exp:graphql:webhooks --add shows it
# once). /api/revalidate answers 503 until it is set, and 401 to every request it does not sign.
EXPONENTIAL_WEBHOOK_SECRET=
${o.framework === 'nuxt' ? `# Optional: the key that signs the preview cookie (any long random text). Empty: one derived from
# EXPONENTIAL_WEBHOOK_SECRET; with neither, /api/preview answers 503.
EXPONENTIAL_PREVIEW_SECRET=
` : ''}${o.framework === 'astro' ? `# The node whose content /archive lists (the content collection \`section\`, read at build time); default 2.
EXPONENTIAL_SECTION_ID=
` : ''}${o.layouts || o.auth || o.realtime || o.commerce ? SIGN_IN_ENV_EXAMPLE(o, STARTERS[o.framework].devUrl) : ''}${o.forms ? FORMS_ENV_EXAMPLE(o, STARTERS[o.framework].devUrl) : ''}${o.commerce ? COMMERCE_ENV_EXAMPLE : ''}
# Not read by the app: \`${'npm run codegen'}\` takes a key of a signed-in user from EXPONENTIAL_API_KEY in the shell
# (EXPONENTIAL_API_KEY=expk_... npm run codegen). Keep that key out of this file.
`;
}

function envLocal(o: StarterOptions): string {
  return `# Written by create-exponentialcms. Not committed (see .gitignore). Server-side variables only.
EXPONENTIAL_URL=${o.url}
EXPONENTIAL_SITEACCESS=${o.siteaccess}
EXPONENTIAL_READ_KEY=
EXPONENTIAL_WEBHOOK_SECRET=
${o.framework === 'nuxt' ? 'EXPONENTIAL_PREVIEW_SECRET=\n' : ''}${o.framework === 'astro' ? 'EXPONENTIAL_SECTION_ID=\n' : ''}${o.layouts || o.auth || o.realtime || o.commerce ? `APP_URL=${STARTERS[o.framework].devUrl}
EXPONENTIAL_OAUTH_CLIENT_ID=
EXPONENTIAL_OAUTH_CLIENT_SECRET=
AUTH_SECRET=
` : ''}${o.auth ? `EXPONENTIAL_SOCIAL_PROVIDERS=
EXPONENTIAL_OIDC_ISSUER=
EXPONENTIAL_OIDC_CLIENT_ID=
EXPONENTIAL_OIDC_CLIENT_SECRET=
` : ''}${o.realtime ? `EXPONENTIAL_LIVE_NOTIFICATIONS=
` : ''}${o.commerce ? `COMMERCE_SECRET=
EXPONENTIAL_PRODUCT_CLASSES=
EXPONENTIAL_PAYMENT_HOSTS=
COMMERCE_LOCALE=
` : ''}${o.forms ? `${o.layouts || o.auth || o.realtime || o.commerce ? '' : `APP_URL=${STARTERS[o.framework].devUrl}\n`}FORMS_SECRET=
EXPONENTIAL_FORM_CLASSES=
EXPONENTIAL_HIDDEN_FIELDS=
FORMS_RATE_LIMIT=
FORMS_RATE_WINDOW=
` : ''}`;
}

const COMMERCE_ENV_EXAMPLE = `
# --commerce: the shop (prices, the basket, checkout) through the site's shop API (proposed kernel pieces, see
# @exponentialcms/commerce docs/design.md). Without it no price and no basket form is shown.
# The key of the basket forms' CSRF tokens: random, at least 32 characters (openssl rand -base64 48). Empty: AUTH_SECRET.
COMMERCE_SECRET=
# The classes whose pages show a price and an "add to basket" form, comma-separated; default product.
EXPONENTIAL_PRODUCT_CLASSES=
# The hosts of the payment provider's hosted pages, comma-separated (checkout.stripe.com): checkout sends the browser
# to no other address. Empty: any https address the site answers.
EXPONENTIAL_PAYMENT_HOSTS=
# The locale prices are written in; default en-GB.
COMMERCE_LOCALE=
`;

function FORMS_ENV_EXAMPLE(o: StarterOptions, devUrl: string): string {
  const session = o.layouts || o.auth || o.realtime || o.commerce;
  return `
# --forms: the forms of the site's pages (the API contract's feature set forms; the site needs
# [ApiOperationSettings] EnabledSetList[]=forms). Until FORMS_SECRET${session ? ' (or AUTH_SECRET)' : ''} and APP_URL are set, no form is
# shown and /api/exp-form answers 503.${session ? '' : `${o.framework === 'astro' ? '\n# Astro also reads APP_URL at build time: it is the only host Astro trusts (security.allowedDomains).' : ''}
# The address of this app as the browser sees it: the only Origin a form post is taken from.
APP_URL=${devUrl}`}
# The key of the forms' CSRF tokens: random, at least 32 characters (openssl rand -base64 48).${session ? ' Empty: AUTH_SECRET.' : ''}
FORMS_SECRET=
# The classes whose pages show their form, comma-separated; default feedback_form.
EXPONENTIAL_FORM_CLASSES=
# Fields never shown here, besides those the site hides (graphql.ini HiddenFieldList[]): <class>/<attribute> or
# */<attribute>, comma-separated. A required one hides the whole form.
EXPONENTIAL_HIDDEN_FIELDS=
# Forms one visitor may send to one form per window (default 5), and the window in seconds (default 600).
FORMS_RATE_LIMIT=
FORMS_RATE_WINDOW=
`;
}

function SIGN_IN_ENV_EXAMPLE(o: StarterOptions, devUrl: string): string {
  const uses = [o.layouts ? 'the live edit pages (/exp-edit/...)' : '', o.auth ? 'the account page (/account)' : '', o.realtime ? 'the live events (/live)' : '', o.commerce ? 'the prices of business customers (/basket)' : '']
    .filter(Boolean)
    .join(' and ');
  return `
# The sign-in through the site's web form, for ${uses}. Until all four are set, /auth/* answers 503${o.layouts ? ' (and\n# /exp-edit too)' : ''}; the published pages work without them.${o.framework === 'astro' ? '\n# Astro also reads APP_URL at build time: it is the only host Astro trusts (security.allowedDomains).' : ''}
# The address of this app as the browser sees it (https; http only on localhost). The site redirects editors back to
# APP_URL/auth/callback.
APP_URL=${devUrl}
# The application registered in Exponential (Setup, oAuth admin) with APP_URL/auth/callback as its end point. A
# confidential client: its secret stays on this server.
EXPONENTIAL_OAUTH_CLIENT_ID=
EXPONENTIAL_OAUTH_CLIENT_SECRET=
# The key of the encrypted session cookie: random, at least 32 characters (openssl rand -base64 48). A new one in
# front, comma-free, signs everyone out.
AUTH_SECRET=
${o.auth ? `# --auth: the social providers the site has switched on (sevenx_authentication_2fa), comma-separated: google,github.
# Their buttons start the site's own social sign-in (user2fa/oauth/<provider>), which ends signed in to the site.
EXPONENTIAL_SOCIAL_PROVIDERS=
# Optional: an external OpenID Connect provider (Keycloak, Microsoft Entra, Google ...): its https issuer, and the
# client registered there with APP_URL/auth/oidc/callback. It signs a person in to this app only, not to Exponential.
EXPONENTIAL_OIDC_ISSUER=
EXPONENTIAL_OIDC_CLIENT_ID=
EXPONENTIAL_OIDC_CLIENT_SECRET=
` : ''}${o.realtime ? `# --realtime: true adds the user's own notifications to /live (the kind notification.created of the feature set
# notifications, se7enxweb/exponential#441). Empty for a site without it: the site would refuse the subscription.
EXPONENTIAL_LIVE_NOTIFICATIONS=
` : ''}`;
}

const TSCONFIG_AI = `${JSON.stringify(
  {
    compilerOptions: {
      target: 'ES2023',
      lib: ['ES2023', 'DOM'],
      module: 'NodeNext',
      moduleResolution: 'NodeNext',
      strict: true,
      noUncheckedIndexedAccess: true,
      isolatedModules: true,
      verbatimModuleSyntax: true,
      erasableSyntaxOnly: true,
      skipLibCheck: true,
      noEmit: true,
      types: ['node'],
    },
    include: ['ai'],
  },
  null,
  2,
)}\n`;

function run(pm: PackageManager, script: string): string {
  return pm === 'npm' ? `npm run ${script}` : pm === 'bun' ? `bun run ${script}` : `${pm} ${script}`;
}

/** What each starter puts where, for the README. */
const LAYOUT: Readonly<Record<FullStackFramework, string>> = {
  next: `src/app/[[...path]]/page.tsx        every published page ('use cache' + cacheTag, 404 for unknown aliases)
src/app/exp-draft/[[...path]]/page.tsx  the draft of a page (src/proxy.ts sends requests with the preview cookie here)
src/app/api/revalidate/route.ts     the webhook route: revalidateTag() for the tags of a change
src/app/api/preview/route.ts        the preview route; exit/route.ts leaves the preview
src/proxy.ts                        requests with the preview cookie: rendered from the draft, never cached
src/exponential/client.ts           the client ('server-only')
src/exponential/content.ts          the page query and its types (built from types.ts)
src/exponential/view.tsx            the content of a page, a server component (RichText, ExpImage of @exponentialcms/react/server)
src/exponential/types.ts            the generated types of the site (npm run codegen)`,
  nuxt: `app/pages/[...path].vue             every page (useFetch of /api/page; 404 for unknown aliases)
app/components/ContentView.vue      the content of a page
server/api/page.get.ts              the data of a page: Nitro cache storage + tag index; drafts never cached
server/api/revalidate.post.ts       the webhook route: drops the cached pages of the tags of a change
server/api/preview.get.ts           the preview route; preview/exit.get.ts leaves the preview
server/exponential/client.ts        the client, the cache storage and the tag index
server/exponential/content.ts       the page query and its types (built from the generated types)
shared/exponential/view.ts          what /api/page sends to the pages
shared/exponential/types.ts         the generated types of the site (npm run codegen)`,
  sveltekit: `src/routes/[...path]/+page.server.ts  every page, loaded on the server (404 for unknown aliases)
src/routes/[...path]/+page.svelte   renders it with src/lib/ContentView.svelte
src/hooks.server.ts                 Cache-Tag on every page; previews private, no-store
src/routes/api/revalidate/+server.ts  the webhook route: hands the tags of a change to your CDN
src/routes/api/preview/+server.ts   the preview route; exit/+server.ts leaves the preview
src/env.ts                          the environment variables (server only, $app/env/private)
src/lib/exponential/client.ts       the client
src/lib/exponential/content.ts      the page query and its types (built from types.ts)
src/lib/exponential/types.ts        the generated types of the site (npm run codegen)`,
  astro: `src/pages/[...path].astro          every page, rendered on demand (Cache-Tag; 404 for unknown aliases)
src/pages/archive.astro             a static page from the content collection \`section\`
src/content.config.ts               the collection, read by the content loader of @exponentialcms/astro at build time
src/pages/api/revalidate.ts         the webhook route: hands the tags of a change to your CDN
src/pages/api/preview.ts            the preview route; preview/exit.ts leaves the preview
src/exponential/client.ts           the client (astro:env/server secrets)
src/exponential/content.ts          the page query and its types (built from types.ts)
src/exponential/types.ts            the generated types of the site (npm run codegen)`,
};

/** How each starter caches, for the README. */
const CACHING: Readonly<Record<FullStackFramework, string>> = {
  next: `The pages are Cache Components: the page function is \`'use cache'\` and labels its entry with \`cacheTag()\` and the
purge tags of Exponential's answer (\`tagsOf()\` of @exponentialcms/next). The first request for a page waits for
it (\`ensureStatic = 'navigation'\`, so an unknown alias answers 404), later requests are served from the cache. A
signed webhook calls \`revalidateTag(tag, { expire: 0 })\` for every tag of the change, and the next request renders
the page again. The front page is rendered at build time, so \`${'npm run build'}\` needs the site.`,
  nuxt: `\`server/api/page.get.ts\` keeps each published page in Nitro's \`cache\` storage and notes the key in a tag index
(\`createTagIndex()\` of @exponentialcms/nuxt) under the purge tags of Exponential's answer. A signed webhook drops
exactly the keys of the tags of the change. The pages also send \`Cache-Tag\` and \`s-maxage=3600\` for a CDN. Several
server instances: give the \`cache\` storage a shared driver (Redis, ...) in \`nitro.storage\`.`,
  sveltekit: `Every query of a load runs through \`exponentialQuery()\` of @exponentialcms/sveltekit, which collects the purge tags of
the answers; the handle hook writes them once as \`Cache-Tag\` on the page, with \`s-maxage=3600\`. A CDN that purges
by tag (Cloudflare, Fastly, Bunny ...) keeps the pages until the webhook route purges the tags of a change: put
your CDN's purge call into \`invalidate()\` in \`src/routes/api/revalidate/+server.ts\`.`,
  astro: `The pages render on demand and send the purge tags of the answer as \`Cache-Tag\` (\`cacheTagHeader()\` of
@exponentialcms/astro), with \`s-maxage=3600\`. A CDN that purges by tag keeps them until the webhook route purges
the tags of a change: put your CDN's purge call into \`invalidate()\` in \`src/pages/api/revalidate.ts\`. \`/archive\`
is static, built from the content loader: call your build hook there too when the section changes.`,
};

/** What --layouts adds, for the README. */
const LAYOUTS_LAYOUT: Readonly<Record<FullStackFramework, string>> = {
  next: `src/exponential/layout.ts           the layout of a page (fetchLayout of @exponentialcms/layouts) and its item fields
src/exponential/blocks.tsx          the block components, the registry and LayoutView (server and client)
src/app/exp-edit/[[...path]]/page.tsx  the live edit of a page's layout, for signed-in editors (private, no-store)
src/exponential/live-edit-view.tsx  the edit page in the browser: the overlay, the live store
src/exponential/live-edit.ts        the <exp-live-edit> overlay, drafts and Publish, writing through /api/exp-edit
src/app/api/exp-edit/route.ts       the write proxy: adds the editor's token on the server`,
  nuxt: `server/exponential/layout.ts        the layout of a page (fetchLayout of @exponentialcms/layouts), read by /api/page
app/components/ExpLayout.vue        the block components, the registry and the layout view
app/pages/exp-edit/[...path].vue    the live edit of a page's layout, for signed-in editors (private, no-store)
app/exponential/live-edit.ts        the <exp-live-edit> overlay, drafts and Publish, writing through /api/exp-edit
server/api/exp-edit.post.ts         the write proxy: adds the editor's token on the server
server/api/exp-edit-layout.get.ts   the layout of the edit page, for signed-in editors only`,
  sveltekit: `src/lib/exponential/layout.ts       the layout of a page (fetchLayout of @exponentialcms/layouts) and its item fields
src/lib/Layout.svelte, Block.svelte the layout view and the block components (src/lib/blocks.ts: the registry)
src/routes/exp-edit/[...path]/      the live edit of a page's layout, for signed-in editors (private, no-store)
src/lib/exponential/live-edit.ts    the <exp-live-edit> overlay, drafts and Publish, writing through /api/exp-edit
src/routes/api/exp-edit/+server.ts  the write proxy: adds the editor's token on the server`,
  astro: `src/exponential/layout.ts           the layout of a page (fetchLayout of @exponentialcms/layouts) and its item fields
src/components/ExpLayout.astro, ExpBlock.astro  the layout view and the block components (src/exponential/blocks.ts: the registry)
src/pages/exp-edit/[...path].astro  the live edit of a page's layout, for signed-in editors (private, no-store)
src/exponential/live-edit.ts        the <exp-live-edit> overlay, drafts and Publish, writing through /api/exp-edit
src/pages/api/exp-edit.ts           the write proxy: adds the editor's token on the server
src/middleware.ts                   sends visitors of /exp-edit who are not signed in to /auth/login`,
};

/** The sign-in (--layouts or --auth), for the README. */
const SESSION_LAYOUT: Readonly<Record<FullStackFramework, string>> = {
  next: `src/app/auth/[...auth]/route.ts     the sign-in (@exponentialcms/auth/server): login, callback, logout, session
src/exponential/editor-auth.ts      the sign-in's settings; session.ts: it from the environment
src/proxy.ts                        also: the session of the pages that need one (private, no-store)`,
  nuxt: `server/routes/auth/[...].ts         the sign-in (@exponentialcms/auth/server): login, callback, logout, session
server/middleware/session.ts        the session of the pages that need one (private, no-store)
server/exponential/editor-auth.ts   the sign-in's settings; session.ts: it from the environment`,
  sveltekit: `src/hooks.server.ts                 also: the sign-in (/auth/*) and the session of the pages that need one
src/lib/server/editor-auth.ts       the sign-in's settings; session.ts: it from the environment`,
  astro: `src/pages/auth/[...auth].ts         the sign-in (@exponentialcms/auth/server): login, callback, logout, session
src/exponential/editor-auth.ts      the sign-in's settings; session.ts: it from the environment
astro.config.mjs                    also: APP_URL as the only host Astro trusts (appSecurity of @exponentialcms/astro)`,
};

/** What --auth adds, for the README. */
const AUTH_LAYOUT: Readonly<Record<FullStackFramework, string>> = {
  next: `src/app/account/page.tsx           the account page: who is signed in, sign-in and sign-out, the site's account pages
src/exponential/account.ts          its data (currentUser with the user's token), social sign-in, the external OIDC sign-in`,
  nuxt: `app/pages/account.vue               the account page: who is signed in, sign-in and sign-out, the site's account pages
server/api/account.get.ts           its data (currentUser with the user's token; no token leaves the server)
server/exponential/account.ts       the account module: links, social sign-in, the external OIDC sign-in`,
  sveltekit: `src/routes/account/                 the account page: who is signed in, sign-in and sign-out, the site's account pages
src/lib/server/account.ts           its data (currentUser with the user's token), social sign-in, the external OIDC sign-in`,
  astro: `src/pages/account.astro             the account page: who is signed in, sign-in and sign-out, the site's account pages
src/exponential/account.ts          its data (currentUser with the user's token), social sign-in, the external OIDC sign-in`,
};

/** What --realtime adds, for the README. */
const REALTIME_LAYOUT: Readonly<Record<FullStackFramework, string>> = {
  next: `src/app/api/exp-live/route.ts      the live events: the site's event stream with the user's token (live-proxy.ts)
src/app/live/page.tsx               the page of the live events (live-view.tsx in the browser, live-feed.ts)`,
  nuxt: `server/api/exp-live.ts              the live events: the site's event stream with the user's token (live-proxy.ts)
app/pages/live.vue                  the page of the live events (ExpLiveFeed.vue in the browser, live-feed.ts)`,
  sveltekit: `src/routes/api/exp-live/+server.ts  the live events: the site's event stream with the user's token (live-proxy.ts)
src/routes/live/+page.svelte        the page of the live events (LiveFeed.svelte in the browser, live-feed.ts)`,
  astro: `src/pages/api/exp-live.ts           the live events: the site's event stream with the user's token (live-proxy.ts)
src/pages/live.astro                the page of the live events (its script in the browser, live-feed.ts)`,
};

function realtimeReadme(o: StarterOptions): string {
  const spec = STARTERS[o.framework];
  return `## Live events

\`/live\` shows the live events of the signed-in user as they happen. The browser opens this app's \`/api/exp-live\`
(never the site, and without a token): the route opens the site's \`/api/graphql/subscribe\` with the user's token,
which it takes from the session cookie on the server, and passes the site's event stream (Server-Sent Events) through
as it comes (@exponentialcms/realtime reconnects with backoff and resumes with \`Last-Event-ID\`). The browser cannot
choose the subscription: it is fixed on the server (\`LIVE_SUBSCRIPTION\` in live-proxy.ts). The site sends each user
only the events that user may read, and a recipient-only event only to its recipient, so one user never sees another
user's events. Without a session the route answers 401, to another site 403. It uses the sign-in of this app: set
\`APP_URL\`, \`EXPONENTIAL_OAUTH_CLIENT_ID\`, \`EXPONENTIAL_OAUTH_CLIENT_SECRET\` and \`AUTH_SECRET\` in \`${spec.envFile}\`.

**Unbuffered output.** An event stream only works when nothing between the site and the browser holds it back:

- The answer of \`/api/exp-live\` has \`Content-Type: text/event-stream\`, \`Cache-Control: no-store\` and
  \`X-Accel-Buffering: no\` (nginx does not buffer it). A proxy or CDN in front of this app must neither buffer nor
  compress \`text/event-stream\` (Apache: \`mod_deflate\` off for it, \`flushpackets=on\` on a \`ProxyPass\`), and must
  keep an idle connection open longer than the heartbeat (15 s; nginx \`proxy_read_timeout\`, a CDN's idle timeout).
- The site behind PHP-FPM: Exponential sends the same headers and flushes each event; PHP's \`output_buffering\` must be
  off for \`/api/graphql/subscribe\` (it is per directory or in the pool's \`php_admin_value\`), \`zlib.output_compression\`
  off, and the FPM proxy must not buffer (Apache \`mod_proxy_fcgi\`: \`flushpackets=on\`; nginx \`fastcgi_buffering off\`,
  which \`X-Accel-Buffering: no\` also switches off). \`request_terminate_timeout\` of the pool must be longer than the
  stream (graphql.ini \`SubscriptionMaxDuration\`, 280 s by default); each open stream holds an FPM process, so keep
  \`MaxSubscriptions\` below what the pool's \`pm.max_children\` leaves for pages.

**Notifications.** \`EXPONENTIAL_LIVE_NOTIFICATIONS=true\` adds the user's own notifications to the stream: the kind
\`notification.created\` (fields \`id\`, \`type\`, \`source\`, \`reference\`) of the feature set notifications, which the site
sends to its recipient alone, never to another user or a webhook. Leave it empty for a site without that kind: the
site would refuse the whole subscription.

What waits for the kernel: recipient-only event kinds and \`notification.created\` come with se7enxweb/exponential#441
(\`headless-notifications-stream\`), not on Exponential's main branch yet; until then leave
\`EXPONENTIAL_LIVE_NOTIFICATIONS\` empty, and the e2e of this starter runs the per-user way against
@exponentialcms/mock only.

`;
}

/** What --commerce adds, for the README. */
const COMMERCE_LAYOUT: Readonly<Record<FullStackFramework, string>> = {
  next: `src/app/api/exp-basket/route.ts    the basket route: the basket forms post here (the token stays on the server)
src/app/api/exp-checkout/route.ts  the checkout route: 303 to the payment provider's hosted page
src/app/basket/page.tsx             the basket page (private): the customer's own prices, the checkout form
src/exponential/commerce.ts         the shop: prices, the basket token store, CSRF tokens, the checks of the routes
src/exponential/price-view.tsx      ExpPrice: the list price of a product page and its "add to basket" form`,
  nuxt: `server/api/exp-basket.ts            the basket route: the basket forms post here (the token stays on the server)
server/api/exp-checkout.ts          the checkout route: 303 to the payment provider's hosted page
server/api/exp-price.get.ts         the list price of a product page (ExpPrice.vue)
server/api/exp-basket-view.get.ts   the basket page's data (private), for app/pages/basket.vue
server/exponential/commerce.ts      the shop: prices, the basket token store, CSRF tokens, the checks of the routes`,
  sveltekit: `src/routes/api/exp-basket/+server.ts    the basket route: the basket forms post here (the token stays on the server)
src/routes/api/exp-checkout/+server.ts  the checkout route: 303 to the payment provider's hosted page
src/routes/basket/                      the basket page (private): the customer's own prices, the checkout form
src/lib/server/commerce.ts              the shop: prices, the basket token store, CSRF tokens, the checks of the routes
src/lib/ExpPrice.svelte                 the list price of a product page and its "add to basket" form`,
  astro: `src/pages/api/exp-basket.ts         the basket route: the basket forms post here (the token stays on the server)
src/pages/api/exp-checkout.ts       the checkout route: 303 to the payment provider's hosted page
src/pages/basket.astro              the basket page (private): the customer's own prices, the checkout form
src/exponential/commerce.ts         the shop: prices, the basket token store, CSRF tokens, the checks of the routes`,
};

function commerceReadme(o: StarterOptions): string {
  const spec = STARTERS[o.framework];
  return `## Shop

A page of a product class (\`product\`, or the classes in \`EXPONENTIAL_PRODUCT_CLASSES\`) shows its list price and an
"Add to basket" form; \`/basket\` shows the basket and the checkout. Everything goes through the kernel's API
contract, the feature set \`commerce\` (se7enxweb/exponential#420 and #422, switched on with \`rest.ini
[ApiOperationSettings] EnabledSetList[]=commerce\`), with @exponentialcms/commerce and @exponentialcms/api: on a site
without it no price and no basket form is shown.

- **The basket token stays on this server.** An anonymous basket is reached with a secret token the site answers
  once. The app keeps it in a store on the server under a random id; the browser holds only that id, in the cookie
  \`__Host-exp_basket\` (HttpOnly, Secure, SameSite=Lax, no Domain). No page and no script ever sees the token. The
  store is in memory: an app on several instances needs a shared one (Redis, a database).
- **Prices come from the site.** The forms send content ids, quantities and item ids, never a price, a total, a
  discount or a customer group: the routes refuse every field they do not name (400). A signed-in customer gets the
  discount the site's discount rules give the session's user; nothing in a request can choose it. Company price lists
  (B2B) have no kernel PR. The product page shows the list price (the same for everyone, cached with the page); the basket page shows the
  customer's own prices and is private, never cached.
- **The routes** \`/api/exp-basket\` and \`/api/exp-checkout\` take POST only (405), from \`APP_URL\` only (403), a form
  body (415) of at most 16 KiB (413) and a CSRF token (403): the "Add to basket" form of a cached product page carries
  one bound to the product, every other form one bound to this browser's basket cookie (\`COMMERCE_SECRET\`, or
  \`AUTH_SECRET\`). Both answer 303 to \`/basket?exp_basket=<state>\`.
- **Checkout** makes the site's temporary order, cancels it when its total is not the one the customer saw
  (\`price_changed\`), else confirms it, and answers 303 to the payment provider's hosted page; only an https address of \`EXPONENTIAL_PAYMENT_HOSTS\` is
  followed. **This app never shows, takes or stores card data.** An order becomes paid when the provider tells the
  site (its gateway callback or webhook), never because a browser comes back. An order that needs no payment here
  (no payment workflow, an invoice) comes back as \`exp_basket=placed\`. Anonymous buyers need \`shop.ini
  [ShopSettings] AllowGuestCheckout=true\` on the site.
- After the sign-in, an anonymous basket of this browser is merged into the user's own basket on the site.

Set \`COMMERCE_SECRET\` and \`EXPONENTIAL_PAYMENT_HOSTS\` in \`${spec.envFile}\`; the sign-in (\`APP_URL\`,
\`EXPONENTIAL_OAUTH_CLIENT_ID\`, \`EXPONENTIAL_OAUTH_CLIENT_SECRET\`, \`AUTH_SECRET\`) gives signed-in customers their prices.

What waits for the kernel: the shop on the API comes with the kernel PRs se7enxweb/exponential#420 (products and
prices, feature set \`commerce\`) and #422 (baskets with signed tokens, checkout to the gateway's https page). Until
they are on Exponential's main branch the e2e of this starter runs against @exponentialcms/mock (option
\`commerce\`, the same operations and problems) only. Companies and price lists (B2B) have no kernel PR.

`;
}

/** What --forms adds, for the README. */
const FORMS_LAYOUT: Readonly<Record<FullStackFramework, string>> = {
  next: `src/app/api/exp-form/route.ts      the form route: checks a post and sends it to the site (formsSubmit)
src/exponential/forms.ts            the forms: the definition of a page's form, CSRF tokens, the checks of the route
src/exponential/view.tsx            also: ExpForm, the form of a page (server component); form-status.tsx its status`,
  nuxt: `server/api/exp-form.ts              the form route: checks a post and sends it to the site (formsSubmit)
server/api/exp-form-definition.get.ts  the form of a page, for ExpForm.vue
server/exponential/forms.ts         the forms: the definition of a page's form, CSRF tokens, the checks of the route
app/components/ExpForm.vue          the form of a page and the status of a submission`,
  sveltekit: `src/routes/api/exp-form/+server.ts  the form route: checks a post and sends it to the site (formsSubmit)
src/lib/server/forms.ts             the forms: the definition of a page's form, CSRF tokens, the checks of the route
src/lib/ExpForm.svelte              the form of a page (loaded by +page.server.ts) and the status of a submission`,
  astro: `src/pages/api/exp-form.ts           the form route: checks a post and sends it to the site (formsSubmit)
src/exponential/forms.ts            the forms: the definition of a page's form, CSRF tokens, the checks of the route
src/components/ContentView.astro    also: the form of a page and the status of a submission`,
};

function formsReadme(o: StarterOptions): string {
  const spec = STARTERS[o.framework];
  const session = o.layouts || o.auth || o.realtime || o.commerce;
  return `## Forms

A page of a form class (\`feedback_form\`, or the classes in \`EXPONENTIAL_FORM_CLASSES\`) shows its form, read from
the site's API contract (feature set \`forms\`: \`formsDefinition\` of @exponentialcms/api; the site needs
\`[ApiOperationSettings] EnabledSetList[]=forms\`). Only the fields the site's definition lists are rendered: the
site leaves out every field graphql.ini hides (\`HiddenFieldList[]\`, \`HiddenDatatypeList[]\`: the recipient
address of a feedback form), and \`EXPONENTIAL_HIDDEN_FIELDS\` hides more here. A form the site marks as not
\`apiSubmittable\` (a required field is hidden), or that has a required field this app cannot send, is not shown at
all; without the feature set no form is shown (fail closed).

The browser posts to \`/api/exp-form\`, never to the site. The route answers 405 to another method, 403 to another
Origin than \`APP_URL\`, 413 to a body over 64 KiB, 403 to a missing or wrong CSRF token (an HMAC of
\`FORMS_SECRET\`${session ? ' (or `AUTH_SECRET`)' : ''} over the form's node and content id, so a cached page keeps a valid
one), 404 to an unknown form and 409 to a form that is not \`apiSubmittable\` any more. Then it checks the values
(@exponentialcms/forms), sends only the fields of the definition to the site with \`formsSubmit\` (anonymously, as
the site's own form does: never a key) and sends the browser back to the page with \`?exp_form=sent\`,
\`invalid&exp_fields=<field>:<CODE>\`, \`limited\` or \`error\`: codes, never a value. A filled honeypot field is
answered \`sent\` and nothing is sent; the same values sent twice within ten minutes are sent once; each visitor
may send \`FORMS_RATE_LIMIT\` forms per form in \`FORMS_RATE_WINDOW\` seconds. These limits live in the memory of
one server process: an app on several instances needs a shared store. Set \`APP_URL\` and \`FORMS_SECRET\` in
\`${spec.envFile}\`.${o.framework === 'next' ? `
The per-visitor limit counts the first \`X-Forwarded-For\` address (a Next.js route has no socket address): run the
app behind a proxy that sets it.` : ''}

What waits for the kernel (se7enxweb/exponential#419, the feature set \`forms\`): until it is on the site's main
branch, a site answers the definition with 404 and no form is shown.

`;
}

function authReadme(o: StarterOptions): string {
  const spec = STARTERS[o.framework];
  return `## Sign-in and the account page

\`/account\` shows who is signed in, asked from the site (GraphQL \`currentUser\`) with the user's own token on this
server, and a sign-in and a sign-out button. Everything a password or a second factor touches stays on the
**site's own pages**: the sign-in goes through the site's web form (two-step sign-in and passkeys happen there, never
through the API), and the account page links to the site's registration, password reset, password change, two-step
sign-in, passkey and session pages (\`accountLinks()\` of @exponentialcms/auth). No password or one-time code passes
through this app. After registering on the site, a person signs in again here.

Register this app in Exponential (Setup, oAuth admin) with \`APP_URL/auth/callback\` as its end point, and set
\`APP_URL\`, \`EXPONENTIAL_OAUTH_CLIENT_ID\`, \`EXPONENTIAL_OAUTH_CLIENT_SECRET\` and \`AUTH_SECRET\` in \`${spec.envFile}\`.
The tokens stay in an encrypted HttpOnly cookie on this server.

- **Social sign-in through the site**: list the providers the site has switched on in
  \`EXPONENTIAL_SOCIAL_PROVIDERS\` (\`google,github\`). Each button goes to \`/auth/login?provider=<key>\`, which sends
  the browser to the site's \`user2fa/oauth/<key>\` page; the person ends signed in to the site with one account and
  its two-step sign-in, and comes back here signed in.
- **An external OpenID Connect provider** (optional): \`EXPONENTIAL_OIDC_ISSUER\`, \`EXPONENTIAL_OIDC_CLIENT_ID\` and
  \`EXPONENTIAL_OIDC_CLIENT_SECRET\`, with \`APP_URL/auth/oidc/callback\` registered there. The provider is discovered
  (its issuer must match), and every id_token is checked (signature, issuer, audience, expiry, nonce). It signs a
  person in to this app only, in a separate cookie: it does not sign them in to Exponential.

What waits for the kernel: Exponential as an OpenID Connect provider (discovery, JWKS, id_token, UserInfo), a list
of the site's social providers, registration that ends signed in (\`prompt=create\`), and token revocation on
sign-out. Until then the account page asks \`currentUser\`, the providers come from the environment, and sign-out
clears this app's session (the site's own session ends at its sign-out page).

`;
}

function layoutsReadme(o: StarterOptions): string {
  const spec = STARTERS[o.framework];
  return `## Exponential Layouts and live edit

A page that a layout rule of the site gives a layout shows its zones and blocks below its content. Each block is
drawn by the component registered for its definition (or \`definition:viewType\`): \`title\`, \`text\`, \`list\` and
\`single\` (a manual collection, each item linked), \`two_columns\` (a container with \`left\` and \`right\`). A block
without a component shows nothing; add one for every block definition of your site. Blocks of a linked zone (a
shared header or footer) come from the shared layout. The cached page carries \`exp-layout-<id>\` of the layout and of
every layout its linked zones come from, besides the content's tags, so a webhook of a layout change purges it.

**Live edit.** \`${spec.devUrl}/exp-edit/<path>\` shows the layout of \`/<path>\` with the \`<exp-live-edit>\`
overlay, for a signed-in editor only (anyone else goes to the sign-in first). Click a text of a block's item (an
article's title) and type: a moment later it is saved as a **draft** of that content, and the page updates without a
reload. Nothing is public until the editor presses **Publish**; Discard drops the drafts of the session. Before
publishing, the session checks that nobody published the content in between. The edit page is \`private, no-store\`.

**The editor sign-in** goes through the site's own web form: login, two-step sign-in, passkeys and social login are
the site's, never this app's, and no password or one-time code passes through it. Register this app in Exponential
(Setup, oAuth admin) with \`APP_URL/auth/callback\` as its end point, and set \`APP_URL\`,
\`EXPONENTIAL_OAUTH_CLIENT_ID\`, \`EXPONENTIAL_OAUTH_CLIENT_SECRET\` and \`AUTH_SECRET\` (\`openssl rand -base64 48\`) in
\`${spec.envFile}\`. Until then \`/auth/*\` and \`/exp-edit\` answer 503. Sign in at \`/auth/login?returnTo=/exp-edit\`,
sign out with the button on the edit page (a POST to \`/auth/logout\`).${o.framework === 'astro' ? `
\`APP_URL\` is also read by \`npm run build\`: astro.config.mjs gives Astro exactly that address as
\`security.allowedDomains\` (\`appSecurity()\` of @exponentialcms/astro). Without it Astro takes every request for
\`http://localhost:<port>\` and its origin check refuses a same-origin POST that carries only an Origin header.` : ''}

The editor's tokens stay in an encrypted HttpOnly cookie on this server. The edit page writes through
\`/api/exp-edit\`, a proxy of this app that adds the editor's token on the server: it takes requests of this app's
own pages only (the Origin must be \`APP_URL\`'s and the header \`X-Exp-Edit\` must be there), and the site checks
the editor's own rights for every write. No API key, token or secret is ever sent to the browser.

What waits for the kernel: editing block parameters and view types, drafts of the layout itself and their
publishing, and a server-side preview of a layout draft (the kernel's layout editing API). Until it is there, the
edit page shows the published layout and edits the text fields of its items.

`;
}

function readme(o: StarterOptions): string {
  const spec = STARTERS[o.framework];
  const r = (s: string): string => run(o.packageManager, s);
  const parts: string[] = [];
  parts.push(`# ${o.name}

A ${spec.title} starter on the [Exponential CMS](https://github.com/se7enxweb/exponential), made with
create-exponentialcms: pages rendered on the server from a typed query, cached by Exponential's cache tags and
dropped on a signed webhook, draft previews for editors, and the TypeScript types of the site's content classes.

## Run it

\`\`\`sh
${o.packageManager} install
${r('dev')}
\`\`\`

Open ${spec.devUrl}: the front page of the site (the content at the URL alias \`''\`), its image and rich text, and
links to the content below it. Every other address is a URL alias of the site (\`/news/hello-world\`); one the site
does not know answers 404.

The site is set in \`${spec.envFile}\`; every variable is explained in \`.env.example\`.

| Script | What it does |
|---|---|
| \`${r('dev')}\` | the development server |
| \`${r('build')}\` | the production build (needs the site: ${o.framework === 'astro' ? 'the content loader reads it' : o.framework === 'next' ? 'the front page is rendered at build time' : 'the types are checked against it'}) |
| \`${r('start')}\` | the production server (PORT, HOST${o.framework === 'next' ? '' : `; reads \`${spec.envFile}\``}) |
| \`${r('typecheck')}\` | the TypeScript check of every file |
| \`${r('codegen')}\` | writes the types of the site's content classes to \`${spec.typesFile}\` |
| \`${r('codegen:api')}\` | writes the typed API client of the site to \`${apiClientFile(spec.contentDir)}\` |`);
  if (o.aiTools) parts.push(`| \`${r('ai')}\` | the AI read tools example of \`ai/tools.ts\` |`);
  parts.push(`
## What is where

\`\`\`text
${LAYOUT[o.framework]}${o.layouts || o.auth || o.realtime || o.commerce ? `\n${SESSION_LAYOUT[o.framework]}` : ''}${o.layouts ? `\n${LAYOUTS_LAYOUT[o.framework]}` : ''}${o.auth ? `\n${AUTH_LAYOUT[o.framework]}` : ''}${o.forms ? `\n${FORMS_LAYOUT[o.framework]}` : ''}${o.realtime ? `\n${REALTIME_LAYOUT[o.framework]}` : ''}${o.commerce ? `\n${COMMERCE_LAYOUT[o.framework]}` : ''}
\`\`\`

## The types of your site (codegen)

\`${spec.typesFile}\` holds one TypeScript interface per content class, made by \`@exponentialcms/codegen\` from the
site's \`contentClasses\`. The types of the page query (\`Page\`, \`ChildItem\` in \`${spec.contentDir}/content.ts\`) are
built from it, so after a run the pages are checked against your classes. Until then it is a placeholder with the
classes of a standard install (folder, article, image, user). Reading the classes needs a key of a **signed-in** user
(a public read key and anonymous requests cannot read them):

\`\`\`sh
EXPONENTIAL_API_KEY=expk_... ${r('codegen')}
\`\`\`

The key is read from the environment, never from the command line, and written nowhere. Run it again when the classes
change (\`exponential-codegen ... --check\` in CI fails when the file is out of date). The page query names the
classes \`article\`, \`folder\` and \`image\` in its fragments: a site with classes of its own changes the fragments in
\`${spec.contentDir}/content.ts\`, runs codegen, and the type check shows what to adapt.

${codegenApiReadme(r('codegen:api'), spec.contentDir)}
## Caching and the webhook route

${CACHING[o.framework]}

Register \`https://<your site>/api/revalidate\` as a webhook end point in Exponential (Setup, Webhooks, or
\`php bin/php/console exp:graphql:webhooks --add\`) and put its signing secret into \`EXPONENTIAL_WEBHOOK_SECRET\`.
The route reads the body raw, checks the HMAC signature and the timestamp, drops repeated deliveries, and answers
204; a request it does not sign gets 401, and nothing is purged.

## Draft previews

An editor opens \`/api/preview?token=<preview token>&to=/news/hello-world\`. The route checks the token with the site
(the mutation \`createPreviewToken\` makes one; Exponential's preview links carry it), keeps it in an HttpOnly,
SameSite=Lax cookie for ten minutes and redirects to \`to\`, a path of this site only (another host, \`//host\` or
\`/\\host\` lead to \`/\`). While the cookie is there, the page shows the draft and is sent \`Cache-Control: private,
no-store\` without cache tags, so no shared cache keeps it. \`/api/preview/exit?to=/path\` removes the cookie.
${o.framework === 'next' ? `The route also switches Next.js draft mode on (a cookie Next.js signs), and \`src/proxy.ts\` renders requests
with both cookies from \`/exp-draft\` (a reserved path of this app); without draft mode \`/exp-draft\` answers 404 and a
made-up \`exp_preview\` cookie gets the cached page. Next.js marks its draft cookie Secure, so preview over https (or
on localhost).
` : ''}${o.framework === 'nuxt' ? `The route also sets \`exp_preview_sig\`, an HMAC of the token with a key of this server
(\`EXPONENTIAL_PREVIEW_SECRET\`, or derived from the webhook secret): \`/api/page\` bypasses its cache only for a signed
token, so a made-up cookie gets the cached page and costs no request to the site.
` : ''}
${o.layouts ? layoutsReadme(o) : ''}${o.auth ? authReadme(o) : ''}${o.forms ? formsReadme(o) : ''}${o.realtime ? realtimeReadme(o) : ''}${o.commerce ? commerceReadme(o) : ''}## Security

- **Keys stay on the server.** The pages are rendered on the server; the browser talks to this app only, never to
  Exponential with a key. None of the variables has a public prefix, so no build puts one into the browser bundle.
- **\`EXPONENTIAL_READ_KEY\`**: if you set one, take a read key of a user who may only read. The pages it renders are
  cached and shown to everybody, so it must not see more than every visitor may. A public read key works too.
- **\`EXPONENTIAL_WEBHOOK_SECRET\`** is the only proof that a webhook comes from your site: keep it out of the
  repository and rotate it in Exponential if it leaks.
- **Previews** need a token from the site; the cookie is HttpOnly and SameSite=Lax, a redirect only ever goes to a
  path of this site, and a draft is never cached. A CDN in front of the app must not cache responses to requests
  that carry the \`exp_preview\` cookie (most bypass the cache for cookies; check yours).
- **Values as variables**: the URL alias travels as a GraphQL variable, never pasted into the document. Rich text is
  rendered from the parsed tree (escaped, safe links only), images only with safe URLs: ${o.framework === 'next'
    ? '`RichText` and `ExpImage` of `@exponentialcms/react/server` in server components'
    : '`@exponentialcms/richtext` and `imageAttributes()` of the client'}.

## More

- [${spec.title} guide of create-exponentialcms](https://github.com/se7enxweb/create-exponentialcms/blob/main/docs/frameworks/${o.framework}.md)
- [@exponentialcms/${o.framework}](https://github.com/se7enxweb/exponentialcms-${o.framework}), the ${spec.title} integration
- [@exponentialcms/client](https://github.com/se7enxweb/exponentialcms-client), the client
`);
  return parts.join('\n');
}
