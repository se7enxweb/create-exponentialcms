// The checks of --layouts for scripts/e2e/server-check.mjs: the layout of a page rendered on the server, and, against
// the mock, an editor's whole way: /exp-edit refused without a sign-in, the sign-in through the site's web form
// (the mock's /oauth/authorize), the edit page, a draft written through the app's write proxy (not public), and
// Publish (public). The write proxy's refusals: no session, another origin, no X-Exp-Edit.
//
// Against a live site only the rendering and the refusals run: the editor's way needs an OAuth application on the
// site and, for the layout's own drafts, the kernel's layout editing API (pending until it is on the kernel's main).

import { URLSearchParams } from 'node:url';

/** The options of the mock's authorization server for an app at `base`. */
export function oauthOptions(base) {
  return {
    clients: [{ clientId: 'e2e-app', clientSecret: 'e2e-app-secret-not-a-real-one', redirectUris: [`${base}/auth/callback`] }],
    // the editor (--layouts) and a second user (--realtime: one user never sees another's events)
    users: [{ login: 'editor', password: 'e2e-editor-password', userId: 14 }, { login: 'member', password: 'e2e-member-password', userId: 15 }],
    // the site's social sign-in (user2fa/oauth/<provider>) for --auth
    social: { google: 'editor' },
  };
}

/** The variables of the app's editor sign-in against the mock. */
export function oauthEnv(base) {
  return {
    APP_URL: base,
    EXPONENTIAL_OAUTH_CLIENT_ID: 'e2e-app',
    EXPONENTIAL_OAUTH_CLIENT_SECRET: 'e2e-app-secret-not-a-real-one',
    AUTH_SECRET: 'e2e-auth-secret-0123456789-0123456789-0123456789',
  };
}

