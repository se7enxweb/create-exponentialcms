/**
 * The templates: `react-vite` and `vue-vite` here, and the full-stack starters `next`, `nuxt`, `sveltekit` and `astro`
 * (src/starters.ts), rendered from the options to a list of files (path and text). Pure: nothing here touches the
 * disk, so every combination of options can be tested by its file list.
 */

import { sdkSpec, TOOL_VERSIONS, type SdkPackage } from './sdk.js';
import { isFullStack, type Framework, type PackageManager, type ProjectOptions } from './options.js';
import { renderStarter, STARTERS } from './starters.js';
import { apiClientFile, CODEGEN_API_SCRIPT, CODEGEN_API_SCRIPT_FILE, codegenApiReadme, codegenApiScript } from './codegen-api.js';

/** One file of a new app: a path relative to the app's directory (always `/`), and its text. */
export interface ProjectFile {
  path: string;
  content: string;
}

/** The options a template reads (the directory itself is not one of them). */
export type TemplateOptions = Omit<ProjectOptions, 'dir' | 'install'>;

/** Where the generated content types go. */
export const CONTENT_TYPES_FILE = 'src/content-types.ts';

/** Where the generated content types go: `src/content-types.ts` in react and vue; the starters' own place otherwise. */
export function contentTypesFile(framework: Framework): string {
  return isFullStack(framework) ? STARTERS[framework].typesFile : CONTENT_TYPES_FILE;
}

/**
 * Renders a template: every file of the new app, sorted by path.
 *
 * @example
 * ```ts
 * const files = renderProject({ name: 'my-site', framework: 'react', url: 'http://localhost:8080', siteaccess: 'site',
 *   codegen: false, webhooks: false, aiTools: false, packageManager: 'npm', sdkSource: 'npm' });
 * files.map((f) => f.path); // ['.env.example', '.env.local', '.gitignore', 'README.md', 'index.html', ...]
 * ```
 */
export function renderProject(options: TemplateOptions): ProjectFile[] {
  const sort = (files: ProjectFile[]): ProjectFile[] => files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const { framework } = options;
  if (isFullStack(framework)) {
    // the AI tools of a starter read the server's variables only
    return sort(renderStarter({ ...options, framework }, AI_TOOLS_TS.replace(" ?? process.env['VITE_EXPONENTIAL_URL']", '')));
  }
  const files: ProjectFile[] = [
    { path: 'package.json', content: packageJson(options) },
    { path: '.gitignore', content: GITIGNORE },
    { path: '.env.example', content: envExample() },
    { path: '.env.local', content: envLocal(options) },
    { path: 'README.md', content: readme(options) },
    { path: 'index.html', content: indexHtml(options.framework) },
    { path: 'vite.config.ts', content: viteConfig(options.framework) },
    { path: 'tsconfig.json', content: tsconfigApp(options.framework) },
    { path: 'tsconfig.node.json', content: TSCONFIG_NODE(options) },
    { path: 'src/vite-env.d.ts', content: VITE_ENV },
    { path: 'src/exponential.ts', content: EXPONENTIAL_TS },
  ];
  if (options.framework === 'react') {
    files.push({ path: 'src/main.tsx', content: REACT_MAIN }, { path: 'src/App.tsx', content: reactApp(options.codegen) });
  } else {
    files.push({ path: 'src/main.ts', content: VUE_MAIN }, { path: 'src/App.vue', content: vueApp(options.codegen) });
  }
  if (options.codegen) {
    files.push(
      { path: CONTENT_TYPES_FILE, content: CONTENT_TYPES_STUB },
      { path: CODEGEN_API_SCRIPT_FILE, content: codegenApiScript(options.url, apiClientFile()) },
    );
  }
  if (options.webhooks) files.push({ path: 'server/revalidate.ts', content: REVALIDATE_TS });
  if (options.aiTools) files.push({ path: 'ai/tools.ts', content: AI_TOOLS_TS });
  return sort(files);
}

/**
 * The command that runs a package script with a package manager.
 *
 * @example
 * ```ts
 * runCommand('pnpm', 'dev'); // 'pnpm dev'
 * ```
 */
export function runCommand(pm: PackageManager, script: string): string {
  return pm === 'npm' ? `npm run ${script}` : pm === 'bun' ? `bun run ${script}` : `${pm} ${script}`;
}

