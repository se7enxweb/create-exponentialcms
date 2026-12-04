import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { codegenCommand, installCommand, renderProject, runCommand, type TemplateOptions } from '../src/templates.js';
import { SDK_COMMITS } from '../src/sdk.js';
import { FRAMEWORKS, isFullStack, type Framework } from '../src/options.js';
import { checkRelativePath } from '../src/write.js';

const base: TemplateOptions = {
  name: 'my-site', framework: 'react', url: 'http://localhost:8080', siteaccess: 'site',
  codegen: false, webhooks: false, aiTools: false, packageManager: 'npm', sdkSource: 'npm',
};

function combinations(): TemplateOptions[] {
  const out: TemplateOptions[] = [];
  for (const framework of FRAMEWORKS) {
    for (let bits = 0; bits < 8; bits++) {
      // the full-stack starters always have their webhook route
      if (isFullStack(framework) && (bits & 2) === 0) continue;
      out.push({ ...base, framework, codegen: (bits & 1) !== 0, webhooks: (bits & 2) !== 0, aiTools: (bits & 4) !== 0 });
    }
  }
  return out;
}
const label = (o: TemplateOptions): string =>
  [o.framework, o.codegen ? 'codegen' : '', o.webhooks && !isFullStack(o.framework) ? 'webhooks' : '', o.aiTools ? 'ai-tools' : ''].filter(Boolean).join('+');
const spa = (): TemplateOptions[] => combinations().filter((o) => !isFullStack(o.framework));

test('the file list of every framework and option combination matches the snapshot', async () => {
  const lists = Object.fromEntries(combinations().map((o) => [label(o), renderProject(o).map((f) => f.path)]));
  const file = join(process.cwd(), 'test', 'snapshots', 'file-lists.json');
  if (process.env['UPDATE_SNAPSHOTS'] === '1') await writeFile(file, `${JSON.stringify(lists, null, 2)}\n`);
  const expected = JSON.parse(await readFile(file, 'utf8')) as unknown;
  assert.deepEqual(lists, expected);
});

test('every combination: safe paths, valid package.json, no key, only the public key variable', () => {
  for (const o of spa()) {
    for (const source of ['npm', 'github'] as const) {
      const files = renderProject({ ...o, sdkSource: source });
      for (const f of files) {
        checkRelativePath(f.path);
        assert.doesNotMatch(f.content, /expk_[A-Za-z0-9]/, `${label(o)} ${f.path} holds a key`);
        assert.doesNotMatch(f.content, new RegExp(['eZ', 'Publish'].join(' ')), 'the old product name');
        for (const name of f.content.match(/VITE_[A-Z_]+/g) ?? []) {
          assert.ok(['VITE_EXPONENTIAL_URL', 'VITE_EXPONENTIAL_SITEACCESS', 'VITE_EXPONENTIAL_PUBLIC_KEY'].includes(name), `${f.path}: ${name}`);
        }
      }
      const pkg = JSON.parse(files.find((f) => f.path === 'package.json')?.content ?? '') as {
        name: string; scripts: Record<string, string>; dependencies: Record<string, string>; devDependencies: Record<string, string>;
      };
      assert.equal(pkg.name, 'my-site');
      const sdk = Object.entries({ ...pkg.dependencies, ...pkg.devDependencies }).filter(([n]) => n.startsWith('@exponentialcms/'));
      assert.ok(sdk.length >= 3);
      for (const [name, spec] of sdk) {
        if (source === 'npm') assert.equal(spec, '^1.0.0');
        else assert.match(spec, new RegExp(`^github:se7enxweb/exponentialcms-${name.slice(16)}#[0-9a-f]{40}$`));
        assert.doesNotMatch(spec, /^file:/);
      }
      assert.equal(pkg.dependencies[`@exponentialcms/${o.framework}`] !== undefined, true);
      assert.equal('@exponentialcms/node' in pkg.dependencies, o.webhooks);
      assert.equal('@exponentialcms/ai-tools' in pkg.dependencies, o.aiTools);
      assert.equal('@exponentialcms/codegen' in pkg.devDependencies, o.codegen);
      assert.equal(pkg.scripts['codegen'] !== undefined, o.codegen);
      assert.match(pkg.scripts['typecheck'] ?? '', o.framework === 'vue' ? /^vue-tsc --noEmit/ : /^tsc --noEmit/);
    }
  }
});