export class Jar {
  #cookies = new Map();
  take(headers) {
    for (const line of headers.getSetCookie?.() ?? []) {
      const [pair, ...attributes] = line.split(';');
      const at = pair.indexOf('=');
      const name = pair.slice(0, at).trim();
      const value = pair.slice(at + 1).trim();
      const gone = value === '' || attributes.some((a) => /^\s*max-age=0\s*$/i.test(a));
      if (gone) this.#cookies.delete(name);
      else this.#cookies.set(name, value);
    }
  }
  header() {
    return [...this.#cookies].map(([n, v]) => `${n}=${v}`).join('; ');
  }
  get size() {
    return this.#cookies.size;
  }
}

export const isPrivate = (headers) => /private/.test(headers.get('cache-control') ?? '') && /no-store/.test(headers.get('cache-control') ?? '');

export async function checkLayouts({ base, mockUrl, check, get, graphql, live }) {
  const home = await get('/');
  if (!live) {
    check('layouts: the front page renders its layout', /class="exp-layout"/.test(home.text) && /class="exp-zone exp-zone-main"/.test(home.text));
    check('layouts: a title block', home.text.includes('Welcome to the harbour'));
    check('layouts: a manual list with links to its items', home.text.includes('Latest stories') && /href="\/news\/hello-world"/.test(home.text));
    check('layouts: a block of a linked (shared) zone', home.text.includes('Example Ltd., Harbour Road 1'));
    check('layouts: no edit attributes on a public page', !/data-exp-(layout|block|content)=/.test(home.text));
    check('layouts: the HTML parameter of a block is never set as HTML', !home.text.includes('<strong>Example</strong>'));
  } else {
    check('layouts: the front page renders (with or without a layout)', home.status === 200, String(home.status));
  }

  // refusals: no sign-in, no session, another origin, no X-Exp-Edit
  const gate = await get('/exp-edit');
  if (live) {
    check('layouts: /exp-edit without a sign-in is not shown', gate.status === 503 || (gate.status >= 300 && gate.status < 400), String(gate.status));
    return;
  }
  check('layouts: /exp-edit without a sign-in goes to /auth/login', gate.status >= 300 && gate.status < 400 && /^\/auth\/login\?returnTo=%2Fexp-edit/.test(new URL(gate.headers.get('location') ?? '', base).pathname + new URL(gate.headers.get('location') ?? '', base).search), gate.headers.get('location') ?? String(gate.status));
  const editBody = (query, variables) => JSON.stringify({ query, variables });
  const post = (headers, body) => fetch(`${base}/api/exp-edit`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/json', ...headers }, body });
  const ping = editBody('{ siteaccess { name } }');
  const anonymous = await post({ Origin: base, 'X-Exp-Edit': '1' }, ping);
  check('write proxy: 401 without a session', anonymous.status === 401, String(anonymous.status));

  // the sign-in through the site's web form
  const jar = new Jar();
  const login = await get('/auth/login?returnTo=%2Fexp-edit');
  jar.take(login.headers);
  const authorize = new URL(login.headers.get('location') ?? '', base);
  check('sign-in: to the site\'s authorization view', login.status >= 300 && login.status < 400 && authorize.href.startsWith(`${mockUrl}/`) && /\/oauth\/authorize$/.test(authorize.pathname), authorize.href);
  check('sign-in: PKCE S256', authorize.searchParams.get('code_challenge_method') === 'S256');
  const form = await fetch(authorize, { redirect: 'manual' });
  const html = await form.text();
  check('sign-in: the site shows its login form', form.status === 200 && /name="password"/.test(html));
  const fields = new URLSearchParams();
  for (const m of html.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)">/g)) fields.set(m[1], m[2].replace(/&#(\d+);/g, (_, c) => String.fromCharCode(Number(c))));
  fields.set('login', 'editor');
  fields.set('password', 'e2e-editor-password');
  const signedIn = await fetch(authorize.origin + authorize.pathname, { method: 'POST', redirect: 'manual', body: fields });
  const callback = new URL(signedIn.headers.get('location') ?? '', base);
  check('sign-in: back to the app\'s callback', signedIn.status === 302 && callback.href.startsWith(`${base}/auth/callback?`), callback.href.replace(/code=[^&]+/, 'code=<code>'));
  const done = await get(callback.pathname + callback.search, { Cookie: jar.header() });
  jar.take(done.headers);
  check('sign-in: back to /exp-edit with a session', done.status >= 300 && done.status < 400 && new URL(done.headers.get('location') ?? '', base).pathname === '/exp-edit', `${done.status} ${done.headers.get('location') ?? ''}`);
  check('sign-in: the session cookie is HttpOnly and holds no token', (done.headers.getSetCookie?.() ?? []).some((c) => /HttpOnly/i.test(c)) && !jar.header().includes('mockat_'));

  // the edit page
  const edit = await get('/exp-edit', { Cookie: jar.header() });
  check('edit page: 200 for the editor', edit.status === 200, String(edit.status));
  const marker = edit.text.search(/data-exp-|no layout to edit|digest|Error/);
  check('edit page: the layout with the overlay\'s attributes', /data-exp-layout="29"/.test(edit.text) && /data-exp-field="title"/.test(edit.text), edit.text.slice(Math.max(0, marker - 100), marker + 300));
  check('edit page: private, no-store', isPrivate(edit.headers), edit.headers.get('cache-control') ?? '');
  check('edit page: no token or secret in the page', !/mockat_|mockrt_|e2e-app-secret|e2e-auth-secret/.test(edit.text));

  // the write proxy refuses other origins and requests without its header, even with the session
  const cross = await post({ Origin: 'https://evil.example', 'X-Exp-Edit': '1', Cookie: jar.header() }, ping);
  check('write proxy: another origin is refused', cross.status === 403, String(cross.status));
  const noHeader = await post({ Origin: base, Cookie: jar.header() }, ping);
  check('write proxy: without X-Exp-Edit refused', noHeader.status === 403, String(noHeader.status));

  // a draft, not public; then Publish, public
  const { node } = await graphql('{ node(urlAlias: "news/hello-world") { id name } }');
  const update = await post(
    { Origin: base, 'X-Exp-Edit': '1', Cookie: jar.header() },
    editBody('mutation Draft($id: Int!, $v: String!) { updateContent(id: $id, fields: [{ identifier: "title", value: $v }], publish: false) { status version } }', { id: node.id, v: 'Hello live edit' }),
  );
  jar.take(update.headers);
  const draft = (await update.json()).data?.updateContent;
  check('draft: written through the proxy as the editor', update.status === 200 && typeof draft?.version === 'number', JSON.stringify(draft));
  const byId = 'query Title($id: Int!) { content(id: $id) { ... on article { title } } }';
  const still = await graphql(byId, { id: node.id });
  check('draft: not public', still.content.title !== 'Hello live edit', still.content.title);
  const publish = await post(
    { Origin: base, 'X-Exp-Edit': '1', Cookie: jar.header() },
    editBody('mutation Publish($id: Int!, $version: Int!) { publishDraft(id: $id, version: $version) { status } }', { id: node.id, version: draft?.version ?? 0 }),
  );
  const published = (await publish.json()).data?.publishDraft;
  const after = await graphql(byId, { id: node.id });
  check('publish: public after Publish', published?.status !== undefined && after.content.title === 'Hello live edit', `${JSON.stringify(published)} ${after.content.title}`);

  // sign out. First the refusals: Astro, SvelteKit and the BFF refuse a POST from another origin, with or without
  // Fetch Metadata, and the session survives them
  for (const headers of [{ Origin: 'https://evil.example' }, { Origin: 'https://evil.example', 'Sec-Fetch-Site': 'cross-site' }]) {
    const refused = await fetch(`${base}/auth/logout`, { method: 'POST', redirect: 'manual', headers: { ...headers, Cookie: jar.header() } });
    check(`sign-out: a cross-site POST is refused (${Object.keys(headers).join(', ')})`, refused.status === 403, String(refused.status));
  }
  const kept = await get('/exp-edit', { Cookie: jar.header() });
  check('sign-out: the session survives the refused POSTs', kept.status === 200, String(kept.status));
  // then a same-origin POST that carries only Origin (no Sec-Fetch-Site, no body: a script, an older browser)
  const logout = await fetch(`${base}/auth/logout`, { method: 'POST', redirect: 'manual', headers: { Origin: base, Cookie: jar.header() } });
  const logoutText = logout.status >= 400 ? (await logout.text()).slice(0, 120) : '';
  jar.take(logout.headers);
  const again = await get('/exp-edit', { Cookie: jar.header() });
  const cleared = (logout.headers.getSetCookie?.() ?? []).map((c) => c.split(';').slice(0, 2).join(';').replace(/=[^;]{12,}/, '=<value>'));
  check('sign-out: an Origin-only same-origin POST signs out; /exp-edit asks for the sign-in again', again.status >= 300 && again.status < 400, `${again.status}; logout ${logout.status} ${logout.headers.get('location') ?? ''} ${JSON.stringify(cleared)} ${logoutText}`);
}