/**
 * The command that installs the dependencies with a package manager.
 *
 * @example
 * ```ts
 * installCommand('yarn'); // 'yarn install'
 * ```
 */
export function installCommand(pm: PackageManager): string {
  return `${pm} install`;
}

/** The codegen command of the app's package.json (URL and siteaccess are checked: no shell characters). */
export function codegenCommand(options: Pick<TemplateOptions, 'url' | 'siteaccess'>): string {
  return `exponential-codegen --url ${options.url}${options.siteaccess ? ` --siteaccess ${options.siteaccess}` : ''} --out ${CONTENT_TYPES_FILE}`;
}

function packageJson(o: TemplateOptions): string {
  const sdk = (name: SdkPackage): [string, string] => [`@exponentialcms/${name}`, sdkSpec(name, o.sdkSource)];
  const dependencies: [string, string][] = [sdk('client'), sdk('richtext')];
  const devDependencies: [string, string][] = [
    ['@types/node', TOOL_VERSIONS['@types/node']],
    ['typescript', TOOL_VERSIONS.typescript],
    ['vite', TOOL_VERSIONS.vite],
  ];
  if (o.framework === 'react') {
    dependencies.push(sdk('react'), ['react', TOOL_VERSIONS.react], ['react-dom', TOOL_VERSIONS['react-dom']]);
    devDependencies.push(
      ['@types/react', TOOL_VERSIONS['@types/react']],
      ['@types/react-dom', TOOL_VERSIONS['@types/react-dom']],
      ['@vitejs/plugin-react', TOOL_VERSIONS['@vitejs/plugin-react']],
    );
  } else {
    dependencies.push(sdk('vue'), ['vue', TOOL_VERSIONS.vue]);
    devDependencies.push(['@vitejs/plugin-vue', TOOL_VERSIONS['@vitejs/plugin-vue']], ['vue-tsc', TOOL_VERSIONS['vue-tsc']]);
  }
  const scripts: [string, string][] = [
    ['dev', 'vite'],
    ['build', 'vite build'],
    ['preview', 'vite preview'],
    ['typecheck', `${o.framework === 'vue' ? 'vue-tsc' : 'tsc'} --noEmit && tsc -p tsconfig.node.json --noEmit`],
  ];
  if (o.codegen) {
    devDependencies.push(sdk('codegen'), sdk('datatypes'), sdk('api'));
    scripts.push(['codegen', codegenCommand(o)], ['codegen:api', CODEGEN_API_SCRIPT]);
  }
  if (o.webhooks) {
    dependencies.push(sdk('node'));
    scripts.push(['revalidate', 'node server/revalidate.ts']);
  }
  if (o.aiTools) {
    dependencies.push(sdk('ai-tools'), sdk('query'));
    scripts.push(['ai', 'node ai/tools.ts']);
  }
  const sorted = (entries: [string, string][]): Record<string, string> =>
    Object.fromEntries([...entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  const pkg = {
    name: o.name,
    private: true,
    version: '0.0.0',
    type: 'module',
    // the .ts scripts of --webhooks and --ai-tools run with Node's type stripping (22.18 and later)
    engines: { node: o.webhooks || o.aiTools ? '>=22.18.0' : '^20.19.0 || >=22.12.0' },
    scripts: Object.fromEntries(scripts),
    dependencies: sorted(dependencies),
    devDependencies: sorted(devDependencies),
  };
  return `${JSON.stringify(pkg, null, 2)}\n`;
}

const GITIGNORE = `node_modules/
dist/
*.local
.env
.DS_Store
`;

function envExample(): string {
  return `# The Exponential site this app reads (copy to .env.local and fill in).
VITE_EXPONENTIAL_URL=https://www.example.com
# The siteaccess to answer in; empty: the host's own.
VITE_EXPONENTIAL_SITEACCESS=
# Optional: a PUBLIC read key (of a dedicated reader user; see the API keys guide). Everything that starts with VITE_ ends up
# in the browser bundle, where anybody can read it: never put any other key here. Empty: anonymous reads.
VITE_EXPONENTIAL_PUBLIC_KEY=
`;
}

function envLocal(o: TemplateOptions): string {
  return `# Written by create-exponentialcms. Not committed (*.local is in .gitignore).
VITE_EXPONENTIAL_URL=${o.url}
VITE_EXPONENTIAL_SITEACCESS=${o.siteaccess}
# Only a PUBLIC read key may go here (it ships to the browser). Empty: anonymous reads.
VITE_EXPONENTIAL_PUBLIC_KEY=
`;
}

function indexHtml(framework: Framework): string {
  const [mount, entry] = framework === 'react' ? ['root', '/src/main.tsx'] : ['app', '/src/main.ts'];
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Exponential</title>
  </head>
  <body>
    <div id="${mount}"></div>
    <script type="module" src="${entry}"></script>
  </body>
</html>
`;
}

function viteConfig(framework: Framework): string {
  const [pkg, fn] = framework === 'react' ? ['@vitejs/plugin-react', 'react'] : ['@vitejs/plugin-vue', 'vue'];
  return `import { defineConfig } from 'vite';
import ${fn} from '${pkg}';

export default defineConfig({
  plugins: [${fn}()],
});
`;
}

function tsconfigApp(framework: Framework): string {
  const options: Record<string, unknown> = {
    target: 'ES2022',
    lib: ['ES2022', 'DOM', 'DOM.Iterable'],
    module: 'ESNext',
    moduleResolution: 'Bundler',
    ...(framework === 'react' ? { jsx: 'react-jsx' } : {}),
    strict: true,
    noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true,
    noFallthroughCasesInSwitch: true,
    isolatedModules: true,
    verbatimModuleSyntax: true,
    skipLibCheck: true,
    noEmit: true,
    types: ['vite/client'],
  };
  const include = framework === 'react' ? ['src'] : ['src/**/*.ts', 'src/**/*.vue'];
  return `${JSON.stringify({ compilerOptions: options, include }, null, 2)}\n`;
}

function TSCONFIG_NODE(o: TemplateOptions): string {
  const include = ['vite.config.ts'];
  if (o.webhooks) include.push('server');
  if (o.aiTools) include.push('ai');
  const config = {
    compilerOptions: {
      target: 'ES2023',
      lib: ['ES2023'],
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
    include,
  };
  return `${JSON.stringify(config, null, 2)}\n`;
}

const VITE_ENV = `/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_EXPONENTIAL_URL: string;
  readonly VITE_EXPONENTIAL_SITEACCESS?: string;
  /** A PUBLIC read key only: whatever starts with VITE_ is readable by anybody in the browser bundle. */
  readonly VITE_EXPONENTIAL_PUBLIC_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
`;

const EXPONENTIAL_TS = `// The client of this app, made once from .env.local.
//
// Everything that starts with VITE_ is compiled into the JavaScript the browser downloads, where anybody can read
// it. So the only key that may be set here is a PUBLIC read key (of a dedicated reader user): it reads, only in
// its siteaccesses, and has its own rate limit. Never put a personal, editor or admin key into a VITE_ variable.
import { anonymous, apiKey, createClient } from '@exponentialcms/client';

const { VITE_EXPONENTIAL_URL: url, VITE_EXPONENTIAL_SITEACCESS: siteaccess, VITE_EXPONENTIAL_PUBLIC_KEY: publicKey } = import.meta.env;

if (!url) {
  throw new Error('VITE_EXPONENTIAL_URL is not set: copy .env.example to .env.local and fill it in');
}

export const client = createClient({
  url,
  ...(siteaccess ? { siteaccess } : {}),
  auth: publicKey ? apiKey(publicKey) : anonymous(),
});
`;

const REACT_MAIN = `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ExponentialProvider } from '@exponentialcms/react';
import { client } from './exponential';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ExponentialProvider client={client}>
      <App />
    </ExponentialProvider>
  </StrictMode>,
);
`;

const VUE_MAIN = `import { createApp } from 'vue';
import { createExponential } from '@exponentialcms/vue';
import { client } from './exponential';
import App from './App.vue';

createApp(App).use(createExponential(client)).mount('#app');
`;

function reactApp(codegen: boolean): string {
  if (!codegen) {
    return `import { gql } from '@exponentialcms/client';
import { useQuery } from '@exponentialcms/react';

type Item = { id: number; name: string };
const Home = gql<{ node: (Item & { children: { nodes: Item[] } }) | null }, { alias: string }>\`
  query Home($alias: String) { node(urlAlias: $alias) { id name children { nodes { id name } } } }\`;

export default function App() {
  const { data, loading, error } = useQuery(Home, { alias: '' });
  if (loading && !data) return <p>Loading</p>;
  if (error || !data?.node) return <p>Could not load the page: {error?.message ?? 'not found'}</p>;
  return (
    <main>
      <h1>{data.node.name}</h1>
      <ul>{data.node.children.nodes.map((child) => <li key={child.id}>{child.name}</li>)}</ul>
    </main>
  );
}
`;
  }
  return `import { gql } from '@exponentialcms/client';
import { useQuery } from '@exponentialcms/react';
import type { AnyContent } from './content-types';

// The fields this query asks for, typed by the classes of your site (npm run codegen writes content-types.ts)
type Item = Pick<AnyContent, 'id' | 'name' | 'classIdentifier'>;
const Home = gql<{ node: (Item & { children: { nodes: Item[] } }) | null }, { alias: string }>\`
  query Home($alias: String) { node(urlAlias: $alias) { id name classIdentifier children { nodes { id name classIdentifier } } } }\`;

export default function App() {
  const { data, loading, error } = useQuery(Home, { alias: '' });
  if (loading && !data) return <p>Loading</p>;
  if (error || !data?.node) return <p>Could not load the page: {error?.message ?? 'not found'}</p>;
  return (
    <main>
      <h1>{data.node.name}</h1>
      <ul>{data.node.children.nodes.map((child) => <li key={child.id}>{child.name} <small>{child.classIdentifier}</small></li>)}</ul>
    </main>
  );
}
`;
}

