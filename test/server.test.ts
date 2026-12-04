import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkImage, checkOrigin, dockerRunArgs, extractKey, IMAGES, madeKeys, parseServerArgs, runServer, type ServerIo } from '../src/server.js';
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

interface SiteOptions {
  exists?: string;
  /** what the console says: 'list' has exp:graphql:public-key, 'help' only answers its --help, 'none' has neither */
  publicKey?: 'list' | 'help' | 'none' | 'fails' | 'exists';
  health?: string[];
  port?: string;
  image?: string;
  env?: string[];
  keys?: string;
}

function site(options: SiteOptions = {}) {
  const health = [...(options.health ?? ['starting', 'healthy'])];
  const pk = options.publicKey ?? 'list';
  return (call: Call): Partial<RunResult> => {
    if (has(call, 'version')) return { stdout: '27.0.1\n' };
    if (has(call, '{{.State.Status}}')) return options.exists ? { stdout: `${options.exists}\n` } : { code: 1, stderr: 'no such object' };
    if (call.args.some((a) => a.includes('.State.Health'))) return { stdout: `${health.length > 1 ? health.shift() : health[0]}\n` };
    if (call.args[0] === 'port') return { stdout: `${options.port ?? '127.0.0.1:8080'}\n` };
    if (call.args.some((a) => a.includes('.Config.Image'))) return { stdout: [options.image ?? IMAGES.velocity, ...(options.env ?? ['EXP_SERVER=velocity'])].join('\n') };
    if (has(call, 'list') && has(call, 'php')) return { stdout: pk === 'help' || pk === 'none' ? 'exp:graphql:enable\nexp:graphql:keys\n' : 'exp:graphql:enable\nexp:graphql:keys\nexp:graphql:public-key\n' };
    if (has(call, '--list')) return { stdout: options.keys ?? '{"schema":"exp-graphql-keys/1","keys":[]}' };
    if (has(call, 'exp:graphql:public-key')) {
      if (has(call, '--help')) return pk === 'help' ? { stdout: 'Makes a public read key' } : { code: 2, stderr: 'unknown command' };
      if (pk === 'fails') return { code: 1, stderr: `role missing ${PUBLIC}` };
      if (pk === 'exists') return { stdout: 'PASS the public read key expk_publ exists already\n' };
      return { stdout: `PASS made reader and public read key expk_publ, shown once:\n\n    ${PUBLIC}\n` };
    }
    if (has(call, '--key-for=admin')) return { stdout: `PASS API key expk_admi for admin, shown once:\n\n    ${ADMIN}\n` };
    return {};
  };
}