test('the golden path: the query is a typed document rendered in about ten lines', () => {
  const react = renderProject(base).find((f) => f.path === 'src/App.tsx')?.content ?? '';
  assert.match(react, /useQuery\(Home, \{ alias: '' \}\)/);
  assert.match(react, /gql<\{ node: /);
  assert.ok(react.trim().split('\n').length <= 20);
  const vue = renderProject({ ...base, framework: 'vue' }).find((f) => f.path === 'src/App.vue')?.content ?? '';
  assert.match(vue, /useExponentialQuery\(Home, \{ alias: '' \}\)/);
  assert.match(vue, /node\(urlAlias: \$alias\)/);
  // values travel as variables, never pasted into the document
  assert.doesNotMatch(react + vue, /urlAlias: "/);
});

test('codegen switches the App to the generated types and leaves a placeholder', () => {
  for (const framework of ['react', 'vue'] as Framework[]) {
    const files = renderProject({ ...base, framework, codegen: true });
    const app = files.find((f) => f.path.startsWith('src/App'))?.content ?? '';
    assert.match(app, /import type \{ AnyContent \} from '\.\/content-types'/);
    assert.match(files.find((f) => f.path === 'src/content-types.ts')?.content ?? '', /export interface AnyContent/);
  }
  assert.equal(codegenCommand(base), 'exponential-codegen --url http://localhost:8080 --siteaccess site --out src/content-types.ts');
  assert.equal(codegenCommand({ url: 'https://www.example.com', siteaccess: '' }), 'exponential-codegen --url https://www.example.com --out src/content-types.ts');
});

test('.env.local carries the site; the browser client only ever takes a public key', () => {
  const files = renderProject({ ...base, url: 'https://www.example.com', siteaccess: 'eng' });
  const env = files.find((f) => f.path === '.env.local')?.content ?? '';
  assert.match(env, /^VITE_EXPONENTIAL_URL=https:\/\/www\.example\.com$/m);
  assert.match(env, /^VITE_EXPONENTIAL_SITEACCESS=eng$/m);
  assert.match(env, /^VITE_EXPONENTIAL_PUBLIC_KEY=$/m);
  const client = files.find((f) => f.path === 'src/exponential.ts')?.content ?? '';
  assert.match(client, /PUBLIC read key/);
  assert.match(files.find((f) => f.path === '.gitignore')?.content ?? '', /^\*\.local$/m);
});

test('webhooks read the raw body; the AI tools run on the server', () => {
  const files = renderProject({ ...base, webhooks: true, aiTools: true });
  const hook = files.find((f) => f.path === 'server/revalidate.ts')?.content ?? '';
  assert.match(hook, /readRawBody/);
  assert.match(hook, /createWebhookReceiver/);
  assert.match(hook, /listen\(port, '127\.0\.0\.1'/);
  const ai = files.find((f) => f.path === 'ai/tools.ts')?.content ?? '';
  assert.match(ai, /createContentTools/);
  assert.doesNotMatch(ai, /VITE_EXPONENTIAL_PUBLIC_KEY/);
  const tsconfig = JSON.parse(files.find((f) => f.path === 'tsconfig.node.json')?.content ?? '') as { include: string[] };
  assert.deepEqual(tsconfig.include, ['vite.config.ts', 'server', 'ai']);
});

test('package manager commands', () => {
  assert.equal(runCommand('npm', 'dev'), 'npm run dev');
  assert.equal(runCommand('pnpm', 'dev'), 'pnpm dev');
  assert.equal(runCommand('yarn', 'build'), 'yarn build');
  assert.equal(runCommand('bun', 'dev'), 'bun run dev');
  assert.equal(installCommand('bun'), 'bun install');
  const readme = renderProject({ ...base, packageManager: 'pnpm' }).find((f) => f.path === 'README.md')?.content ?? '';
  assert.match(readme, /pnpm install\npnpm dev/);
});

test('every pinned commit is a full sha', () => {
  for (const sha of Object.values(SDK_COMMITS)) assert.match(sha, /^[0-9a-f]{40}$/);
});

test('engines: Node 22.18 when the .ts scripts are included; every enable command names the siteaccess', () => {
  for (const o of spa()) {
    const files = renderProject(o);
    const pkg = JSON.parse(files.find((f) => f.path === 'package.json')?.content ?? '') as { engines: { node: string } };
    const readme = files.find((f) => f.path === 'README.md')?.content ?? '';
    if (o.webhooks || o.aiTools) {
      assert.equal(pkg.engines.node, '>=22.18.0', label(o));
      assert.match(readme, /Node\.js 22\.18 or later/);
    } else {
      assert.equal(pkg.engines.node, '^20.19.0 || >=22.12.0', label(o));
      assert.match(readme, /Node\.js 20\.19 or later/);
    }
    for (const f of files) {
      for (const line of f.content.split('\n').filter((l) => l.includes('exp:graphql:enable'))) {
        assert.match(line, /--siteaccess=site\b/, `${label(o)} ${f.path}: ${line}`);
      }
      assert.doesNotMatch(f.content, /--key-public|Anonymous Users|frontend-reader/, f.path);
    }
    assert.match(readme, /npx github:se7enxweb\/create-exponentialcms server/);
  }
  const noSiteaccess = renderProject({ ...base, siteaccess: '' }).find((f) => f.path === 'README.md')?.content ?? '';
  assert.match(noSiteaccess, /exp:graphql:enable --siteaccess=site --origin/);
});