function vueApp(codegen: boolean): string {
  const typeLines = codegen
    ? `import type { AnyContent } from './content-types';

// The fields this query asks for, typed by the classes of your site (npm run codegen writes content-types.ts)
type Item = Pick<AnyContent, 'id' | 'name' | 'classIdentifier'>;`
    : `
type Item = { id: number; name: string };`;
  const fields = codegen ? 'id name classIdentifier' : 'id name';
  const item = codegen ? '{{ child.name }} <small>{{ child.classIdentifier }}</small>' : '{{ child.name }}';
  return `<script setup lang="ts">
import { computed } from 'vue';
import { gql } from '@exponentialcms/client';
import { useExponentialQuery } from '@exponentialcms/vue';
${typeLines}
const Home = gql<{ node: (Item & { children: { nodes: Item[] } }) | null }, { alias: string }>\`
  query Home($alias: String) { node(urlAlias: $alias) { ${fields} children { nodes { ${fields} } } } }\`;

const { data, pending, error } = useExponentialQuery(Home, { alias: '' });
const page = computed(() => data.value?.node);
const problem = computed(() => (error.value instanceof Error ? error.value.message : 'not found'));
</script>

<template>
  <p v-if="pending && !data">Loading</p>
  <p v-else-if="error || !page">Could not load the page: {{ problem }}</p>
  <main v-else>
    <h1>{{ page.name }}</h1>
    <ul><li v-for="child in page.children.nodes" :key="child.id">${item}</li></ul>
  </main>
</template>
`;
}

