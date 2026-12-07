import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { renderProject, type ProjectFile, type TemplateOptions } from '../src/templates.js';
import { optionBlocks, STARTERS, starterCodegenCommand } from '../src/starters.js';
import { STARTER_FILES } from '../src/generated/starter-files.js';
import { FULL_STACK_TYPESCRIPT, SDK_COMMITS } from '../src/sdk.js';
import type { FullStackFramework } from '../src/options.js';
import { checkRelativePath } from '../src/write.js';

const STARTER_NAMES: FullStackFramework[] = ['next', 'nuxt', 'sveltekit', 'astro'];
const base: Omit<TemplateOptions, 'framework'> = {
  name: 'my-site', url: 'http://localhost:8080', siteaccess: 'site',
  codegen: true, webhooks: true, aiTools: false, packageManager: 'npm', sdkSource: 'npm',
};

function render(framework: FullStackFramework, extra: Partial<TemplateOptions> = {}): ProjectFile[] {
  return renderProject({ ...base, framework, ...extra });
}
function file(files: ProjectFile[], path: string): string {
  const found = files.find((f) => f.path === path);
  assert.ok(found, `missing ${path}`);
  return found.content;
}
type Pkg = { scripts: Record<string, string>; dependencies: Record<string, string>; devDependencies: Record<string, string>; engines: { node: string } };
const pkgOf = (files: ProjectFile[]): Pkg => JSON.parse(file(files, 'package.json')) as Pkg;
const CODE = /\.(ts|tsx|mts|mjs|js|vue|svelte|astro)$/;
/** The code of a file without its comment lines (comments explain the public prefixes; code must not use them). */
const codeOf = (text: string): string => text.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*|<!--|\{\/\*)/.test(l)).join('\n');

test('src/generated/starter-files.ts is the files of templates/ (run node scripts/embed-templates.mjs after a change)', async () => {
  const root = join(process.cwd(), 'templates');
  async function list(dir: string): Promise<string[]> {
    const out: string[] = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) out.push(...(await list(path)));
      else out.push(path);
    }
    return out;
  }
  const names = ['shared', ...STARTER_NAMES] as const;
  const groups = [
    ...names.map((g) => [g, g] as const),
    ...(['session', 'layouts', 'auth', 'forms', 'realtime', 'commerce'] as const).flatMap((o) => names.map((g) => [`${o}-${g}` as const, `${o}/${g}`] as const)),
  ];
  for (const [group, dir] of groups) {
    const paths = (await list(join(root, dir))).map((p) => relative(join(root, dir), p).split('\\').join('/')).sort();
    assert.deepEqual(Object.keys(STARTER_FILES[group]).sort(), paths, group);
    for (const path of paths) assert.equal(STARTER_FILES[group][path], await readFile(join(root, dir, path), 'utf8'), `${group}/${path}`);
  }
});

test('every starter: the routes of the brief, safe paths, the shared query and the generated types where codegen writes them', () => {
  const routes: Record<FullStackFramework, string[]> = {
    next: ['src/app/[[...path]]/page.tsx', 'src/app/not-found.tsx', 'src/app/api/revalidate/route.ts', 'src/app/api/preview/route.ts', 'src/app/api/preview/exit/route.ts', 'src/proxy.ts'],
    nuxt: ['app/pages/[...path].vue', 'server/api/page.get.ts', 'server/api/revalidate.post.ts', 'server/api/preview.get.ts', 'server/api/preview/exit.get.ts'],
    sveltekit: ['src/routes/[...path]/+page.server.ts', 'src/routes/[...path]/+page.svelte', 'src/hooks.server.ts', 'src/routes/api/revalidate/+server.ts', 'src/routes/api/preview/+server.ts', 'src/routes/api/preview/exit/+server.ts'],
    astro: ['src/pages/[...path].astro', 'src/pages/archive.astro', 'src/content.config.ts', 'src/pages/api/revalidate.ts', 'src/pages/api/preview.ts', 'src/pages/api/preview/exit.ts'],
  };
  for (const framework of STARTER_NAMES) {
    const spec = STARTERS[framework];
    const files = render(framework);
    for (const f of files) checkRelativePath(f.path);
    for (const path of routes[framework]) file(files, path);
    const content = file(files, `${spec.contentDir}/content.ts`);
    const types = file(files, spec.typesFile);
    assert.match(types, /export type AnyContent = /);
    assert.match(types, /export interface article extends Exp\.ContentBase/);
    // content.ts imports the generated module exactly where codegen writes it
    const target = /^import type \{ AnyContent, article, folder, image \} from '([^']+)';$/m.exec(content)?.[1];
    assert.ok(target, framework);
    assert.equal(join(spec.contentDir, target).split('\\').join('/'), spec.typesFile.replace(/\.ts$/, ''), framework);
    assert.equal(pkgOf(files).scripts['codegen'], starterCodegenCommand({ framework, url: 'http://localhost:8080', siteaccess: 'site' }));
    assert.match(pkgOf(files).scripts['codegen'] ?? '', new RegExp(`--out ${spec.typesFile.replace(/\./g, '\\.')}$`));
    // values as variables, never pasted into the document
    assert.match(content, /node\(urlAlias: \$alias\)/);
    assert.match(content, /preview\(token: \$token\) @include\(if: \$preview\)/);
  }
});

