import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { renderProject, type ProjectFile, type TemplateOptions } from '../src/templates.js';
import { STARTERS, starterCodegenCommand } from '../src/starters.js';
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
  for (const group of ['shared', ...STARTER_NAMES] as const) {
    const paths = (await list(join(root, group))).map((p) => relative(join(root, group), p).split('\\').join('/')).sort();
    assert.deepEqual(Object.keys(STARTER_FILES[group]).sort(), paths, group);
    for (const path of paths) assert.equal(STARTER_FILES[group][path], await readFile(join(root, group, path), 'utf8'), `${group}/${path}`);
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
    for (const aiTools of [false, true]) {
      for (const sdkSource of ['npm', 'github'] as const) {
        const spec = STARTERS[framework];
        const files = render(framework, { aiTools, sdkSource });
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
