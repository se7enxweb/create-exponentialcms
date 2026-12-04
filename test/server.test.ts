import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkOrigin, dockerRunArgs, extractKey, IMAGES, parseServerArgs, runServer, type ServerIo } from '../src/server.js';
import { fakeRunner, type Call } from './helpers.js';
import type { RunResult } from '../src/run.js';

const PUBLIC = 'expk_public_0123456789abcdefABCDEF';
const ADMIN = 'expk_admin_0123456789abcdefABCDEF';

function io(answer: (call: Call) => Partial<RunResult>, apiOk: () => boolean = () => true) {
  const runner = fakeRunner(answer);
  const stdout: string[] = [];
  const stderr: string[] = [];
  let clock = 0;
  const fetches: string[] = [];
  const value: ServerIo = {
    out: (l) => void stdout.push(l),
    err: (l) => void stderr.push(l),
    run: runner.run,
    fetch: async (url, init) => {
      fetches.push(`${url} ${init.headers['X-Siteaccess']} ${init.body}`);
      const ok = apiOk();
      return { ok, status: ok ? 200 : 503, text: async () => (ok ? '{"data":{"node":{"name":"Home"}}}' : '{"errors":[]}') };
    },
    sleep: async (ms) => void (clock += ms),
    now: () => clock,
  };
  return { value, runner, stdout, stderr, fetches };
}

const has = (call: Call, text: string): boolean => call.args.includes(text);

function site(options: { exists?: string; keyPublic?: boolean; health?: string[] } = {}) {
  const health = [...(options.health ?? ['starting', 'healthy'])];
  return (call: Call): Partial<RunResult> => {
    if (has(call, 'version')) return { stdout: '27.0.1\n' };
    if (has(call, '{{.State.Status}}')) return options.exists ? { stdout: `${options.exists}\n` } : { code: 1, stderr: 'no such object' };
    if (call.args.some((a) => a.includes('.State.Health'))) return { stdout: `${health.length > 1 ? health.shift() : health[0]}\n` };
    if (has(call, '--help')) return { stdout: options.keyPublic === false ? '--key-for --key-limited' : '--key-for --key-public' };
    if (has(call, 'exp:user:create')) return { stdout: 'PASS created frontend-reader, password: Secr3t-Pa55word\n' };
    if (has(call, '--key-public')) return { stdout: `PASS API key expk_publ for frontend-reader (graphql:read), shown once:\n\n    ${PUBLIC}\n` };
    if (has(call, '--key-for=admin')) return { stdout: `PASS API key expk_admi for admin, shown once:\n\n    ${ADMIN}\n` };
    return {};
  };
}

test('defaults: Velocity, port 8080 on 127.0.0.1 only, SQLite, site, the Vite origin', () => {
  const o = parseServerArgs([]);
  assert.equal(o.image, IMAGES.velocity);
  assert.equal(o.image, 'ghcr.io/se7enxweb/exponential:edge-velocity');
  assert.deepEqual(o.origins, ['http://localhost:5173']);
  const args = dockerRunArgs(o);
  assert.deepEqual(args.slice(0, 6), ['run', '-d', '--name', 'exponential-dev', '-p', '127.0.0.1:8080:8080']);
  assert.ok(args.includes('EXP_DB=sqlite'));
  assert.ok(args.includes('EXP_ADMIN_EMAIL=admin@example.com'));
  assert.ok(!args.some((a) => /PASSWORD/.test(a)));
  assert.equal(args.at(-1), IMAGES.velocity);
  assert.equal(parseServerArgs(['--engine', 'apache']).image, 'ghcr.io/se7enxweb/exponential:edge');
});

test('wrong server options are refused', () => {
  assert.throws(() => parseServerArgs(['--engine', 'nginx']), /velocity or apache/);
  assert.throws(() => parseServerArgs(['--port', '70000']), /port/);
  assert.throws(() => parseServerArgs(['--name', '-x; rm']), /--name/);
  assert.throws(() => parseServerArgs(['--image', 'Bad Image']), /image/);
  assert.throws(() => parseServerArgs(['--admin-email', 'nobody']), /e-mail/);
  assert.throws(() => parseServerArgs(['--siteaccess', '']), /public siteaccess/);
  assert.throws(() => parseServerArgs(['--origin', 'http://localhost:5173/path']), /scheme/);
  assert.throws(() => parseServerArgs(['--timeout', '1']), /timeout/);
  assert.throws(() => parseServerArgs(['--password', 'x']), /Unknown option/);
  assert.equal(checkOrigin('https://shop.example.com:8443/'), 'https://shop.example.com:8443');
  assert.deepEqual(parseServerArgs(['--origin', 'http://a.example.com,http://b.example.com']).origins, ['http://a.example.com', 'http://b.example.com']);
});

test('extractKey takes the full key, not its prefix', () => {
  assert.equal(extractKey(`PASS API key expk_publ for x, shown once:\n\n    ${PUBLIC}\n`), PUBLIC);
  assert.equal(extractKey('no key'), undefined);
});

