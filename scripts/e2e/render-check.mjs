// The render test of the end-to-end test: builds the app's own entry (src/main.tsx or src/main.ts) with the app's own
// Vite and plugin, mounts it in a DOM (happy-dom) exactly as a browser would, lets it run its query against the site
// and checks the rendered HTML.
//
//   node render-check.mjs <app-dir> --url URL [--siteaccess NAME] [--public-key-env NAME] [--expect TEXT ...]
//
// Without --expect it checks the page's shape: a heading with text and at least one list item (a live site).
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    url: { type: 'string' },
    siteaccess: { type: 'string' },
    'public-key-env': { type: 'string' },
    expect: { type: 'string', multiple: true },
    timeout: { type: 'string' },
    phase: { type: 'string' },
  },
});
const app = resolve(positionals[0] ?? '.');
if (!values.url) throw new Error('--url is missing');

// The ESM entry of a package installed below a directory (its package.json exports)
async function esmEntry(fromDir, name) {
  const require = createRequire(join(fromDir, 'package.json'));
  const pkgFile = require.resolve(`${name}/package.json`);
  const pkg = JSON.parse(await readFile(pkgFile, 'utf8'));
  let entry = pkg.exports?.['.'] ?? pkg.exports ?? pkg.module ?? pkg.main;
  for (let i = 0; i < 4 && entry && typeof entry === 'object'; i++) entry = entry.import ?? entry.node ?? entry.default;
  if (typeof entry !== 'string') throw new Error(`no ESM entry for ${name}`);
  return pathToFileURL(join(dirname(pkgFile), entry)).href;
}

const pkg = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'));
const framework = pkg.dependencies?.react ? 'react' : 'vue';
const entry = framework === 'react' ? 'src/main.tsx' : 'src/main.ts';
const mountId = framework === 'react' ? 'root' : 'app';

// The site of this run wins over .env.local (Vite reads variables of the environment first)
process.env.VITE_EXPONENTIAL_URL = values.url;
process.env.VITE_EXPONENTIAL_SITEACCESS = values.siteaccess ?? '';
process.env.VITE_EXPONENTIAL_PUBLIC_KEY = values['public-key-env'] ? (process.env[values['public-key-env']] ?? '') : '';

const outDir = join(app, '.e2e-render');

// The build runs in a process of its own: Vite and the framework plugin load parts of the framework (Vue's runtime
// remembers at load time that there is no document), and the render below must load it fresh, after the DOM exists.
if (!values.phase) {
  const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...process.argv.slice(2), '--phase', 'build'], { stdio: 'inherit', env: process.env });
  if (child.status !== 0) process.exit(child.status ?? 1);
} else {
  const { build } = await import(await esmEntry(app, 'vite'));
  const external = (id) => /^(react|react-dom|vue|@vue\/|@exponentialcms\/)/.test(id);
  await build({
  root: app,
  configFile: join(app, 'vite.config.ts'),
  mode: 'production',
  logLevel: 'warn',
  build: {
    outDir,
    emptyOutDir: true,
    copyPublicDir: false,
    minify: false,
    lib: { entry: join(app, entry), formats: ['es'], fileName: () => 'render.mjs' },
    rollupOptions: { external },
  },
  });
  process.exit(0);
}

// A DOM like the browser's, but the network stays Node's (no CORS in a test, and Node's fetch wants Node's signals)
const keep = ['fetch', 'Request', 'Response', 'Headers', 'AbortController', 'AbortSignal', 'FormData', 'Blob', 'File', 'URL', 'URLSearchParams', 'TextEncoder', 'TextDecoder', 'ReadableStream'];
const saved = Object.fromEntries(keep.map((k) => [k, globalThis[k]]));
const { GlobalRegistrator } = await import(await esmEntry(process.cwd(), '@happy-dom/global-registrator'));
GlobalRegistrator.register({ url: 'http://localhost:5173/' });
for (const k of keep) Object.defineProperty(globalThis, k, { value: saved[k], writable: true, configurable: true });
const mount = document.createElement('div');
mount.id = mountId;
document.body.appendChild(mount);

await import(pathToFileURL(join(outDir, 'render.mjs')).href);

const deadline = Date.now() + Number(values.timeout ?? 30) * 1000;
let html = '';
let ok = false;
let reason = 'timed out';
while (Date.now() < deadline) {
  html = mount.innerHTML;
  const h1 = mount.querySelector('h1')?.textContent?.trim() ?? '';
  const items = mount.querySelectorAll('li').length;
  if (/Could not load the page/.test(html)) {
    reason = 'the app shows an error';
    break;
  }
  if (h1 && items > 0) {
    const missing = (values.expect ?? []).filter((text) => !html.includes(text));
    ok = missing.length === 0;
    reason = ok ? `heading "${h1}", ${items} items` : `missing ${missing.join(', ')}`;
    break;
  }
  await new Promise((r) => setTimeout(r, 100));
}
console.log(`${framework} ${app}`);
console.log(html.length > 2000 ? `${html.slice(0, 2000)} ...` : html);
console.log(`${ok ? 'PASS' : 'FAIL'}: ${reason}`);
// no unregister: the app keeps running until the exit, and React would find no window in a task still queued
process.exit(ok ? 0 : 1);