test('defaults: Velocity, port 8080 on 127.0.0.1 only, SQLite, site, the Vite origin', () => {
  const o = parseServerArgs([]);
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

test('--image: a bare tag of the official image, or a full reference', () => {
  assert.equal(checkImage('edge'), 'ghcr.io/se7enxweb/exponential:edge');
  assert.equal(checkImage('6.0.15-velocity'), 'ghcr.io/se7enxweb/exponential:6.0.15-velocity');
  assert.equal(checkImage('registry.example.com:5000/team/exp:dev'), 'registry.example.com:5000/team/exp:dev');
  assert.equal(checkImage(`ghcr.io/se7enxweb/exponential@sha256:${'a'.repeat(64)}`), `ghcr.io/se7enxweb/exponential@sha256:${'a'.repeat(64)}`);
  for (const bad of ['Bad Image', 'exponential/', 'ghcr.io/se7enxweb/exponential', 'a/b:-x', 'ghcr.io/x:tag;rm']) {
    assert.throws(() => checkImage(bad), /--image/, bad);
  }
  const o = parseServerArgs(['--image', 'edge']);
  assert.equal(o.engine, 'apache');
  assert.equal(parseServerArgs(['--image', 'edge-velocity']).engine, 'velocity');
});

test('wrong server options are refused', () => {
  assert.throws(() => parseServerArgs(['--engine', 'nginx']), /velocity or apache/);
  assert.throws(() => parseServerArgs(['--port', '70000']), /port/);
  assert.throws(() => parseServerArgs(['--name', '-x; rm']), /--name/);
  assert.throws(() => parseServerArgs(['--admin-email', 'nobody']), /e-mail/);
  assert.throws(() => parseServerArgs(['--siteaccess', '']), /public siteaccess/);
  assert.throws(() => parseServerArgs(['--timeout', '1']), /timeout/);
  assert.throws(() => parseServerArgs(['--password', 'x']), /Unknown option/);
  assert.deepEqual(parseServerArgs(['--origin', 'http://a.example.com,http://b.example.com']).origins, ['http://a.example.com', 'http://b.example.com']);
});

test('checkOrigin follows the kernel rule', () => {
  assert.equal(checkOrigin('https://shop.example.com:8443/'), 'https://shop.example.com:8443');
  assert.equal(checkOrigin('http://localhost:5173'), 'http://localhost:5173');
  assert.equal(checkOrigin('HTTP://LOCALHOST'), 'HTTP://LOCALHOST');
  for (const bad of ['http://localhost:5173/path', 'ftp://example.com', 'http://user@example.com', 'http://-x.example.com', 'http://x.example.com-', 'http://[::1]:5173', 'http://a.example.com?x', 'http://a.example.com:123456', 'http://a_b.example.com']) {
    assert.throws(() => checkOrigin(bad), /http\(s\):\/\/host/, bad);
  }
});

test('extractKey takes the full key; madeKeys lists the keys of earlier runs', () => {
  assert.equal(extractKey(`PASS API key expk_publ for x, shown once:\n\n    ${PUBLIC}\n`), PUBLIC);
  assert.equal(extractKey('no key'), undefined);
  const json = 'notice\n{"schema":"exp-graphql-keys/1","keys":[{"prefix":"expk_ab12","name":"create-exponentialcms codegen","owner":"admin","status":"active"},{"prefix":"expk_cd34","name":"create-exponentialcms public","owner":"reader","status":"revoked"},{"prefix":"expk_ef56","name":"mine","owner":"admin","status":"active"},{"prefix":"bad prefix","name":"create-exponentialcms x","owner":"a","status":"active"}]}';
  assert.deepEqual(madeKeys(json), [{ prefix: 'expk_ab12', name: 'create-exponentialcms codegen', owner: 'admin', status: 'active' }]);
  assert.deepEqual(madeKeys('not json'), []);
  assert.deepEqual(madeKeys('{"keys":"x"}'), []);
});

test('a new container: run, wait, enable without keys, then the public and admin keys; never the password', async () => {
  const t = io(site());
  assert.equal(await runServer(['--key-public', '--admin-key'], t.value), 0);
  const calls = t.runner.calls.map((c) => c.args.join(' '));
  assert.ok(calls.some((c) => c.startsWith('run -d --name exponential-dev')));
  const enables = t.runner.calls.filter((c) => has(c, 'exp:graphql:enable'));
  assert.deepEqual(enables[0]?.args.slice(4), ['exp:graphql:enable', '--siteaccess=site', '--origin=http://localhost:5173', '--apply']);
  assert.ok(!calls.some((c) => /Anonymous|exp:user:create|--key-public/.test(c)));
  const enableAt = calls.findIndex((c) => c.includes('exp:graphql:enable --siteaccess=site --origin'));
  const keyAt = calls.findIndex((c) => c.includes('exp:graphql:public-key --siteaccess=site --apply'));
  assert.ok(enableAt >= 0 && keyAt > enableAt);
  const out = t.stdout.join('');
  assert.match(out, /^VITE_EXPONENTIAL_URL=http:\/\/localhost:8080$/m);
  assert.match(out, /^VITE_EXPONENTIAL_SITEACCESS=site$/m);
  assert.match(out, new RegExp(`^VITE_EXPONENTIAL_PUBLIC_KEY=${PUBLIC}$`, 'm'));
  assert.match(out, new RegExp(`^EXPONENTIAL_API_KEY=${ADMIN}$`, 'm'));
  assert.match(out, /docker exec exponential-dev cat var\/log\/initial-admin-password/);
  assert.doesNotMatch(out + t.stderr.join(''), /Warning/);
  assert.match(t.fetches[0] ?? '', /^http:\/\/127\.0\.0\.1:8080\/api\/graphql site /);
  assert.ok(!t.runner.calls.some((c) => has(c, '-u')));
});

test('the public key command found by its --help', async () => {
  const t = io(site({ publicKey: 'help' }));
  assert.equal(await runServer(['--key-public'], t.value), 0);
  assert.match(t.stdout.join(''), new RegExp(`VITE_EXPONENTIAL_PUBLIC_KEY=${PUBLIC}`));
});

test('the public key never stops the command: no kernel command, or a failure, is a warning with the manual steps', async () => {
  for (const publicKey of ['none', 'fails'] as const) {
    const t = io(site({ publicKey }));
    assert.equal(await runServer(['--key-public'], t.value), 0, publicKey);
    const out = t.stdout.join('');
    const err = t.stderr.join('');
    assert.match(out, /^VITE_EXPONENTIAL_URL=http:\/\/localhost:8080$/m);
    assert.doesNotMatch(out, /PUBLIC_KEY/);
    assert.match(err, /Warning: /);
    assert.match(err, /dedicated reader user whose role grants content\/read and apikey\/create/);
    assert.match(err, /exp:graphql:keys --create --for=reader --scope=graphql:read --key-siteaccess=site --public/);
    assert.match(err, /doc\/eng-us\/guides\/api-keys\.md/);
    assert.doesNotMatch(err, new RegExp(PUBLIC));
  }
  const none = io(site({ publicKey: 'none' }));
  await runServer(['--key-public'], none.value);
  assert.ok(!none.runner.calls.some((c) => has(c, '--apply') && has(c, 'exp:graphql:public-key')));
});

test('re-runs: earlier keys are listed with the revoke command; no second admin key; an existing public key is said', async () => {
  const keys = '{"schema":"exp-graphql-keys/1","keys":[{"prefix":"expk_ab12","name":"create-exponentialcms codegen","owner":"admin","status":"active"},{"prefix":"expk_cd34","name":"create-exponentialcms public","owner":"reader","status":"active"}]}';
  const t = io(site({ exists: 'running', keys, publicKey: 'exists' }));
  assert.equal(await runServer(['--key-public', '--admin-key'], t.value), 0);
  const out = t.stdout.join('');
  const err = t.stderr.join('');
  assert.match(out, /expk_ab12 {2}"create-exponentialcms codegen" {2}admin {2}active {3}revoke: docker exec exponential-dev php bin\/php\/console exp:graphql:keys --revoke=expk_ab12 --apply/);
  assert.match(out, /--revoke=expk_cd34/);
  assert.ok(!t.runner.calls.some((c) => has(c, '--key-for=admin')));
  assert.match(err, /exists already \(expk_ab12\): not making another/);
  assert.match(err, /public read key exists already \(expk_publ\)/);
  assert.doesNotMatch(out, /PUBLIC_KEY=|EXPONENTIAL_API_KEY=/);
});

test('without keys: no key steps at all', async () => {
  const t = io(site());
  assert.equal(await runServer([], t.value), 0);
  assert.ok(!t.runner.calls.some((c) => has(c, 'exp:graphql:keys') || has(c, 'exp:graphql:public-key')));
  assert.doesNotMatch(t.stdout.join(''), /PUBLIC_KEY|EXPONENTIAL_API_KEY/);
});

test('an existing container keeps its own port and image; the engine comes from it', async () => {
  const t = io(site({ exists: 'exited', port: '127.0.0.1:9090', image: IMAGES.apache, env: ['PATH=/usr/bin', 'EXP_SERVER=apache'] }));
  assert.equal(await runServer([], t.value), 0);
  const calls = t.runner.calls.map((c) => c.args[0]);
  assert.ok(calls.includes('start'));
  assert.ok(!calls.includes('run') && !calls.includes('rm'));
  assert.match(t.stderr.join(''), /runs with port 9090 \(not 8080\) and image ghcr\.io\/se7enxweb\/exponential:edge \(not .*edge-velocity\)/);
  assert.match(t.stdout.join(''), /^VITE_EXPONENTIAL_URL=http:\/\/localhost:9090$/m);
  assert.match(t.fetches[0] ?? '', /^http:\/\/127\.0\.0\.1:9090\//);
  // the real image is Apache: the CGIPassAuth step runs although --engine was not given
  assert.ok(t.runner.calls.some((c) => c.args[1] === '-u' && c.args.join(' ').includes('CGIPassAuth')));
  // and a Velocity container asked for with --engine apache gets no Apache step
  const v = io(site({ exists: 'running' }));
  assert.equal(await runServer(['--engine', 'apache'], v.value), 0);
  assert.ok(!v.runner.calls.some((c) => has(c, '-u')));
});

test('an existing container without port 8080 published is refused', async () => {
  const t = io((call) => (call.args[0] === 'port' ? { code: 1, stderr: 'no public port' } : site({ exists: 'running' })(call)));
  assert.equal(await runServer([], t.value), 1);
  assert.match(t.stderr.join(''), /does not publish port 8080/);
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
  assert.match(out, /^podman exec exponential-dev php bin\/php\/console exp:graphql:enable --siteaccess=site --origin=http:\/\/localhost:5173 --apply$/m);
  assert.match(out, /exp:graphql:public-key --siteaccess=site --apply/);
  assert.doesNotMatch(out, /Anonymous/);
  const help = io(() => ({}));
  assert.equal(await runServer(['--help'], help.value), 0);
  assert.match(help.stdout.join(''), /--engine velocity\|apache/);
  const wrong = io(() => ({}));
  assert.equal(await runServer(['--bogus'], wrong.value), 2);
});