test('a new container: run, wait, enable with the origin and a public key, print the .env lines, never the password', async () => {
  const t = io(site({ keyPublic: true }));
  assert.equal(await runServer(['--key-public', '--admin-key'], t.value), 0);
  const calls = t.runner.calls.map((c) => c.args.join(' '));
  assert.ok(calls.some((c) => c.startsWith('run -d --name exponential-dev')));
  const user = t.runner.calls.find((c) => has(c, 'exp:user:create'));
  assert.ok(user?.args.includes('--group=Anonymous Users'));
  const enable = t.runner.calls.find((c) => has(c, '--key-public'));
  assert.deepEqual(enable?.args.slice(4), ['exp:graphql:enable', '--siteaccess=site', '--origin=http://localhost:5173', '--key-for=frontend-reader', '--key-public', '--key-name=create-exponentialcms public', '--apply']);
  const out = t.stdout.join('');
  assert.match(out, /^VITE_EXPONENTIAL_URL=http:\/\/localhost:8080$/m);
  assert.match(out, /^VITE_EXPONENTIAL_SITEACCESS=site$/m);
  assert.match(out, new RegExp(`^VITE_EXPONENTIAL_PUBLIC_KEY=${PUBLIC}$`, 'm'));
  assert.match(out, new RegExp(`^EXPONENTIAL_API_KEY=${ADMIN}$`, 'm'));
  assert.doesNotMatch(out + t.stderr.join(''), /Secr3t-Pa55word/);
  assert.match(out, /docker exec exponential-dev cat var\/log\/initial-admin-password/);
  assert.match(t.fetches[0] ?? '', /^http:\/\/127\.0\.0\.1:8080\/api\/graphql site /);
  // Velocity: no Apache fix
  assert.ok(!t.runner.calls.some((c) => has(c, '-u')));
});

test('without --key-public: anonymous reads, no user, no key line', async () => {
  const t = io(site());
  assert.equal(await runServer([], t.value), 0);
  assert.ok(!t.runner.calls.some((c) => has(c, 'exp:user:create')));
  assert.doesNotMatch(t.stdout.join(''), /PUBLIC_KEY|EXPONENTIAL_API_KEY/);
});

test('an image without public keys: a note, anonymous reads', async () => {
  const t = io(site({ keyPublic: false }));
  assert.equal(await runServer(['--key-public'], t.value), 0);
  assert.match(t.stderr.join(''), /no public read keys/);
  assert.ok(!t.runner.calls.some((c) => has(c, '--key-public')));
});

test('an existing stopped container is started again, never removed; Apache gets the CGIPassAuth fix', async () => {
  const t = io(site({ exists: 'exited' }));
  assert.equal(await runServer(['--engine', 'apache'], t.value), 0);
  const calls = t.runner.calls.map((c) => c.args[0]);
  assert.ok(calls.includes('start'));
  assert.ok(!calls.includes('run') && !calls.includes('rm'));
  assert.ok(t.runner.calls.some((c) => c.args[1] === '-u' && c.args.join(' ').includes('CGIPassAuth')));
});

test('an API that does not answer gets one restart', async () => {
  let answers = 0;
  const t = io(site(), () => ++answers > 1);
  assert.equal(await runServer([], t.value), 0);
  assert.ok(t.runner.calls.some((c) => c.args[0] === 'restart'));
  const never = io(site(), () => false);
  assert.equal(await runServer([], never.value), 1);
  assert.match(never.stderr.join(''), /does not answer/);
});

test('failures: no docker, unhealthy, timeout, a failing enable (key hidden)', async () => {
  const missing = io(() => ({ code: 127 }));
  assert.equal(await runServer([], missing.value), 1);
  assert.match(missing.stderr.join(''), /not installed/);
  const sick = io(site({ health: ['starting', 'unhealthy'] }));
  assert.equal(await runServer([], sick.value), 1);
  assert.match(sick.stderr.join(''), /unhealthy: docker logs/);
  const slow = io(site({ health: ['starting'] }));
  assert.equal(await runServer(['--timeout', '30'], slow.value), 1);
  assert.match(slow.stderr.join(''), /did not become healthy in 30 seconds/);
  const healthy = site();
  const broken = io((call) => (has(call, 'exp:graphql:enable') ? { code: 3, stdout: `made ${PUBLIC}`, stderr: 'library missing' } : healthy(call)));
  assert.equal(await runServer([], broken.value), 1);
  assert.match(broken.stderr.join(''), /exit 3/);
  assert.doesNotMatch(broken.stderr.join(''), new RegExp(PUBLIC));
});

test('--dry-run prints the commands and runs nothing; --help', async () => {
  const t = io(() => ({}));
  assert.equal(await runServer(['--dry-run', '--key-public', '--runtime', 'podman'], t.value), 0);
  assert.equal(t.runner.calls.length, 0);
  const out = t.stdout.join('');
  assert.match(out, /^podman run -d --name exponential-dev -p 127\.0\.0\.1:8080:8080 /m);
  assert.match(out, /'--group=Anonymous Users'/);
  const help = io(() => ({}));
  assert.equal(await runServer(['--help'], help.value), 0);
  assert.match(help.stdout.join(''), /--engine velocity\|apache/);
  const wrong = io(() => ({}));
  assert.equal(await runServer(['--bogus'], wrong.value), 2);
});