const CONTENT_TYPES_STUB = `// A placeholder until the content types of your site are generated: run
//
//   EXPONENTIAL_API_KEY=expk_... npm run codegen
//
// with a key of a signed-in user (a public read key cannot read contentClasses). The command replaces this file.
export interface AnyContent {
  id: number;
  name: string;
  classIdentifier: string;
}

export const SCHEMA_HASH = '';
`;

const REVALIDATE_TS = `// A webhook receiver for a single-page app: Exponential calls it when content changes, it checks the signature and
// hands the cache tags of the change to your CDN, so the CDN drops the answers that showed the old content.
//
// A SPA needs this only when a CDN or a proxy caches the API answers (or prerendered pages) in front of the site;
// the browser itself asks the API every time. See README.md, "Webhooks".
//
//   EXPONENTIAL_WEBHOOK_SECRET=... npm run revalidate      (Node 22.18 or later runs .ts files as they are)
import { createServer } from 'node:http';
import { createWebhookReceiver, webhookResponse } from '@exponentialcms/client';
import { readRawBody, sendWebResponse, toWebRequest } from '@exponentialcms/node';

const secret = process.env['EXPONENTIAL_WEBHOOK_SECRET'] ?? '';
if (!secret) {
  throw new Error('EXPONENTIAL_WEBHOOK_SECRET is not set: the signing secret of the webhook end point in Exponential');
}

const receive = createWebhookReceiver({
  secret,
  // Replace with the purge call of your CDN (Cloudflare, Fastly, Bunny, Akamai ... all purge by cache tag).
  invalidate: async (tags) => {
    console.log('purge', tags.join(' '));
  },
});

const port = Number(process.env['PORT'] ?? 3001);
createServer((req, res) => {
  void (async () => {
    try {
      if (req.url !== '/api/revalidate') {
        await sendWebResponse(res, new Response('not found', { status: 404 }));
        return;
      }
      // The raw bytes: the signature is over the body exactly as it was sent
      const body = req.method === 'POST' ? await readRawBody(req) : null;
      await sendWebResponse(res, webhookResponse(await receive(toWebRequest(req, body))));
    } catch (error) {
      console.error(error);
      await sendWebResponse(res, new Response('error', { status: 500 }));
    }
  })();
}).listen(port, '127.0.0.1', () => console.log(\`webhooks on http://127.0.0.1:\${port}/api/revalidate\`));
`;

