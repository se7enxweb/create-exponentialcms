import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkDir, checkSiteaccess, checkUrl, detectPackageManager, FRAMEWORKS, isFullStack, packageName, parseCreateArgs, redact, UsageError } from '../src/options.js';

test('every prompt has a flag', () => {
  const args = parseCreateArgs([
    '--framework', 'vue', '--url', 'https://www.example.com/', '--siteaccess', 'site', '--key-env', 'MY_KEY', '--codegen',
    '--webhooks', '--ai-tools', '--yes', '--dir', 'apps/site', '--package-manager', 'pnpm', '--sdk-source', 'github', '--install',
    '--layouts',
  ]);
  assert.deepEqual(args.partial, {
    dir: 'apps/site', framework: 'vue', url: 'https://www.example.com', siteaccess: 'site', packageManager: 'pnpm',
    sdkSource: 'github', codegen: true, webhooks: true, aiTools: true, install: true, layouts: true,
  });
  assert.equal(args.keyEnv, 'MY_KEY');
  assert.equal(args.yes, true);
});

test('the directory as the argument; nothing given leaves everything to the prompts', () => {
  assert.equal(parseCreateArgs(['my-site']).partial.dir, 'my-site');
  assert.deepEqual(parseCreateArgs([]).partial, {});
  assert.equal(parseCreateArgs(['-y']).yes, true);
  assert.equal(parseCreateArgs(['--no-install', '--no-codegen']).partial.install, false);
});

test('the key itself is never an argument', () => {
  assert.throws(() => parseCreateArgs(['--key', 'expk_secret']), /--key is not accepted/);
  assert.throws(() => parseCreateArgs(['--key-env', 'expk_abc123=x']), (e: unknown) => e instanceof UsageError && !e.message.includes('abc123'));
  assert.throws(() => parseCreateArgs(['--key-env', 'A', '--key-file', 'k']), /give one/);
});

test('wrong values are refused', () => {
  assert.throws(() => parseCreateArgs(['--framework', 'angular']), /react, vue/);
  assert.throws(() => parseCreateArgs(['--package-manager', 'pip']), /npm, pnpm, yarn, bun/);
  assert.throws(() => parseCreateArgs(['--sdk-source', 'file']), /npm, github/);
  assert.throws(() => parseCreateArgs(['--unknown']), UsageError);
  assert.throws(() => parseCreateArgs(['a', 'b']), /one directory/);
  assert.throws(() => parseCreateArgs(['a', '--dir', 'b']), /once/);
  assert.throws(() => parseCreateArgs(['--codegen', '--no-codegen']), /contradict/);
});

test('checkUrl: http(s), no credentials, no query, no shell characters', () => {
  assert.equal(checkUrl('http://localhost:8080/'), 'http://localhost:8080');
  assert.equal(checkUrl('https://www.example.com/sub/'), 'https://www.example.com/sub');
  assert.throws(() => checkUrl('ftp://www.example.com'), /http/);
  assert.throws(() => checkUrl('https://user:pw@www.example.com'), /user name/);
  assert.throws(() => checkUrl('https://www.example.com/?a=1'), /query/);
  assert.throws(() => checkUrl('https://www.example.com/$(id)'), /not allowed/);
  assert.throws(() => checkUrl('not a url'), /not an address/);
});

test('checkSiteaccess and checkDir', () => {
  assert.equal(checkSiteaccess(''), '');
  assert.equal(checkSiteaccess('eng_US-2'), 'eng_US-2');
  assert.throws(() => checkSiteaccess('site;rm'), UsageError);
  assert.throws(() => checkDir('../outside'), /\.\./);
  assert.throws(() => checkDir('a/../../b'), /\.\./);
  assert.throws(() => checkDir('bad\u0007name'), /control/);
  assert.throws(() => checkDir('  '), /empty/);
  assert.equal(checkDir('/srv/apps/site'), '/srv/apps/site');
});

test('packageName and detectPackageManager', () => {
  assert.equal(packageName('apps/My Site!'), 'my-site-');
  assert.equal(packageName('./site/'), 'site');
  assert.throws(() => packageName('___'), UsageError);
  assert.equal(detectPackageManager('pnpm/9.12.0 npm/? node/v22.12.0 linux x64'), 'pnpm');
  assert.equal(detectPackageManager('bun/1.2.0'), 'bun');
  assert.equal(detectPackageManager(undefined), 'npm');
  assert.equal(detectPackageManager('deno/2'), 'npm');
});

test('redact hides keys', () => {
  assert.equal(redact('key expk_abc_123 done'), 'key expk_*** done');
});

test('--framework takes the six templates; next, nuxt, sveltekit and astro are the full-stack starters', () => {
  for (const framework of FRAMEWORKS) assert.equal(parseCreateArgs(['--framework', framework]).partial.framework, framework);
  assert.deepEqual(FRAMEWORKS.filter(isFullStack), ['next', 'nuxt', 'sveltekit', 'astro']);
  assert.throws(() => parseCreateArgs(['--framework', 'gatsby']), /react, vue, next, nuxt, sveltekit, astro/);
});
