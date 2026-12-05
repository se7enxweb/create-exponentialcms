import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readKeyFile, runCreate } from '../src/create.js';
import { fakeCreateIo, fakeRunner, tempDir } from './helpers.js';

const KEY = 'expk_signedin_0123456789abcdef';

test('--yes writes the golden path without asking', async () => {
  const cwd = await tempDir();
  const io = fakeCreateIo(cwd);
  assert.equal(await runCreate(['site', '--yes'], io), 0);
  const files = await readdir(join(cwd, 'site'));
  assert.ok(files.includes('package.json') && files.includes('.env.local'));
  const out = io.stdout.join('');
  assert.match(out, /Wrote 13 files to site \(react/);
  assert.match(out, /cd site\n {2}npm install\n {2}npm run dev/);
});

test('non-empty directory: exit 2 and nothing written', async () => {
  const cwd = await tempDir();
  await mkdir(join(cwd, 'site'));
  await writeFile(join(cwd, 'site', 'notes.md'), 'mine');
  const io = fakeCreateIo(cwd);
  assert.equal(await runCreate(['site', '--yes'], io), 2);
  assert.match(io.stderr.join(''), /not empty/);
  assert.deepEqual(await readdir(join(cwd, 'site')), ['notes.md']);
});

test('a wrong command line: exit 2 with the usage', async () => {
  const io = fakeCreateIo(await tempDir());
  assert.equal(await runCreate(['--key', KEY], io), 2);
  assert.doesNotMatch(io.stderr.join(''), new RegExp(KEY));
  assert.match(io.stderr.join(''), /Usage:/);
  const help = fakeCreateIo(await tempDir());
  assert.equal(await runCreate(['--help'], help), 0);
  assert.match(help.stdout.join(''), /--sdk-source npm\|github/);
});

test('codegen: install, then the generator with the key in its environment only', async () => {
  const cwd = await tempDir();
  const runner = fakeRunner((call) => (call.args.includes('codegen') ? { stdout: 'wrote src/content-types.ts: 3 classes, schema abc\n' } : {}));
  const io = fakeCreateIo(cwd, { run: runner.run, env: { MY_KEY: KEY, PATH: '/usr/bin' } });
  assert.equal(await runCreate(['site', '--framework', 'vue', '--codegen', '--key-env', 'MY_KEY', '--install', '--package-manager', 'pnpm', '--yes'], io), 0);
  assert.deepEqual(runner.calls.map((c) => [c.command, ...c.args]), [['pnpm', 'install'], ['pnpm', 'codegen']]);
  assert.equal(runner.calls[1]?.options?.env?.['EXPONENTIAL_API_KEY'], KEY);
  for (const call of runner.calls) assert.ok(!call.args.some((a) => a.includes(KEY)));
  assert.doesNotMatch(io.stdout.join('') + io.stderr.join(''), new RegExp(KEY));
  assert.match(io.stdout.join(''), /3 classes/);
  assert.doesNotMatch(io.stdout.join(''), /pnpm install\n/);
});

test('codegen without a key or an install leaves the placeholder and says what to run', async () => {
  const cwd = await tempDir();
  const io = fakeCreateIo(cwd, { env: {} });
  assert.equal(await runCreate(['site', '--codegen', '--key-env', 'EMPTY', '--yes'], io), 0);
  assert.match(io.stderr.join(''), /EMPTY is empty/);
  assert.match(io.stdout.join(''), /EXPONENTIAL_API_KEY=expk_\.\.\. npm run codegen/);
  assert.match(await readFile(join(cwd, 'site', 'src', 'content-types.ts'), 'utf8'), /placeholder/);
});

test('a failing install or generator: exit 1, the files stay, the key is not shown', async () => {
  const cwd = await tempDir();
  const runner = fakeRunner((call) => (call.args.includes('codegen') ? { code: 2, stderr: `exponential-codegen: 401 for ${KEY}` } : {}));
  const io = fakeCreateIo(cwd, { run: runner.run, env: { K: KEY } });
  assert.equal(await runCreate(['site', '--codegen', '--key-env', 'K', '--install', '--yes'], io), 1);
  assert.match(io.stderr.join(''), /expk_\*\*\*/);
  assert.doesNotMatch(io.stderr.join(''), new RegExp(KEY));
  const failing = fakeRunner(() => ({ code: 1 }));
  const io2 = fakeCreateIo(await tempDir(), { run: failing.run });
  assert.equal(await runCreate(['site', '--install', '--yes'], io2), 1);
  assert.match(io2.stderr.join(''), /npm install failed/);
});

test('the key from a file; a file that holds no key is refused', async () => {
  const cwd = await tempDir();
  await writeFile(join(cwd, 'key'), `${KEY}\n`);
  assert.equal(await readKeyFile(join(cwd, 'key')), KEY);
  await writeFile(join(cwd, 'bad'), 'not a key; rm -rf\n');
  await assert.rejects(readKeyFile(join(cwd, 'bad')), /does not hold a key/);
  await writeFile(join(cwd, 'big'), 'x'.repeat(5000));
  await assert.rejects(readKeyFile(join(cwd, 'big')), /larger/);
  await assert.rejects(readKeyFile(join(cwd, 'missing')), /cannot be read/);
  const runner = fakeRunner();
  const io = fakeCreateIo(cwd, { run: runner.run });
  assert.equal(await runCreate(['site', '--codegen', '--key-file', 'key', '--install', '--yes'], io), 0);
  assert.equal(runner.calls[1]?.options?.env?.['EXPONENTIAL_API_KEY'], KEY);
});

test('the prompts ask what the command line left open', async () => {
  const cwd = await tempDir();
  const answers: Record<string, string> = { Directory: 'asked', Framework: 'vue', Address: 'https://www.example.com', Siteaccess: 'eng', Generate: 'y', 'Add a webhook': 'n', 'Add the read': 'y', Install: 'n', Environment: '' };
  const asked: string[] = [];
  const io = fakeCreateIo(cwd, {
    ask: async (question, fallback) => {
      asked.push(question);
      const key = Object.keys(answers).find((k) => question.startsWith(k));
      return key ? answers[key] || fallback : fallback;
    },
  });
  assert.equal(await runCreate(['--sdk-source', 'github'], io), 0);
  assert.equal(asked.length, 9);
  const pkg = JSON.parse(await readFile(join(cwd, 'asked', 'package.json'), 'utf8')) as { dependencies: Record<string, string> };
  assert.match(pkg.dependencies['@exponentialcms/vue'] ?? '', /^github:/);
  assert.ok(pkg.dependencies['@exponentialcms/ai-tools']);
  assert.match(await readFile(join(cwd, 'asked', '.env.local'), 'utf8'), /SITEACCESS=eng/);
});

test('a wrong answer is asked again, then refused', async () => {
  const io = fakeCreateIo(await tempDir(), { ask: async (q, f) => (q.startsWith('Framework') ? 'angular' : f) });
  assert.equal(await runCreate([], io), 2);
  assert.match(io.stderr.join(''), /answer react, vue, next, nuxt, sveltekit, astro/);
});

test('a full-stack starter: codegen on by default, run with the key after the install, into the starter types file', async () => {
  const cwd = await tempDir();
  const runner = fakeRunner((call) => (call.args.includes('codegen') ? { stdout: 'wrote src/lib/exponential/types.ts: 4 classes, schema abc\n' } : {}));
  const io = fakeCreateIo(cwd, { run: runner.run, env: { MY_KEY: KEY } });
  assert.equal(await runCreate(['site', '--framework', 'sveltekit', '--key-env', 'MY_KEY', '--install', '--yes'], io), 0);
  assert.deepEqual(runner.calls.map((c) => [c.command, ...c.args]), [['npm', 'install'], ['npm', 'run', 'codegen']]);
  assert.equal(runner.calls[1]?.options?.env?.['EXPONENTIAL_API_KEY'], KEY);
  const out = io.stdout.join('');
  assert.match(out, /\(SvelteKit, TypeScript\)/);
  assert.match(out, /into src\/lib\/exponential\/types\.ts/);
  assert.match(out, /Open http:\/\/localhost:5173/);
  assert.doesNotMatch(out + io.stderr.join(''), new RegExp(KEY));
  const pkg = JSON.parse(await readFile(join(cwd, 'site', 'package.json'), 'utf8')) as { scripts: Record<string, string> };
  assert.match(pkg.scripts['codegen'] ?? '', /--out src\/lib\/exponential\/types\.ts$/);
});

test('a full-stack starter without a key: the placeholder types and what to run; --no-webhooks is refused', async () => {
  const cwd = await tempDir();
  const io = fakeCreateIo(cwd);
  assert.equal(await runCreate(['site', '--framework', 'next', '--yes'], io), 0);
  assert.match(io.stdout.join(''), /src\/exponential\/types\.ts is a placeholder \(the classes of a standard install/);
  assert.match(await readFile(join(cwd, 'site', 'src', 'exponential', 'types.ts'), 'utf8'), /A PLACEHOLDER/);
  assert.match(await readFile(join(cwd, 'site', 'src', 'app', '[[...path]]', 'page.tsx'), 'utf8'), /'use cache'/);
  assert.match(io.stdout.join(''), /Open http:\/\/localhost:3000/);
  const refused = fakeCreateIo(await tempDir());
  assert.equal(await runCreate(['site', '--framework', 'nuxt', '--no-webhooks', '--yes'], refused), 2);
  assert.match(refused.stderr.join(''), /always has its webhook route/);
});

test('--layouts: the full-stack starters only', async () => {
  const cwd = await tempDir();
  const io = fakeCreateIo(cwd);
  assert.equal(await runCreate(['site', '--framework', 'next', '--layouts', '--yes'], io), 0);
  assert.match(await readFile(join(cwd, 'site', 'src', 'exponential', 'blocks.tsx'), 'utf8'), /createBlockRegistry/);
  const refused = fakeCreateIo(await tempDir());
  assert.equal(await runCreate(['site', '--framework', 'react', '--layouts', '--yes'], refused), 2);
  assert.match(refused.stderr.join(''), /--layouts applies to the full-stack starters/);
});