const AI_TOOLS_TS = `// The read tools of @exponentialcms/ai-tools, for an AI agent of yours: read a node, list the content below one,
// search. They run on the server (never in the browser), with a read key of a user who may only read.
//
//   EXPONENTIAL_URL=https://www.example.com EXPONENTIAL_API_KEY=expk_... npm run ai      (Node 22.18 or later)
import { anonymous, apiKey, createClient } from '@exponentialcms/client';
import { createContentTools } from '@exponentialcms/ai-tools';

const url = process.env['EXPONENTIAL_URL'] ?? process.env['VITE_EXPONENTIAL_URL'];
if (!url) {
  throw new Error('EXPONENTIAL_URL is not set');
}
const key = process.env['EXPONENTIAL_API_KEY'];
const siteaccess = process.env['EXPONENTIAL_SITEACCESS'];
const client = createClient({ url, ...(siteaccess ? { siteaccess } : {}), auth: key ? apiKey(key) : anonymous() });
const tools = createContentTools(client, { maxResults: 10 });

// What an agent framework sees: name, description and JSON schema of each tool
console.log(Object.values(tools).map((tool) => tool.name).join(', '));

// What a tool call does: the front page and the content below it
const home = await tools.get_node.execute({ urlAlias: '' });
console.log(home.node?.name);
if (home.node) {
  const below = await tools.list_children.execute({ parentId: home.node.location?.id ?? 2, limit: 5 });
  for (const node of below.nodes) console.log('-', node.name, node.classIdentifier);
}
`;

