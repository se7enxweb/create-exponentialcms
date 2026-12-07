// The server test of the end-to-end test, for the full-stack starters (next, nuxt, sveltekit, astro): starts a mock
// site of its own (@exponentialcms/mock, the example site), starts the app's PRODUCTION server against it, and checks
// what a visitor, Exponential's webhooks and an editor's preview see:
//
//   - the front page has the site's name and links to the content below it; a content page renders its name, its
//     rich text and its image; an unknown URL alias answers 404;
//   - /api/revalidate answers 401 to a bad signature and 204 to signed deliveries, and a published change shows up
//     on the next request (the cache was dropped by its tags);
//   - /api/preview sets an HttpOnly cookie and redirects to a path of the site only (never another host); with the
//     cookie the page shows the draft and is marked private, no-store, without cache tags; the exit route clears it;
//     without the cookie the published page is shown (the draft never reached a shared cache).
//
//   node server-check.mjs <app-dir> --framework next|nuxt|sveltekit|astro [--port N] [--timeout S]
//
// With --live URL [--siteaccess NAME] it runs against a live site instead (reads only, never writes): the front page
// renders a heading, an unknown alias answers 404, the webhook route answers 401 to a bad signature and 204 to a
// signed ping, and the preview routes refuse an unknown token and never redirect to another host.
//
// Exit code 0 when every check passed.
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { createMockServer, exampleSite, startMockServer } from '@exponentialcms/mock';
import { checkLayouts, oauthEnv, oauthOptions } from './layouts-check.mjs';
import { authEnv, checkAuth, oidcEnv, oidcOptions } from './auth-check.mjs';
import { checkForms, formsEnv, formsOptions, withForms } from './forms-check.mjs';
import { checkRealtime } from './realtime-check.mjs';
import { checkCommerce, commerceEnv, commerceOptions, withCommerce } from './commerce-check.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    framework: { type: 'string' },
    port: { type: 'string' },
    timeout: { type: 'string' },
    live: { type: 'string' },
    siteaccess: { type: 'string' },
    layouts: { type: 'boolean' },
    auth: { type: 'boolean' },
    forms: { type: 'boolean' },
    realtime: { type: 'boolean' },
    commerce: { type: 'boolean' },
  },
});
const live = values.live;
const app = resolve(positionals[0] ?? '.');
const framework = values.framework;
if (!['next', 'nuxt', 'sveltekit', 'astro'].includes(framework ?? '')) throw new Error('--framework next|nuxt|sveltekit|astro');
const port = Number(values.port ?? 4300 + Math.floor(Math.random() * 500));
const base = `http://127.0.0.1:${port}`;
const secret = 'e2e-webhook-secret';
const writer = 'expk_e2e_writer';

// the site of the run: a mock started here, or the live site; a mock in memory signs the webhooks of a live run
const mock = live
  ? { url: live, mock: createMockServer({ site: exampleSite() }), close: async () => {} }
  : await startMockServer({
      port: 0,
      site: ((site) => (values.commerce ? withCommerce(site) : site))(values.forms ? withForms(exampleSite()) : exampleSite()),
      keys: [{ key: writer, scopes: ['graphql:read', 'graphql:write'] }],
      ...(values.forms ? { forms: formsOptions() } : {}),
      ...(values.commerce ? { commerce: commerceOptions() } : {}),
      ...(values.layouts || values.auth || values.realtime || values.commerce ? { oauth: oauthOptions(base) } : {}),
      ...(values.auth ? { oidc: oidcOptions(base) } : {}),
    });