test('every starter: no key and no server variable in code that runs in the browser', () => {
  const serverVariable = /EXPONENTIAL_(URL|SITEACCESS|READ_KEY|WEBHOOK_SECRET|SECTION_ID|API_KEY)|process\.env|\$app\/env\/private|\$env\/|astro:env\/server/;
  const publicPrefix = /\b(NEXT_PUBLIC_|NUXT_PUBLIC_|PUBLIC_|VITE_)[A-Z_]*/;
  for (const framework of STARTER_NAMES) {
    for (const [aiTools, layouts, auth, forms, realtime, commerce] of [[false, false, false, false, false, false], [true, false, false, false, false, false], [false, true, false, false, false, false], [false, false, true, false, false, false], [false, true, true, false, false, false], [false, false, false, true, false, false], [false, true, true, true, false, false], [false, false, false, false, true, false], [false, true, true, true, true, false], [false, false, false, false, false, true], [false, true, true, true, true, true]] as const) {
      for (const sdkSource of ['npm', 'github'] as const) {
        const spec = STARTERS[framework];
        const files = render(framework, { aiTools, layouts, auth, forms, realtime, commerce, sdkSource });
        for (const f of files) {
          assert.doesNotMatch(f.content, /expk_[A-Za-z0-9]/, `${framework} ${f.path} holds a key`);
          assert.doesNotMatch(f.content, new RegExp(['eZ', 'Publish'].join(' ')), 'the old product name');
          assert.doesNotMatch(f.content, /alpha\.se7enx|se7enx\.com\/|\.my\.se7enx/, `${f.path}: an internal host`);
          if (f.path === 'README.md' || f.path === '.env.example' || f.path === '.env.local' || f.path === '.env') continue;
          assert.doesNotMatch(codeOf(f.content), publicPrefix, `${framework} ${f.path}: a public variable`);
          if (CODE.test(f.path) && serverVariable.test(codeOf(f.content))) {
            assert.match(f.path, spec.serverOnly, `${framework} ${f.path} reads a server variable but may run in the browser`);
          }
        }
        // what the browser runs never imports the module that holds the client and its key
        for (const f of files.filter((x) => /\.(vue|svelte)$/.test(x.path) || x.path.startsWith('app/'))) {
          assert.doesNotMatch(f.content, /exponential\/client|server\//, `${framework} ${f.path}`);
        }
        const env = file(files, '.env.example');
        for (const name of ['EXPONENTIAL_URL', 'EXPONENTIAL_SITEACCESS', 'EXPONENTIAL_READ_KEY', 'EXPONENTIAL_WEBHOOK_SECRET']) {
          assert.match(env, new RegExp(`^${name}=`, 'm'), `${framework}: ${name} in .env.example`);
          assert.match(file(files, spec.envFile), new RegExp(`^${name}=`, 'm'));
        }
        assert.match(file(files, spec.envFile), /^EXPONENTIAL_URL=http:\/\/localhost:8080$/m);
        assert.match(file(files, spec.envFile), /^EXPONENTIAL_READ_KEY=$/m);
        assert.match(file(files, spec.envFile), /^EXPONENTIAL_WEBHOOK_SECRET=$/m);
        assert.match(file(files, '.gitignore'), /^\.env$/m);
        assert.match(file(files, '.gitignore'), /^\*\.local$/m);
      }
    }
  }
});

test('every starter: the webhook route verifies the signature over the raw body; previews are private and redirect on the site', () => {
  const hook: Record<FullStackFramework, [string, RegExp]> = {
    next: ['src/app/api/revalidate/route.ts', /createRevalidateHandler\(/],
    nuxt: ['server/api/revalidate.post.ts', /createWebhookReceiver\(/],
    sveltekit: ['src/routes/api/revalidate/+server.ts', /exponentialWebhookHandler\(/],
    astro: ['src/pages/api/revalidate.ts', /exponentialWebhookEndpoint\(/],
  };
  const preview: Record<FullStackFramework, [string, RegExp]> = {
    next: ['src/app/api/preview/route.ts', /createPreviewHandler\(\{ client: exponential\(\), draftMode \}\)/],
    nuxt: ['server/api/preview.get.ts', /createPreviewHandler\(\{ client: exponential\(\) \}\)/],
    sveltekit: ['src/routes/api/preview/+server.ts', /exponentialPreviewHandler\(\{ client: exponential\(\) \}\)/],
    astro: ['src/pages/api/preview.ts', /createPreviewHandler\(\{ client: exponential\(\) \}\)/],
  };
  for (const framework of STARTER_NAMES) {
    const files = render(framework);
    const [hookFile, hookCall] = hook[framework];
    const route = file(files, hookFile);
    assert.match(route, hookCall);
    assert.match(route, /EXPONENTIAL_WEBHOOK_SECRET/);
    assert.match(route, /status: 503/, 'no secret: refused, never unsigned');
    // the body is never parsed before the check (a re-serialized body breaks the HMAC)
    assert.doesNotMatch(route, /\.json\(\)|readBody\(|JSON\.parse/);
    const [previewFile, previewCall] = preview[framework];
    assert.match(file(files, previewFile), previewCall);
    const all = files.map((f) => f.content).join('\n');
    assert.match(all, /private, no-store/);
    assert.match(all, /safeRedirectPath|createPreviewExitHandler/);
  }
  // Next.js: draft requests never reach the cached pages, unknown aliases answer 404 before streaming
  const next = render('next');
  assert.match(file(next, 'src/app/[[...path]]/page.tsx'), /'use cache';[\s\S]*cacheTag\(\.\.\.tagsOf\(loaded\)\)/);
  assert.match(file(next, 'src/app/[[...path]]/page.tsx'), /export const ensureStatic = 'navigation';/);
  // the proxy needs the token and Next.js draft mode; it leaves out the API, /exp-draft itself, assets and files
  assert.match(file(next, 'src/proxy.ts'), /\{ type: 'cookie', key: 'exp_preview' \},\s*\{ type: 'cookie', key: '__prerender_bypass' \}/);
  assert.ok(file(next, 'src/proxy.ts').includes(String.raw`'/((?!api/|exp-draft(?:/|$)|_next/|favicon\\.ico|.*\\.[a-z0-9]+$).*)'`));
  assert.match(file(next, 'src/app/exp-draft/[[...path]]/page.tsx'), /if \(!\(await draftMode\(\)\)\.isEnabled\) notFound\(\);\n {2}return \(\n {4}<Suspense/);
  assert.equal(next.some((f) => f.path === 'next-env.d.ts'), false, 'next-env.d.ts is generated and ignored, as in the Next.js default');
  assert.match(file(next, '.gitignore'), /^next-env\.d\.ts$/m);
  assert.match(file(next, 'src/app/api/revalidate/route.ts'), /revalidateTag\(tag, \{ expire: 0 \}\)/);
  assert.match(file(next, 'next.config.ts'), /cacheComponents: true/);
  // Next.js: rich text and images through the server-safe entry of @exponentialcms/react, in a server component
  const view = file(next, 'src/exponential/view.tsx');
  assert.match(view, /^import \{ ExpImage, RichText \} from '@exponentialcms\/react\/server';$/m);
  assert.doesNotMatch(view, /'use client'|dangerouslySetInnerHTML|richTextHtml|pageImage|from '@exponentialcms\/react';/);
  assert.match(view, /<RichText xml=\{body\.xml\}/);
  assert.match(view, /<ExpImage image=\{image\} alias=\{IMAGE_ALIAS\} srcSetAliases=\{SRCSET_ALIASES\}/);
  assert.ok('@exponentialcms/react' in pkgOf(next).dependencies);
  // Nuxt: the Nitro storage tag index; the cache is bypassed only for a preview cookie this server signed; 502 when
  // the site cannot be read
  const nuxt = render('nuxt');
  const page = file(nuxt, 'server/api/page.get.ts');
  assert.match(page, /tagIndex\(\)\.remember\(key, loaded\.cacheTags\)/);
  assert.match(page, /verifiedPreviewToken\(getCookie\(event, PREVIEW_COOKIE\), getCookie\(event, PREVIEW_SIGNATURE_COOKIE\)\)/);
  assert.match(page, /statusCode: 502/);
  assert.match(file(nuxt, 'server/exponential/preview.ts'), /timingSafeEqual/);
  assert.match(file(nuxt, 'server/api/preview.get.ts'), /PREVIEW_SIGNATURE_COOKIE/);
  assert.match(file(nuxt, 'server/api/preview/exit.get.ts'), /PREVIEW_SIGNATURE_COOKIE\}=; Path=\/; HttpOnly; SameSite=Lax; Max-Age=0/);
  assert.match(file(nuxt, 'app/pages/[...path].vue'), /if \(error\.value\) \{[\s\S]*statusCode: 502/);
  assert.match(file(nuxt, '.env.example'), /^EXPONENTIAL_PREVIEW_SECRET=$/m);
  // SvelteKit: the handle hooks
  assert.match(file(render('sveltekit'), 'src/hooks.server.ts'), /export const handle = exponentialHandle\(\)/);
  // Astro: the content loader with a page size the API accepts, and the tag header
  const astro = render('astro');
  assert.match(file(astro, 'src/content.config.ts'), /exponentialLoader\(\{[^}]*pageSize: 50/);
  assert.match(file(astro, 'src/pages/[...path].astro'), /cacheTagHeader\(\[loaded\]\)/);
});

test('every starter: current framework versions pinned to ranges, TypeScript 6, the adapter of the framework', () => {
  const frameworkDeps: Record<FullStackFramework, string[]> = {
    next: ['next', 'react', 'react-dom'],
    nuxt: ['nuxt', 'vue', 'vue-router'],
    sveltekit: ['@sveltejs/kit', '@sveltejs/adapter-node', 'svelte', 'vite'],
    astro: ['astro', '@astrojs/node'],
  };
  for (const framework of STARTER_NAMES) {
    for (const sdkSource of ['npm', 'github'] as const) {
      const pkg = pkgOf(render(framework, { sdkSource }));
      const all = { ...pkg.dependencies, ...pkg.devDependencies };
      for (const name of frameworkDeps[framework]) assert.match(all[name] ?? '', /^\^\d+\.\d+\.\d+$/, `${framework} ${name}`);
      assert.equal(all['typescript'], FULL_STACK_TYPESCRIPT);
      for (const name of ['client', 'richtext', framework]) assert.ok(`@exponentialcms/${name}` in pkg.dependencies, `${framework} ${name}`);
      for (const name of ['codegen', 'datatypes']) assert.ok(`@exponentialcms/${name}` in pkg.devDependencies, `${framework} ${name}`);
      for (const [name, spec] of Object.entries(all).filter(([n]) => n.startsWith('@exponentialcms/'))) {
        if (sdkSource === 'npm') assert.equal(spec, '^1.0.0');
        else assert.equal(spec, `github:se7enxweb/exponentialcms-${name.slice(16)}#${SDK_COMMITS[name.slice(16) as keyof typeof SDK_COMMITS]}`);
      }
      for (const script of ['dev', 'build', 'start', 'typecheck', 'codegen']) assert.ok(pkg.scripts[script], `${framework} ${script}`);
      assert.match(pkg.engines.node, /^(>=|\^)\d+\.\d+\.\d+/);
    }
  }
});

test('every starter: --layouts adds the layout view, the edit page, the sign-in and the write proxy', () => {
  const editRoutes: Record<FullStackFramework, string[]> = {
    next: ['src/exponential/blocks.tsx', 'src/app/exp-edit/[[...path]]/page.tsx', 'src/app/api/exp-edit/route.ts', 'src/app/auth/[...auth]/route.ts'],
    nuxt: ['app/components/ExpLayout.vue', 'app/pages/exp-edit/[...path].vue', 'server/api/exp-edit.post.ts', 'server/routes/auth/[...].ts', 'server/middleware/session.ts'],
    sveltekit: ['src/lib/Layout.svelte', 'src/lib/Block.svelte', 'src/hooks.server.ts', 'src/routes/exp-edit/[...path]/+page.svelte', 'src/routes/api/exp-edit/+server.ts'],
    astro: ['src/components/ExpLayout.astro', 'src/pages/exp-edit/[...path].astro', 'src/pages/api/exp-edit.ts', 'src/pages/auth/[...auth].ts', 'src/middleware.ts'],
  };
  for (const framework of STARTER_NAMES) {
    const spec = STARTERS[framework];
    const plain = render(framework);
    assert.ok(!plain.some((f) => f.path.includes('exp-edit')), `${framework}: nothing of --layouts without it`);
    const files = render(framework, { layouts: true });
    for (const path of [...editRoutes[framework], `${spec.layoutsDirs.browser}/layout.ts`, `${spec.layoutsDirs.browser}/live-edit.ts`, `${spec.layoutsDirs.server}/editor-auth.ts`, `${spec.layoutsDirs.server}/edit-proxy.ts`]) {
      file(files, path);
    }
    const deps = pkgOf(files).dependencies;
    for (const name of ['layouts', 'auth', 'write', 'query']) assert.ok(`@exponentialcms/${name}` in deps, `${framework}: ${name}`);
    for (const name of ['APP_URL', 'EXPONENTIAL_OAUTH_CLIENT_ID', 'EXPONENTIAL_OAUTH_CLIENT_SECRET', 'AUTH_SECRET']) {
      assert.match(file(files, '.env.example'), new RegExp(`^${name}=$|^${name}=http`, 'm'), `${framework}: ${name}`);
      assert.match(file(files, spec.envFile), new RegExp(`^${name}=`, 'm'), `${framework}: ${name}`);
    }
    // the browser modules write through the proxy only, never to the site with a token
    const live = file(files, `${spec.layoutsDirs.browser}/live-edit.ts`);
    assert.match(live, /'\/api\/exp-edit'/);
    assert.doesNotMatch(live, /accessToken|Authorization|apiKey\(/);
    const proxy = file(files, `${spec.layoutsDirs.server}/edit-proxy.ts`);
    assert.match(proxy, /x-exp-edit/);
    assert.match(proxy, /origin !== new URL\(options\.appUrl\)\.origin/);
    const readme = file(files, 'README.md');
    for (const topic of ['## Exponential Layouts and live edit', 'draft', 'Publish', 'two-step sign-in', '/api/exp-edit', 'exp-layout-<id>']) assert.ok(readme.includes(topic), `${framework} README: ${topic}`);
  }
});

test('every starter: --auth adds the account page, the sign-in once, social sign-in and the external provider', () => {
  const accountRoutes: Record<FullStackFramework, string[]> = {
    next: ['src/app/account/page.tsx', 'src/app/auth/[...auth]/route.ts', 'src/proxy.ts'],
    nuxt: ['app/pages/account.vue', 'server/api/account.get.ts', 'server/routes/auth/[...].ts', 'server/middleware/session.ts'],
    sveltekit: ['src/routes/account/+page.svelte', 'src/routes/account/+page.server.ts', 'src/hooks.server.ts'],
    astro: ['src/pages/account.astro', 'src/pages/auth/[...auth].ts'],
  };
  for (const framework of STARTER_NAMES) {
    const spec = STARTERS[framework];
    assert.ok(!render(framework).some((f) => f.path.includes('account')), `${framework}: nothing of --auth without it`);
    for (const layouts of [false, true]) {
      const files = render(framework, { auth: true, layouts });
      for (const path of [...accountRoutes[framework], `${spec.layoutsDirs.server}/account.ts`, `${spec.layoutsDirs.server}/editor-auth.ts`, `${spec.layoutsDirs.server}/session.ts`]) file(files, path);
      assert.equal(new Set(files.map((f) => f.path)).size, files.length, `${framework}: every file once`);
      // no option marker is left, and each option's part is there only with the option
      for (const f of files) assert.doesNotMatch(f.content, /@exp-(if|endif)/, `${framework} ${f.path}`);
      const joined = files.map((f) => f.content).join('\n');
      assert.equal(files.some((f) => f.path.includes('exp-edit')), layouts, `${framework}: /exp-edit only with --layouts`);
      assert.match(joined, /handleOidc/);
      const deps = pkgOf(files).dependencies;
      assert.ok('@exponentialcms/auth' in deps);
      assert.equal('@exponentialcms/layouts' in deps, layouts);
      for (const name of ['APP_URL', 'AUTH_SECRET', 'EXPONENTIAL_SOCIAL_PROVIDERS', 'EXPONENTIAL_OIDC_ISSUER', 'EXPONENTIAL_OIDC_CLIENT_ID', 'EXPONENTIAL_OIDC_CLIENT_SECRET']) {
        assert.match(file(files, '.env.example'), new RegExp(`^${name}=`, 'm'), `${framework}: ${name}`);
        assert.equal((file(files, spec.envFile).match(new RegExp(`^${name}=`, 'gm')) ?? []).length, 1, `${framework}: ${name} once`);
      }
      // the site's own pages: never a password or code form in the app
      const account = file(files, `${spec.layoutsDirs.server}/account.ts`);
      assert.match(account, /accountLinks\(server\)/);
      assert.match(account, /fetchCurrentUser/);
      assert.doesNotMatch(joined, /type="password"|grant_type=password/i);
      const readme = file(files, 'README.md');
      for (const topic of ['## Sign-in and the account page', 'user2fa/oauth/<key>', 'EXPONENTIAL_OIDC_ISSUER', 'never\nthrough the API']) assert.ok(readme.includes(topic), `${framework} README: ${topic}`);
    }
    // --layouts alone: the sign-in without the account parts
    const editOnly = render(framework, { layouts: true }).map((f) => f.content).join('\n');
    assert.doesNotMatch(editOnly, /handleOidc|EXPONENTIAL_OIDC|accountEnv/);
  }
});

test('every starter: --realtime adds the stream proxy, the feed and /live, with the sign-in once and no token in the browser', () => {
  const routes: Record<FullStackFramework, string[]> = {
    next: ['src/app/api/exp-live/route.ts', 'src/app/live/page.tsx', 'src/exponential/live.ts', 'src/exponential/live-view.tsx'],
    nuxt: ['server/api/exp-live.ts', 'server/exponential/live.ts', 'app/pages/live.vue', 'app/components/ExpLiveFeed.vue'],
    sveltekit: ['src/routes/api/exp-live/+server.ts', 'src/routes/live/+page.svelte', 'src/lib/server/live.ts', 'src/lib/LiveFeed.svelte'],
    astro: ['src/pages/api/exp-live.ts', 'src/pages/live.astro', 'src/exponential/live.ts'],
  };
  for (const framework of STARTER_NAMES) {
    const spec = STARTERS[framework];
    const plain = render(framework);
    assert.ok(!plain.some((f) => /exp-live|live-(proxy|feed)/.test(f.path)), `${framework}: nothing of --realtime without it`);
    assert.ok(!('@exponentialcms/realtime' in pkgOf(plain).dependencies), `${framework}: no realtime without it`);
    for (const [layouts, auth] of [[false, false], [true, false], [false, true], [true, true]] as const) {
      const files = render(framework, { realtime: true, layouts, auth });
      for (const path of [...routes[framework], `${spec.layoutsDirs.server}/live-proxy.ts`, `${spec.layoutsDirs.browser}/live-feed.ts`, `${spec.layoutsDirs.server}/editor-auth.ts`]) file(files, path);
      assert.equal(new Set(files.map((f) => f.path)).size, files.length, `${framework}: every file once`);
      for (const f of files) assert.doesNotMatch(f.content, /@exp-(if|endif)/, `${framework} ${f.path}`);
      const pkg = pkgOf(files);
      assert.ok('@exponentialcms/realtime' in pkg.dependencies && '@exponentialcms/auth' in pkg.dependencies, `${framework}: realtime and the sign-in`);
      const proxy = file(files, `${spec.layoutsDirs.server}/live-proxy.ts`);
      assert.match(proxy, /'X-Accel-Buffering': 'no'/);
      assert.match(proxy, /'Cache-Control': 'no-store'/);
      assert.match(proxy, /Authorization: `Bearer \$\{session\.tokens\.accessToken\}`/);
      assert.match(proxy, /options\.notifications \? LIVE_SUBSCRIPTION_WITH_NOTIFICATIONS : LIVE_SUBSCRIPTION;/, 'the subscription is fixed on the server');
      assert.match(proxy, /query: subscription\.document/);
      assert.match(proxy, /extraKinds: \['mutation', 'notification\.created'\]/, 'notification.created of the feature set notifications');
      assert.match(proxy, /' data \{ name value values \} \} \}'/, 'the fields of a notification');
      assert.ok(files.some((f) => /notifications: notificationsOn\(/.test(f.content)), `${framework}: EXPONENTIAL_LIVE_NOTIFICATIONS read on the server`);
      const feed = file(files, `${spec.layoutsDirs.browser}/live-feed.ts`);
      assert.doesNotMatch(feed, /Authorization|accessToken|Bearer/, `${framework}: no token in the browser`);
      assert.match(feed, /LIVE_ROUTE = '\/api\/exp-live'/);
      const env = file(files, '.env.example');
      for (const name of ['APP_URL', 'EXPONENTIAL_OAUTH_CLIENT_ID', 'EXPONENTIAL_OAUTH_CLIENT_SECRET', 'AUTH_SECRET', 'EXPONENTIAL_LIVE_NOTIFICATIONS']) {
        assert.equal((env.match(new RegExp(`^${name}=`, 'gm')) ?? []).length, 1, `${framework}: ${name} once in .env.example`);
      }
      assert.match(file(files, 'README.md'), /feature set\s+`notifications` of Exponential 6\.0\.15 or later/);
      assert.match(file(files, 'README.md'), /## Live events[\s\S]*X-Accel-Buffering: no[\s\S]*output_buffering/);
    }
  }
});

test('every starter: --commerce adds the basket and checkout routes, the price view and /basket, with the sign-in once; the basket token never in the browser, no card field', () => {
  const routes: Record<FullStackFramework, string[]> = {
    next: ['src/app/api/exp-basket/route.ts', 'src/app/api/exp-checkout/route.ts', 'src/app/basket/page.tsx', 'src/exponential/commerce-env.ts', 'src/exponential/price-view.tsx'],
    nuxt: ['server/api/exp-basket.ts', 'server/api/exp-checkout.ts', 'server/api/exp-price.get.ts', 'server/api/exp-basket-view.get.ts', 'server/exponential/commerce-env.ts', 'app/components/ExpPrice.vue', 'app/pages/basket.vue'],
    sveltekit: ['src/routes/api/exp-basket/+server.ts', 'src/routes/api/exp-checkout/+server.ts', 'src/routes/basket/+page.server.ts', 'src/routes/basket/+page.svelte', 'src/lib/server/commerce-env.ts', 'src/lib/ExpPrice.svelte'],
    astro: ['src/pages/api/exp-basket.ts', 'src/pages/api/exp-checkout.ts', 'src/pages/basket.astro', 'src/exponential/commerce-env.ts'],
  };
  const viewDir: Record<FullStackFramework, string> = { next: 'src/exponential', nuxt: 'shared/exponential', sveltekit: 'src/lib/exponential', astro: 'src/exponential' };
  for (const framework of STARTER_NAMES) {
    const spec = STARTERS[framework];
    const plain = render(framework);
    assert.ok(!plain.some((f) => /basket|commerce|exp-price|ExpPrice|price-view/.test(f.path)), `${framework}: nothing of --commerce without it`);
    assert.doesNotMatch(plain.map((f) => f.content).join('\n'), /COMMERCE_SECRET|priceForPage|ExpPrice|basketPageCookies/, `${framework}: no shop code without --commerce`);
    assert.ok(!('@exponentialcms/commerce' in pkgOf(plain).dependencies), `${framework}: no commerce without it`);
    for (const [layouts, auth, forms] of [[false, false, false], [true, false, false], [false, true, true], [true, true, true]] as const) {
      const files = render(framework, { commerce: true, layouts, auth, forms });
      for (const path of [...routes[framework], `${spec.layoutsDirs.server}/commerce.ts`, `${viewDir[framework]}/commerce-view.ts`, `${spec.layoutsDirs.server}/editor-auth.ts`]) file(files, path);
      assert.equal(new Set(files.map((f) => f.path)).size, files.length, `${framework}: every file once`);
      for (const f of files) assert.doesNotMatch(f.content, /@exp-(if|endif)/, `${framework} ${f.path}`);
      const pkg = pkgOf(files);
      assert.ok('@exponentialcms/commerce' in pkg.dependencies && '@exponentialcms/auth' in pkg.dependencies, `${framework}: commerce and the sign-in`);
      const shop = file(files, `${spec.layoutsDirs.server}/commerce.ts`);
      assert.match(shop, /export const BASKET_COOKIE = '__Host-exp_basket';/);
      assert.match(shop, /HttpOnly; Secure; SameSite=Lax/, 'the basket cookie: HttpOnly, Secure, SameSite');
      assert.match(shop, /memoryBasketStore\(/, 'the token is kept on the server');
      assert.match(shop, /globalThis as typeof globalThis/, 'one store for the routes and the pages');
      assert.match(shop, /BASKET_BODY_LIMIT = 16 \* 1024/);
      assert.match(shop, /request\.headers\.get\('origin'\) !== new URL\(env\.APP_URL\)\.origin/, 'Origin = APP_URL');
      assert.match(shop, /if \(request\.method !== 'POST'\) return plain\(405/);
      assert.match(shop, /if \(!allowed\.includes\(name\)/, 'only the named fields: no price, no customer group from a request');
      assert.match(shop, /status: 303, headers/, 'checkout answers 303 to the hosted page');
      assert.match(shop, new RegExp(`from '${(framework === 'nuxt' ? '../../shared/exponential' : framework === 'sveltekit' ? '../exponential' : '.').replace(/\./g, '\\.')}/commerce-view';`));
      // the browser side: the views and pages hold no token, no server variable and no card field
      for (const f of files.filter((x) => /commerce-view|price-view|ExpPrice|basket\.(vue|astro)|basket\/(page\.tsx|\+page\.svelte)|ContentView|view\.tsx|\+page\.svelte/.test(x.path))) {
        assert.doesNotMatch(codeOf(f.content), /store\.get|createBasket|accessToken|COMMERCE_SECRET/, `${framework} ${f.path}`);
        assert.doesNotMatch(f.content, /name="(card|cc|cvc|cvv|pan|cardnumber)|autoComplete="cc-|autocomplete="cc-/i, `${framework} ${f.path}: a card field`);
      }
      const env = file(files, '.env.example');
      for (const name of ['APP_URL', 'AUTH_SECRET', 'COMMERCE_SECRET', 'EXPONENTIAL_PRODUCT_CLASSES', 'EXPONENTIAL_PAYMENT_HOSTS', 'COMMERCE_LOCALE']) {
        assert.equal((env.match(new RegExp(`^${name}=`, 'gm')) ?? []).length, 1, `${framework}: ${name} once in .env.example`);
        assert.match(file(files, spec.envFile), new RegExp(`^${name}=`, 'm'), `${framework}: ${name} in ${spec.envFile}`);
      }
      assert.match(file(files, 'README.md'), /## Shop[\s\S]*__Host-exp_basket[\s\S]*never shows, takes or stores card data[\s\S]*the feature set `commerce` of Exponential 6\.0\.15 or later/);
    }
  }
  // the session flag: the sign-in files come with --commerce alone
  for (const framework of STARTER_NAMES) {
    const files = render(framework, { commerce: true });
    assert.ok(files.some((f) => /editor-auth\.ts$/.test(f.path)), `${framework}: the sign-in with --commerce`);
  }
});

test('every starter: --forms adds the form route, the form view and the forms module, never a hidden field', () => {
  const formRoutes: Record<FullStackFramework, string[]> = {
    next: ['src/app/api/exp-form/route.ts', 'src/exponential/forms-env.ts', 'src/exponential/form-status.tsx'],
    nuxt: ['server/api/exp-form.ts', 'server/api/exp-form-definition.get.ts', 'server/exponential/forms-env.ts', 'app/components/ExpForm.vue'],
    sveltekit: ['src/routes/api/exp-form/+server.ts', 'src/lib/server/forms-env.ts', 'src/lib/ExpForm.svelte'],
    astro: ['src/pages/api/exp-form.ts', 'src/exponential/forms-env.ts'],
  };
  const viewDir: Record<FullStackFramework, string> = { next: 'src/exponential', nuxt: 'shared/exponential', sveltekit: 'src/lib/exponential', astro: 'src/exponential' };
  for (const framework of STARTER_NAMES) {
    const spec = STARTERS[framework];
    const plain = render(framework);
    assert.ok(!plain.some((f) => /exp-form|forms/.test(f.path)), `${framework}: nothing of --forms without it`);
    assert.doesNotMatch(plain.map((f) => f.content).join('\n'), /FORMS_SECRET|formForPage|ExpForm/, `${framework}: no forms code without --forms`);
    assert.ok('@exponentialcms/api' in pkgOf(plain).devDependencies, `${framework}: api is a devDependency without --forms`);
    for (const [layouts, auth] of [[false, false], [true, false], [false, true], [true, true]] as const) {
      const files = render(framework, { forms: true, layouts, auth });
      for (const path of [...formRoutes[framework], `${spec.layoutsDirs.server}/forms.ts`, `${viewDir[framework]}/form-view.ts`]) file(files, path);
      assert.equal(new Set(files.map((f) => f.path)).size, files.length, `${framework}: every file once`);
      for (const f of files) assert.doesNotMatch(f.content, /@exp-(if|endif)/, `${framework} ${f.path}`);
      const pkg = pkgOf(files);
      assert.ok('@exponentialcms/forms' in pkg.dependencies, `${framework}: forms`);
      assert.ok('@exponentialcms/api' in pkg.dependencies && !('@exponentialcms/api' in pkg.devDependencies), `${framework}: api at run time`);
      // forms.ts finds form-view.ts where the framework put it
      const forms = file(files, `${spec.layoutsDirs.server}/forms.ts`);
      const target = /^import type \{[^}]+\} from '([^']+)';$/m.exec(forms.split('\n').filter((l) => l.includes('form-view')).join('\n'))?.[1];
      assert.ok(target, framework);
      assert.equal(join(spec.layoutsDirs.server, target).split('\\').join('/'), `${viewDir[framework]}/form-view`, framework);
      // only the definition's fields are sent; the body limit, the token and the Origin are checked
      assert.match(forms, /parseFormData\(loaded\.form, posted\)/);
      assert.match(forms, /submitContractForm\(api\(env\), token\.nodeId, loaded\.form, values\)/);
      assert.match(forms, /FORM_BODY_LIMIT = 64 \* 1024/);
      assert.match(forms, /timingSafeEqual/);
      assert.match(forms, /request\.headers\.get\('origin'\) !== new URL\(env\.APP_URL\)\.origin/);
      const env = file(files, '.env.example');
      for (const name of ['APP_URL', 'FORMS_SECRET', 'EXPONENTIAL_FORM_CLASSES', 'EXPONENTIAL_HIDDEN_FIELDS', 'FORMS_RATE_LIMIT', 'FORMS_RATE_WINDOW']) {
        assert.equal((env.match(new RegExp(`^${name}=`, 'gm')) ?? []).length, 1, `${framework}: ${name} once in .env.example`);
        assert.equal((file(files, spec.envFile).match(new RegExp(`^${name}=`, 'gm')) ?? []).length, 1, `${framework}: ${name} once`);
      }
      const joined = files.map((f) => f.content).join('\n');
      assert.equal(/AUTH_SECRET/.test(file(files, `${spec.layoutsDirs.server}/forms.ts`)), true);
      if (framework === 'sveltekit' || framework === 'astro') {
        const formsEnv = file(files, `${spec.layoutsDirs.server}/forms-env.ts`);
        assert.equal(/AUTH_SECRET/.test(formsEnv), layouts || auth, `${framework}: AUTH_SECRET only with the sign-in`);
        const config = file(files, framework === 'astro' ? 'astro.config.mjs' : 'src/env.ts');
        for (const name of ['APP_URL', 'FORMS_SECRET', 'FORMS_RATE_LIMIT']) assert.equal((config.match(new RegExp(`\\b${name}:`, 'g')) ?? []).length, 1, `${framework}: ${name} declared once`);
      }
      if (framework === 'astro') assert.match(file(files, 'astro.config.mjs'), /security: appSecurity\(APP_URL\)/);
      assert.match(joined, /name=\{?["']?exp_token/);
      const readme = file(files, 'README.md');
      for (const topic of ['## Forms', '/api/exp-form', 'apiSubmittable', 'HiddenFieldList[]', 'honeypot']) assert.ok(readme.includes(topic), `${framework} README: ${topic}`);
    }
  }
});

test('optionBlocks keeps the lines of an option only when it is on and refuses broken markers', () => {
  const text = 'a\n// @exp-if auth\nb\n// @exp-endif\n<!-- @exp-if layouts -->\nc\n<!-- @exp-endif -->\nd';
  assert.equal(optionBlocks(text, { auth: true, layouts: false }, 'x'), 'a\nb\nd');
  assert.equal(optionBlocks(text, { auth: false, layouts: true }, 'x'), 'a\nc\nd');
  assert.equal(optionBlocks('{#if x}a{/if}', {}, 'x'), '{#if x}a{/if}');
  assert.throws(() => optionBlocks('// @exp-if auth\n', { auth: true }, 'x'), /not closed/);
  assert.throws(() => optionBlocks('// @exp-endif\n', {}, 'x'), /without/);
  assert.throws(() => optionBlocks('// @exp-if nope\n// @exp-endif', {}, 'x'), /unknown option/);
});

test('every starter: --ai-tools adds the tools, their own type check and the server variables only', () => {
  for (const framework of STARTER_NAMES) {
    const files = render(framework, { aiTools: true });
    const tools = file(files, 'ai/tools.ts');
    assert.match(tools, /createContentTools/);
    assert.doesNotMatch(tools, /VITE_/);
    assert.match(pkgOf(files).scripts['typecheck'] ?? '', /&& tsc -p tsconfig\.ai\.json$/);
    assert.deepEqual((JSON.parse(file(files, 'tsconfig.ai.json')) as { include: string[] }).include, ['ai']);
    assert.ok('@exponentialcms/ai-tools' in pkgOf(files).dependencies);
  }
});

test('the README of every starter: the exact steps, codegen, webhooks, previews and the security notes', () => {
  for (const framework of STARTER_NAMES) {
    for (const pm of ['npm', 'pnpm'] as const) {
      const readme = file(render(framework, { packageManager: pm }), 'README.md');
      assert.match(readme, new RegExp(`${pm} install\\n${pm === 'npm' ? 'npm run dev' : 'pnpm dev'}`));
      assert.match(readme, /EXPONENTIAL_API_KEY=expk_\.\.\. (npm run|pnpm) codegen/);
      assert.match(readme, /\/api\/revalidate/);
      assert.match(readme, /\/api\/preview\?token=/);
      assert.match(readme, /private,\s+no-store/);
      assert.match(readme, /## Security/);
      assert.ok(readme.includes(STARTERS[framework].devUrl), framework);
      assert.match(readme, new RegExp(`docs/frameworks/${framework}\\.md`));
    }
  }
});