function readme(o: TemplateOptions): string {
  const run = (s: string): string => runCommand(o.packageManager, s);
  const title = o.framework === 'react' ? 'React' : 'Vue';
  const app = o.framework === 'react' ? 'src/App.tsx' : 'src/App.vue';
  const parts: string[] = [];
  parts.push(`# ${o.name}

A ${title} app (Vite, TypeScript) on the [Exponential CMS](https://github.com/se7enxweb/exponential), made with
create-exponentialcms.

## Run it

\`\`\`sh
${installCommand(o.packageManager)}
${run('dev')}
\`\`\`

Open http://localhost:5173: the page shows the name of the site's front page (the node with the URL alias \`''\`) and
the names of the content below it. The query is in \`${app}\`; the client in \`src/exponential.ts\`.

${o.webhooks || o.aiTools
    ? 'It needs Node.js 22.18 or later: the `.ts` scripts in `server/` and `ai/` run with Node\'s type stripping, without a build step.'
    : 'It needs Node.js 20.19 or later, or 22.12 or later (what Vite 8 needs).'}

The site is set in \`.env.local\` (\`VITE_EXPONENTIAL_URL\`, \`VITE_EXPONENTIAL_SITEACCESS\`). Change it there and
restart \`${run('dev')}\`.

| Script | What it does |
|---|---|
| \`${run('dev')}\` | the development server with hot reload |
| \`${run('build')}\` | the production build in \`dist/\` |
| \`${run('preview')}\` | serves \`dist/\` |
| \`${run('typecheck')}\` | the TypeScript check |`);
  if (o.codegen) {
    parts.push(`| \`${run('codegen')}\` | writes the content types of the site to \`${CONTENT_TYPES_FILE}\` |
| \`${run('codegen:api')}\` | writes the typed API client of the site to \`${apiClientFile()}\` |`);
  }
  if (o.webhooks) parts.push(`| \`${run('revalidate')}\` | the webhook receiver of \`server/revalidate.ts\` |`);
  if (o.aiTools) parts.push(`| \`${run('ai')}\` | the AI read tools example of \`ai/tools.ts\` |`);
  parts.push(`
## Keys in a browser app

Everything that starts with \`VITE_\` is compiled into the JavaScript the browser downloads, where anybody can read
it. Leave \`VITE_EXPONENTIAL_PUBLIC_KEY\` empty (anonymous reads), or set a **public read key** only: it belongs to a
dedicated reader user (content/read, apikey/create; see the [API keys guide](https://github.com/se7enxweb/exponential/blob/main/doc/eng-us/guides/api-keys.md)),
reads only, works only in its siteaccesses and has its own rate limit. A personal,
editor or admin key never goes into a \`VITE_\` variable.

## The site must let this app call it

A browser only calls another origin when the site allows it (CORS). For the development server:

\`\`\`sh
php bin/php/console exp:graphql:enable --siteaccess=${o.siteaccess || 'site'} --origin=http://localhost:5173 --apply
\`\`\`

and the address of the deployed app the same way. A container from \`npx github:se7enxweb/create-exponentialcms server\` allows
http://localhost:5173 already.`);
  if (o.codegen) {
    parts.push(`
## Content types (codegen)

\`${CONTENT_TYPES_FILE}\` holds one TypeScript interface per content class of the site, made by
\`@exponentialcms/codegen\` from the site's \`contentClasses\`. Reading the classes needs a key of a **signed-in** user
(a public read key and anonymous requests cannot read them):

\`\`\`sh
EXPONENTIAL_API_KEY=expk_... ${run('codegen')}
\`\`\`

The key is read from the environment, never from the command line, and is not written anywhere. Run it again when the
classes change; \`exponential-codegen ... --check\` in CI fails when the file is out of date.

${codegenApiReadme(run('codegen:api'))}`);
  }
  if (o.webhooks) {
    parts.push(`
## Webhooks

A single-page app asks the API from the browser, so most SPAs need no webhooks: every visitor gets fresh content.
You need \`server/revalidate.ts\` when something **caches** the answers in front of the site:

- a CDN or a proxy that caches \`/api/graphql\` answers (GET queries, persisted queries);
- prerendered pages or JSON files at build time that the CDN keeps.

Exponential sends a signed webhook on every content change; the receiver checks the signature over the raw body and
the timestamp, drops repeated deliveries, and hands the cache tags of the change to your CDN's purge-by-tag call:

\`\`\`sh
EXPONENTIAL_WEBHOOK_SECRET=... ${run('revalidate')}
\`\`\`

Register \`https://<your server>/api/revalidate\` as a webhook end point in Exponential (Setup, Webhooks) and keep its
secret in the environment of the server only.`);
  }
  if (o.aiTools) {
    parts.push(`
## AI tools

\`ai/tools.ts\` gives an AI agent the read tools of \`@exponentialcms/ai-tools\` (read a node, list children, search),
with adapters for the Vercel AI SDK, LangChain.js and Mastra. It runs on the server, with a read key of a user who may
only read; never in the browser:

\`\`\`sh
EXPONENTIAL_URL=${o.url} EXPONENTIAL_API_KEY=expk_... ${run('ai')}
\`\`\``);
  }
  parts.push(`
## More

- [@exponentialcms/client](https://github.com/se7enxweb/exponentialcms-client), the client
- [@exponentialcms/${o.framework}](https://github.com/se7enxweb/exponentialcms-${o.framework}), the ${title} bindings: rich text and images
- [create-exponentialcms](https://github.com/se7enxweb/create-exponentialcms), this template
`);
  return `${parts.join('\n')}`;
}