// The production server, as `npm start` would run it, with the variables of .env.example set to the mock
const env = {
  ...process.env,
  EXPONENTIAL_URL: mock.url,
  EXPONENTIAL_SITEACCESS: live ? (values.siteaccess ?? '') : 'site',
  EXPONENTIAL_READ_KEY: '',
  EXPONENTIAL_WEBHOOK_SECRET: secret,
  PORT: String(port),
  HOST: '127.0.0.1',
  HOSTNAME: '127.0.0.1',
  NITRO_PORT: String(port),
  NITRO_HOST: '127.0.0.1',
  NODE_ENV: 'production',
  NEXT_TELEMETRY_DISABLED: '1',
  ASTRO_TELEMETRY_DISABLED: '1',
  // adapter-node: the address the app is reached at (its CSRF check compares Origin with it)
  ORIGIN: base,
  ...((values.layouts || values.auth || values.realtime || values.commerce) && !live ? oauthEnv(base) : {}),
  ...(values.auth ? authEnv() : {}),
  ...(values.auth && !live ? oidcEnv(mock.url) : {}),
  ...(values.forms ? { APP_URL: base, ...formsEnv() } : {}),
  // the mock has the kind notification.created; a live site has it with the feature set notifications switched on
  ...(values.realtime && !live ? { EXPONENTIAL_LIVE_NOTIFICATIONS: 'true' } : {}),
  ...(values.commerce ? { APP_URL: base, ...commerceEnv() } : {}),
};
const command = framework === 'next' ? ['npm', ['run', 'start', '--', '-p', String(port), '-H', '127.0.0.1']] : ['npm', ['run', 'start']];
const server = spawn(command[0], command[1], { cwd: app, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let log = '';
server.stdout.on('data', (c) => (log += c));
server.stderr.on('data', (c) => (log += c));

const results = [];
let failed = 0;
function check(name, ok, detail = '') {
  results.push(`${ok ? 'PASS' : 'FAIL'}: ${name}${detail ? ` (${detail})` : ''}`);
  if (!ok) failed++;
}
async function get(path, headers = {}) {
  const response = await fetch(base + path, { headers, redirect: 'manual' });
  return { status: response.status, headers: response.headers, text: await response.text() };
}
async function graphql(query, variables = {}) {
  const response = await fetch(`${mock.url}/api/graphql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${writer}` },
    body: JSON.stringify({ query, variables }),
  });
  const body = await response.json();
  if (body.errors) throw new Error(JSON.stringify(body.errors));
  return body.data;
}
const cookieOf = (headers) => (headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
const isPrivate = (headers) => /private/.test(headers.get('cache-control') ?? '') && /no-store/.test(headers.get('cache-control') ?? '');
// The requests the site received after a mark (the log keeps the last 1000, so it is followed by its last record, not
// by its length), and a wait until the site has had no request for `quietMs`: a page that failed may still have a
// retry of the client under way (backoff with jitter) after its answer was sent.
const mark = () => mock.mock.requests.at(-1);
const requestsSince = (last) => mock.mock.requests.slice(last === undefined ? 0 : mock.mock.requests.indexOf(last) + 1);
async function quiet(quietMs = 1000, maxMs = 10_000) {
  const until = Date.now() + maxMs;
  let last = mark();
  let since = Date.now();
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, 100));
    if (mark() !== last) {
      last = mark();
      since = Date.now();
    } else if (Date.now() - since >= quietMs) return;
  }
}
// A request a preview cookie can cause: one that carries a token value, asks for a preview or reads the page.
const previewRead = (x, values) => {
  const text = `${x.body} ${JSON.stringify(x.variables ?? {})} ${x.headers.cookie ?? ''} ${x.headers.authorization ?? ''} ${x.url}`;
  return values.some((v) => text.includes(v)) || /"preview":true/.test(text) || text.includes('news/hello-world') || /\bpreview\s*\(/.test(x.query ?? '');
};
const describe = (r) => `${r.method} ${r.path} ${r.operationName ?? ''} ${JSON.stringify(r.variables ?? {}).slice(0, 80)}`;
const tagHeaders = ['cache-tag', 'surrogate-key', 'x-exponential-cache-tags', 'edge-cache-tag', 'netlify-cache-tag'];

let exitCode = 1;
try {
  const deadline = Date.now() + Number(values.timeout ?? 60) * 1000;
  for (;;) {
    try {
      const response = await fetch(`${base}/`, { redirect: 'manual' });
      if (response.status < 500) break;
    } catch {
      // not listening yet
    }
    if (Date.now() > deadline || server.exitCode !== null) throw new Error(`the server did not start:\n${log.slice(-3000)}`);
    await new Promise((r) => setTimeout(r, 250));
  }

  if (live) {
    const home = await get('/');
    check('home: 200', home.status === 200, String(home.status));
    check('home: a heading with text', /<h1[^>]*>\s*[^<\s][^<]*<\/h1>/.test(home.text));
    check('home: not private', !isPrivate(home.headers), home.headers.get('cache-control') ?? '');
    const missing = await get(`/exp-e2e-no-such-page-${Date.now()}`);
    check('unknown alias: 404', missing.status === 404, String(missing.status));
    const bad = await mock.mock.webhooks.ping(`${base}/api/revalidate`, { secret, signWith: 'not-the-secret' });
    check('webhook: bad signature 401', bad.status === 401, String(bad.status));
    const ping = await mock.mock.webhooks.ping(`${base}/api/revalidate`, { secret });
    check('webhook: signed ping 204', ping.status === 204, String(ping.status));
    const refused = await get('/api/preview?token=not-a-token&to=%2F');
    check('preview: an unknown token is refused', refused.status === 401 || refused.status === 400, String(refused.status));
    const evilExit = await get('/api/preview/exit?to=%2F%2Fevil.example');
    check('preview exit: //evil.example stays on the site', new URL(evilExit.headers.get('location') ?? '/', base).origin === base);
    if (values.layouts) await checkLayouts({ base, mockUrl: mock.url, check, get, graphql, live: true });
    if (values.auth) await checkAuth({ base, mockUrl: mock.url, check, get, live: true });
    if (values.forms) await checkForms({ base, check, get, live: true });
    if (values.realtime) await checkRealtime({ base, check, get, live: true });
    if (values.commerce) await checkCommerce({ base, check, get, live: true });
    exitCode = failed === 0 ? 0 : 1;
  } else {
  // pages
  const home = await get('/');
  check('home: 200', home.status === 200, String(home.status));
  check('home: the site name in a heading', /<h1[^>]*>\s*Home\s*<\/h1>/.test(home.text));
  check('home: links to the content below it', /href="\/news"/.test(home.text) && /href="\/about"/.test(home.text));
  const article = await get('/news/hello-world');
  check('content page: 200', article.status === 200, String(article.status));
  check('content page: its name', article.text.includes('Hello world'));
  check('content page: rich text rendered', /<strong>markup<\/strong>/.test(article.text));
  check('content page: the image alias', /harbour_medium\.jpg/.test(article.text) && /srcset="[^"]*harbour_large\.jpg 1066w/i.test(article.text));
  if (framework === 'next') {
    // rendered by ExpImage and RichText of @exponentialcms/react/server in a server component
    check('next: the image from ExpImage', /<img [^>]*src="[^"]*harbour_medium\.jpg"[^>]*decoding="async"/i.test(article.text) && /<img [^>]*srcSet="[^"]*harbour_large\.jpg 1066w/i.test(article.text));
    // React elements, not injected HTML: React's text separators (<!-- -->) sit between the text nodes it rendered
    const body = /<div class="body">(.*?)<\/div>/.exec(article.text)?.[1] ?? '';
    check('next: the rich text from RichText', /^<p>A story with <strong>markup<\/strong> and /.test(body) && body.includes('<!-- -->'), body.slice(0, 160));
  }
  check('content page: not private', !isPrivate(article.headers), article.headers.get('cache-control') ?? '');
  if (framework === 'sveltekit' || framework === 'astro' || framework === 'nuxt') {
    const tags = article.headers.get('cache-tag') ?? '';
    check('content page: Cache-Tag header with the purge tags', /\bc51\b/.test(tags) && /\bl61\b/.test(tags), tags);
  }
  const folder = await get('/news');
  check('folder page: children listed', folder.status === 200 && /href="\/news\/hello-world"/.test(folder.text));
  const missing = await get('/no-such-page-e2e');
  check('unknown alias: 404', missing.status === 404, String(missing.status));
  const missing2 = await get('/news/no-such-page-e2e');
  check('unknown nested alias: 404', missing2.status === 404, String(missing2.status));
  if (framework === 'next') {
    // the Cache Components profiles: 'max' for a page, 'minutes' for a 404 (the first request already answered 404)
    check('next: a page is cached (cacheLife max)', /s-maxage=2592000/.test(article.headers.get('cache-control') ?? ''), article.headers.get('cache-control') ?? '');
    const again = await get('/no-such-page-e2e');
    check('next: a 404 is cached for minutes only', again.status === 404 && /s-maxage=60\b/.test(again.headers.get('cache-control') ?? ''), again.headers.get('cache-control') ?? '');
    const direct = await get('/exp-draft/news/hello-world');
    check('next: /exp-draft without draft mode is 404', direct.status === 404, String(direct.status));
  }
  // the site fails (5xx on every request): an error of the server, never a 404 for a page that may exist
  mock.mock.faults.serverError({ times: Infinity, endpoint: 'graphql' });
  const failing = await get('/media/harbour');
  mock.mock.faults.clear();
  // the client's retries of the failed reads end within its backoff; later checks count requests to the site
  await quiet();
  if (framework === 'nuxt') check('site down: 502', failing.status === 502, String(failing.status));
  else check('site down: a 5xx, not 404', failing.status >= 500, String(failing.status));
  if (framework === 'astro') {
    // the static page of the content collection, read by the content loader at build time (the front page's children)
    const archive = await get('/archive');
    check('archive (content loader): the section listed', archive.status === 200 && /href="\/news"/.test(archive.text) && /href="\/about"/.test(archive.text), String(archive.status));
  }

  // webhooks
  const bad = await mock.mock.webhooks.ping(`${base}/api/revalidate`, { secret, signWith: 'not-the-secret' });
  check('webhook: bad signature 401', bad.status === 401, String(bad.status));
  const unsigned = await fetch(`${base}/api/revalidate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  check('webhook: unsigned 401', unsigned.status === 401, String(unsigned.status));
  const ping = await mock.mock.webhooks.ping(`${base}/api/revalidate`, { secret });
  check('webhook: signed ping 204', ping.status === 204, String(ping.status));
  await get('/about'); // cached now
  // the description, not the name: a new name gives the content a new URL alias
  await graphql('mutation($id: Int!) { updateContent(id: $id, fields: [{ identifier: "description", value: "<p>Changed by the e2e test.</p>", format: HTML }]) { status } }', { id: 53 });
  const deliveries = await mock.mock.webhooks.deliver(`${base}/api/revalidate`, { secret });
  check('webhook: signed content event 204', deliveries.length > 0 && deliveries.every((d) => d.status === 204), deliveries.map((d) => `${d.event} ${d.status}`).join(', '));
  let changed = false;
  for (let i = 0; i < 20 && !changed; i++) {
    changed = (await get('/about')).text.includes('Changed by the e2e test.');
    if (!changed) await new Promise((r) => setTimeout(r, 250));
  }
  check('webhook: the change shows on the next request', changed);

  // previews
  const draft = await graphql('mutation { updateContent(id: 51, fields: [{ identifier: "title", value: "Hello draft" }], publish: false) { version } }');
  const made = await graphql('mutation($id: Int!, $v: Int!) { createPreviewToken(id: $id, version: $v) { token } }', { id: 51, v: draft.updateContent.version });
  const token = made.createPreviewToken.token;
  const enter = await get(`/api/preview?token=${encodeURIComponent(token)}&to=${encodeURIComponent('/news/hello-world')}`);
  const setCookie = (enter.headers.getSetCookie?.() ?? []).join('\n');
  check('preview: redirect', enter.status >= 300 && enter.status < 400, String(enter.status));
  check('preview: to the page', new URL(enter.headers.get('location') ?? '', base).href === `${base}/news/hello-world`, enter.headers.get('location') ?? '');
  check('preview: HttpOnly cookie with the token', new RegExp(`exp_preview=${token.replace(/[.]/g, '\\.')};`).test(setCookie) && /HttpOnly/i.test(setCookie) && /SameSite=Lax/i.test(setCookie), setCookie.replace(token, '<token>'));
  check('preview: the redirect is not cached', /no-store/.test(enter.headers.get('cache-control') ?? ''));
  for (const evil of ['//evil.example/x', 'https://evil.example/', '/\\evil.example', '/..//evil.example']) {
    const r = await get(`/api/preview?token=${encodeURIComponent(token)}&to=${encodeURIComponent(evil)}`);
    const location = new URL(r.headers.get('location') ?? '/', base);
    check(`preview: ${evil} stays on the site`, location.origin === base, location.href);
  }
  const refused = await get('/api/preview?token=not-a-token');
  check('preview: an unknown token is refused', refused.status === 401 || refused.status === 400, String(refused.status));
  check('preview: a refused token sets no cookie', !(refused.headers.getSetCookie?.() ?? []).some((c) => c.startsWith('exp_preview=')));
  const cookie = cookieOf(enter.headers);
  const beforePreview = mark();
  const preview = await get('/news/hello-world', { Cookie: cookie });
  // the test of the forged previews below recognizes such a read: the real preview makes one
  check('preview page: read from the site with the token', requestsSince(beforePreview).some((x) => previewRead(x, [token])));
  check('preview page: 200', preview.status === 200, String(preview.status));
  check('preview page: the draft', preview.text.includes('Hello draft'));
  check('preview page: private, no-store', isPrivate(preview.headers), preview.headers.get('cache-control') ?? '');
  check('preview page: no cache tags', tagHeaders.every((h) => !preview.headers.has(h)), tagHeaders.filter((h) => preview.headers.has(h)).join(','));
  const published = await get('/news/hello-world');
  check('published page: no draft without the cookie', published.status === 200 && !published.text.includes('Hello draft') && published.text.includes('Hello world'));
  if (framework === 'next' || framework === 'nuxt') {
    // the token alone (no Next.js draft mode, no signature of this server), and a made-up cookie: the cached page,
    // and no request to the site that the cookie could have caused: none that carries the token or the made-up
    // value, asks for a preview, or reads the page. Any other request in the same moment (a retry still under way
    // elsewhere) is not the cookie's and is named in the result.
    await quiet();
    for (const [label, forged, value] of [['the token alone', `exp_preview=${token}`, token], ['a made-up cookie', `exp_preview=forged-token; exp_preview_sig=${'0'.repeat(64)}; __prerender_bypass=forged`, 'forged-token']]) {
      const before = mark();
      const r = await get('/news/hello-world', { Cookie: forged });
      await quiet(300, 3000);
      const seen = requestsSince(before);
      const caused = seen.filter((x) => previewRead(x, [value, token, 'forged']));
      // Next.js: a made-up draft-mode cookie reaches /exp-draft, which answers 404 (draft mode is not on) without a request
      const published = r.status === 200 && r.text.includes('Hello world') && !isPrivate(r.headers);
      const refused = framework === 'next' && label === 'a made-up cookie' && r.status === 404;
      check(`forged preview (${label}): ${refused ? '404, not the draft' : 'the cached published page'}`, (published || refused) && !r.text.includes('Hello draft'), `${r.status} ${r.headers.get('cache-control') ?? ''}`);
      const others = seen.filter((x) => !caused.includes(x));
      check(`forged preview (${label}): no request to the site`, caused.length === 0, `${caused.length} caused${caused.length ? `: ${caused.map(describe).join('; ')}` : ''}${others.length ? `; ${others.length} not the cookie's: ${others.map(describe).join('; ')}` : ''}`);
    }
  }
  const exit = await get('/api/preview/exit?to=%2Fnews%2Fhello-world', { Cookie: cookie });
  const cleared = (exit.headers.getSetCookie?.() ?? []).join('\n');
  check('preview exit: redirect to the page', exit.status >= 300 && exit.status < 400 && new URL(exit.headers.get('location') ?? '', base).pathname === '/news/hello-world');
  check('preview exit: the cookie is removed', /exp_preview=;/.test(cleared) && /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(cleared), cleared);
  const evilExit = await get('/api/preview/exit?to=%2F%2Fevil.example');
  check('preview exit: //evil.example stays on the site', new URL(evilExit.headers.get('location') ?? '/', base).origin === base);
  if (values.layouts) await checkLayouts({ base, mockUrl: mock.url, check, get, graphql, live: false });
  if (values.auth) await checkAuth({ base, mockUrl: mock.url, check, get, live: false, mock: mock.mock });
  if (values.forms) await checkForms({ base, check, get, live: false, mock: mock.mock, graphql });
  if (values.realtime) await checkRealtime({ base, check, get, live: false, mock: mock.mock });
  if (values.commerce) await checkCommerce({ base, check, get, live: false, mock: mock.mock });
  exitCode = failed === 0 ? 0 : 1;
  }
} catch (error) {
  results.push(`FAIL: ${error instanceof Error ? error.stack : String(error)}`);
} finally {
  try {
    process.kill(-server.pid, 'SIGTERM');
  } catch {
    // gone already
  }
  await mock.close();
}
console.log(`${framework} ${app} (${live ? 'live' : 'mock'})`);
console.log(results.join('\n'));
if (exitCode !== 0) console.log(`server log:\n${log.slice(-4000)}`);
console.log(exitCode === 0 ? `PASS: ${results.length} checks` : `FAIL: ${failed || 1} of ${results.length} checks`);
process.exit(exitCode);
