/**
 * `create-exponentialcms server`: Exponential 6 in a container for development. Starts the official image (Velocity
 * by default), waits until it is healthy, switches the GraphQL API on for the public siteaccess with the Vite
 * development server as an allowed origin, and prints the lines for .env.local. Keys are optional extra steps whose
 * failure is a warning, never the end of the command. It never prints the administrator's password; it says where
 * it is.
 */

import { parseArgs } from 'node:util';
import { checkSiteaccess, redact, UsageError } from './options.js';
import type { Runner } from './run.js';

/** The servers of the official image. */
export type Engine = 'velocity' | 'apache';

/** The options of the server command, checked. */
export interface ServerOptions {
  engine: Engine;
  image: string;
  name: string;
  port: number;
  adminEmail: string;
  siteaccess: string;
  origins: string[];
  keyPublic: boolean;
  adminKey: boolean;
  runtime: 'docker' | 'podman';
  timeoutSeconds: number;
  dryRun: boolean;
}

/** The repository of the official image. */
export const IMAGE_REPOSITORY = 'ghcr.io/se7enxweb/exponential';

/** The official image: Velocity (`edge-velocity`) or Apache with PHP-FPM (`edge`), both from the main branch. */
export const IMAGES: Readonly<Record<Engine, string>> = {
  velocity: `${IMAGE_REPOSITORY}:edge-velocity`,
  apache: `${IMAGE_REPOSITORY}:edge`,
};

/** The kernel command that makes a public read key with its own reader user and role (where the image has it). */
export const PUBLIC_KEY_COMMAND = 'exp:graphql:public-key';

/** Every key this command makes is named with this prefix, so a later run can list them. */
export const KEY_NAME_PREFIX = 'create-exponentialcms';

/** The name of the administrator's read key of --admin-key. */
export const ADMIN_KEY_NAME = `${KEY_NAME_PREFIX} codegen`;

/** Where the image writes the generated administrator password (readable by www-data only). */
export const ADMIN_PASSWORD_FILE = 'var/log/initial-admin-password';

/** The kernel guide to API keys and public read keys. */
export const API_KEYS_GUIDE = 'https://github.com/se7enxweb/exponential/blob/main/doc/eng-us/guides/api-keys.md';

/** The help text of `create-exponentialcms server`, printed by `--help` and after a wrong option. */
export const SERVER_USAGE = `Usage: create-exponentialcms server [options]

Starts Exponential 6 in a container on http://localhost:<port>, switches the GraphQL API on and prints
the lines for .env.local. Needs Docker (or Podman). Nothing is removed: an existing container of the
same name is started and used again, with its own port and image.

Options:
  --engine velocity|apache   the server in the image (default velocity: ${IMAGES.velocity})
  --image IMAGE              another image: a tag of ${IMAGE_REPOSITORY} (edge, edge-velocity,
                             <x.y.z>, <x.y.z>-velocity) or a full reference
  --name NAME                the container's name (default exponential-dev)
  --port PORT                the port on 127.0.0.1 (default 8080)
  --admin-email EMAIL        the administrator's e-mail (default admin@example.com)
  --siteaccess NAME          the public siteaccess the API answers in (default site)
  --origin URL               a front end allowed to call the API from a browser (default
                             http://localhost:5173, the Vite development server; repeat for more)
  --key-public               also make a PUBLIC read key, when the image has ${PUBLIC_KEY_COMMAND}
                             (otherwise a warning says how to make one by hand)
  --admin-key                also make a read key of the administrator, for exponential-codegen
                             (EXPONENTIAL_API_KEY; keep it out of the browser and out of git)
  --runtime docker|podman    (default docker)
  --timeout SECONDS          how long to wait for the first start (default 600)
  --dry-run                  print the commands, run nothing
  --help                     this text

The administrator is "admin"; the generated password is in ${ADMIN_PASSWORD_FILE} in the container:
  docker exec exponential-dev cat ${ADMIN_PASSWORD_FILE}
`;

/**
 * Checks an image: a bare tag of the official image (`edge`, `edge-velocity`, `<x.y.z>`) becomes
 * `ghcr.io/se7enxweb/exponential:<tag>`; anything else must be a full reference (a registry or repository path with a
 * tag or a digest).
 *
 * @example
 * ```ts
 * checkImage('edge');                           // 'ghcr.io/se7enxweb/exponential:edge'
 * checkImage('registry.example.com/exp:6.0.15'); // 'registry.example.com/exp:6.0.15'
 * ```
 * @throws UsageError when it is neither.
 */
export function checkImage(value: string): string {
  if (/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/.test(value)) return `${IMAGE_REPOSITORY}:${value}`;
  const full = /^[a-z0-9]+(?:[._-][a-z0-9]+)*(?::[0-9]{1,5})?(?:\/[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*)+(?::[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}|@sha256:[0-9a-f]{64})$/;
  if (full.test(value)) return value;
  throw new UsageError(`--image takes a tag of ${IMAGE_REPOSITORY} (edge, edge-velocity, <x.y.z>) or a full reference such as ${IMAGE_REPOSITORY}:edge; got ${JSON.stringify(value)}`);
}

/**
 * Parses the server command's line (after `server`).
 *
 * @example
 * ```ts
 * parseServerArgs(['--engine', 'apache', '--port', '8081']).image; // 'ghcr.io/se7enxweb/exponential:edge'
 * ```
 * @throws UsageError on an unknown flag or a wrong value.
 */
export function parseServerArgs(argv: readonly string[]): ServerOptions & { help: boolean } {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv],
      strict: true,
      allowPositionals: false,
      options: {
        engine: { type: 'string' },
        image: { type: 'string' },
        name: { type: 'string' },
        port: { type: 'string' },
        'admin-email': { type: 'string' },
        siteaccess: { type: 'string' },
        origin: { type: 'string', multiple: true },
        'key-public': { type: 'boolean' },
        'admin-key': { type: 'boolean' },
        runtime: { type: 'string' },
        timeout: { type: 'string' },
        'dry-run': { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      },
    });
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
  const v = parsed.values;
  const engine = v.engine ?? 'velocity';
  if (engine !== 'velocity' && engine !== 'apache') throw new UsageError('--engine must be velocity or apache');
  const image = v.image === undefined ? IMAGES[engine] : checkImage(v.image);
  const name = v.name ?? 'exponential-dev';
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/.test(name)) throw new UsageError('--name takes letters, digits, _, . and -');
  const port = Number(v.port ?? '8080');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new UsageError('--port must be a number from 1 to 65535');
  const adminEmail = v['admin-email'] ?? 'admin@example.com';
  if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(adminEmail)) throw new UsageError('--admin-email is not an e-mail address');
  const siteaccess = checkSiteaccess(v.siteaccess ?? 'site');
  if (siteaccess === '') throw new UsageError('--siteaccess must name the public siteaccess');
  const origins = (v.origin ?? ['http://localhost:5173']).flatMap((o) => o.split(',')).map(checkOrigin);
  const runtime = v.runtime ?? 'docker';
  if (runtime !== 'docker' && runtime !== 'podman') throw new UsageError('--runtime must be docker or podman');
  const timeoutSeconds = Number(v.timeout ?? '600');
  if (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 10) throw new UsageError('--timeout must be at least 10 seconds');
  return {
    engine: v.image !== undefined && v.engine === undefined ? engineOf(image, []) : engine,
    image,
    name,
    port,
    adminEmail,
    siteaccess,
    origins,
    keyPublic: v['key-public'] ?? false,
    adminKey: v['admin-key'] ?? false,
    runtime,
    timeoutSeconds,
    dryRun: v['dry-run'] ?? false,
    help: v.help ?? false,
  };
}

/** The kernel's rule for an origin (rest.ini [CorsSettings], expGraphQLEnable::isOrigin). */
const ORIGIN = /^https?:\/\/[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{1,5})?\/?$/i;

/**
 * Checks an origin for CORS with the kernel's own rule: `http(s)://host[:port]`, an optional trailing slash, nothing
 * else (no path, no user, no IPv6 literal). The trailing slash is dropped.
 *
 * @example
 * ```ts
 * checkOrigin('http://localhost:5173/'); // 'http://localhost:5173'
 * ```
 * @throws UsageError when the kernel would refuse it.
 */
export function checkOrigin(value: string): string {
  const origin = value.trim();
  if (!ORIGIN.test(origin)) throw new UsageError(`--origin must be http(s)://host[:port] only: ${JSON.stringify(value)}`);
  return origin.replace(/\/$/, '');
}

/** The server of an image: Velocity when its environment says so or its tag names it. */
function engineOf(image: string, env: readonly string[]): Engine {
  const server = env.find((e) => e.startsWith('EXP_SERVER='));
  if (server) return server === 'EXP_SERVER=velocity' ? 'velocity' : 'apache';
  return /velocity/.test(image.split('/').pop() ?? '') ? 'velocity' : 'apache';
}

/**
 * The `docker run` command line of the container: the port on 127.0.0.1 only, SQLite, the data on named volumes
 * (kept when the container goes), the administrator's e-mail; the password is generated inside.
 *
 * @example
 * ```ts
 * dockerRunArgs(options); // ['run', '-d', '--name', 'exponential-dev', '-p', '127.0.0.1:8080:8080', ...]
 * ```
 */
export function dockerRunArgs(o: ServerOptions): string[] {
  return [
    'run', '-d', '--name', o.name,
    '-p', `127.0.0.1:${o.port}:8080`,
    '-v', `${o.name}-var:/var/www/exponential/var`,
    '-v', `${o.name}-override:/var/www/exponential/settings/override`,
    '-v', `${o.name}-siteaccess:/var/www/exponential/settings/siteaccess`,
    '-e', 'EXP_DB=sqlite',
    '-e', `EXP_ADMIN_EMAIL=${o.adminEmail}`,
    '-e', `EXP_SITE_URL=localhost:${o.port}`,
    o.image,
  ];
}

/**
 * The longest API key in a command's output: the kernel shows the key in full once and also names it by its first
 * characters, so the longest match is the key.
 *
 * @example
 * ```ts
 * extractKey('PASS API key expk_ab12 for admin, shown once:\n\n    expk_ab12cd34ef56\n'); // 'expk_ab12cd34ef56'
 * ```
 */
export function extractKey(output: string): string | undefined {
  const keys = output.match(/expk_[A-Za-z0-9_]+/g) ?? [];
  return keys.sort((a, b) => b.length - a.length)[0];
}

/** A key of the list of `exp:graphql:keys --list --format=json` that this command made. */
export interface MadeKey {
  prefix: string;
  name: string;
  owner: string;
  status: string;
}

/**
 * The keys this command made earlier (their names start with `create-exponentialcms`), from the JSON list of
 * `exp:graphql:keys`; revoked keys are left out. Anything that is not that list gives no keys.
 *
 * @example
 * ```ts
 * madeKeys('{"schema":"exp-graphql-keys/1","keys":[{"prefix":"expk_ab12","name":"create-exponentialcms codegen","owner":"admin","status":"active"}]}');
 * // [{ prefix: 'expk_ab12', name: 'create-exponentialcms codegen', owner: 'admin', status: 'active' }]
 * ```
 */
export function madeKeys(json: string): MadeKey[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json.slice(Math.max(0, json.indexOf('{'))));
  } catch {
    return [];
  }
  const keys = (parsed as { keys?: unknown }).keys;
  if (!Array.isArray(keys)) return [];
  const out: MadeKey[] = [];
  for (const entry of keys as unknown[]) {
    if (typeof entry !== 'object' || entry === null) continue;
    const e = entry as Record<string, unknown>;
    const text = (k: string): string => (typeof e[k] === 'string' ? (e[k] as string) : '');
    if (!text('name').startsWith(KEY_NAME_PREFIX) || /revoked|expired/i.test(text('status'))) continue;
    if (!/^expk_[A-Za-z0-9_]+$/.test(text('prefix'))) continue;
    out.push({ prefix: text('prefix'), name: text('name'), owner: text('owner'), status: text('status') });
  }
  return out;
}

/** What the server command talks to: injected, so tests run it without Docker. */
export interface ServerIo {
  out: (line: string) => void;
  err: (line: string) => void;
  run: Runner;
  fetch: (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
}

class ServerError extends Error {}

function quote(arg: string): string {
  return /^[A-Za-z0-9_./:=@,+-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, "'\\''")}'`;
}

/** The manual steps of a public read key, for an image without exp:graphql:public-key or when it failed. */
export function publicKeyManualSteps(o: Pick<ServerOptions, 'runtime' | 'name' | 'siteaccess'>): string {
  return `  A public read key needs a dedicated reader user whose role grants content/read and apikey/create (scope
  graphql:read) and nothing that writes; never the anonymous users' group or role. With that user (here: reader):
    ${o.runtime} exec ${o.name} php bin/php/console exp:graphql:keys --create --for=reader --scope=graphql:read --key-siteaccess=${o.siteaccess} --public --name='${KEY_NAME_PREFIX} public' --apply
  Guide: ${API_KEYS_GUIDE}
  Until then the app reads anonymously, which is enough for public content.
`;
}

/**
 * Runs the server command. Returns the exit code: 0 ready (key steps that failed are warnings), 1 a step of the site
 * failed (the message says which), 2 a wrong command line.
 *
 * @example
 * ```ts
 * const code = await runServer(['--key-public'], { out, err, run: runProgram, fetch, sleep, now: Date.now });
 * ```
 */
export async function runServer(argv: readonly string[], io: ServerIo): Promise<number> {
  let o;
  try {
    o = parseServerArgs(argv);
  } catch (error) {
    if (error instanceof UsageError) {
      io.err(`create-exponentialcms server: ${error.message}\n`);
      io.err(SERVER_USAGE);
      return 2;
    }
    throw error;
  }
  if (o.help) {
    io.out(SERVER_USAGE);
    return 0;
  }
  const rt = o.runtime;
  const cli = ['exec', o.name, 'php', 'bin/php/console'];

  if (o.dryRun) {
    const show = (args: string[]): void => io.out(`${[rt, ...args].map(quote).join(' ')}\n`);
    show(dockerRunArgs(o));
    io.out(`# wait until ${rt} inspect reports the container healthy\n`);
    if (o.engine === 'apache') io.out('# images built before the container fix: switch CGIPassAuth on, so the Authorization header reaches PHP\n');
    show(enableArgs(o, cli));
    if (o.keyPublic) show([...cli, PUBLIC_KEY_COMMAND, `--siteaccess=${o.siteaccess}`, '--apply']);
    if (o.adminKey) show(adminKeyArgs(o, cli));
    return 0;
  }

  try {
    const version = await io.run(rt, ['version', '--format', '{{.Server.Version}}']);
    if (version.code !== 0) {
      throw new ServerError(version.code === 127 ? `${rt} is not installed: see https://docs.docker.com/get-started/get-docker/` : `${rt} does not answer (is the daemon running?): ${version.stderr.trim().slice(0, 300)}`);
    }

    const state = await io.run(rt, ['inspect', '-f', '{{.State.Status}}', o.name]);
    if (state.code === 0) {
      const status = state.stdout.trim();
      o = await adoptExisting(io, o);
      io.out(`The container ${o.name} exists (${status}, ${o.image}, port ${o.port}): using it again (to start over: ${rt} rm -f ${o.name}).\n`);
      if (status !== 'running') await must(io, rt, ['start', o.name], `${rt} start ${o.name}`);
    } else {
      io.out(`Starting ${o.image} as ${o.name} on http://localhost:${o.port} ...\n`);
      await must(io, rt, dockerRunArgs(o), `${rt} run`);
    }
    await waitHealthy(io, o);

    if (o.engine === 'apache') {
      // Images built before the kernel's container fix keep the Authorization header from PHP-FPM, so API keys would
      // arrive as anonymous requests: switch CGIPassAuth on (a no-op for a newer image).
      await io.run(rt, ['exec', '-u', '0', o.name, 'sh', '-c',
        'f=$(readlink -f /etc/apache2/sites-enabled/exponential.conf 2>/dev/null) && [ -f "$f" ] && { grep -q CGIPassAuth "$f" || { sed -i "s|^\\( *\\)AllowOverride None|&\\n\\1CGIPassAuth On|" "$f" && apachectl -k graceful; }; }']);
    }

    // The API itself: no key flags here, so a key problem can never stop it
    const enable = await io.run(rt, enableArgs(o, cli));
    if (enable.code !== 0) throw new ServerError(`exp:graphql:enable failed (exit ${enable.code}): ${redact(`${enable.stdout}\n${enable.stderr}`.trim()).slice(-800)}`);

    // The API answers? Velocity's workers keep the settings of their start: restart once when it does not
    if (!(await probe(io, o))) {
      io.out('The API does not answer yet: restarting the container once ...\n');
      await must(io, rt, ['restart', o.name], `${rt} restart`);
      await waitHealthy(io, o);
      if (!(await probe(io, o))) throw new ServerError(`the GraphQL API of http://localhost:${o.port} does not answer: ${rt} logs ${o.name}`);
    }

    // Keys: optional, each failure a warning
    let existing: MadeKey[] = [];
    if (o.keyPublic || o.adminKey) {
      const list = await io.run(rt, [...cli, 'exp:graphql:keys', '--list', '--format=json']);
      existing = list.code === 0 ? madeKeys(list.stdout) : [];
      if (existing.length > 0) {
        io.out(`\nKeys made by earlier runs (a key is shown only once, when it is made; revoke one you no longer have):\n`);
        for (const k of existing) io.out(`  ${k.prefix}  "${k.name}"  ${k.owner}  ${k.status}   revoke: ${rt} exec ${o.name} php bin/php/console exp:graphql:keys --revoke=${k.prefix} --apply\n`);
      }
    }
    const publicKey = o.keyPublic ? await makePublicKey(io, o, cli) : undefined;

    let adminKey: string | undefined;
    if (o.adminKey) {
      const earlier = existing.find((k) => k.name === ADMIN_KEY_NAME);
      if (earlier) {
        io.err(`Warning: the administrator's read key "${ADMIN_KEY_NAME}" exists already (${earlier.prefix}): not making another. Use the one you saved, or revoke it (above) and run this again.\n`);
      } else {
        const made = await io.run(rt, adminKeyArgs(o, cli));
        adminKey = made.code === 0 ? extractKey(`${made.stdout}\n${made.stderr}`) : undefined;
        if (!adminKey) io.err(`Warning: the administrator's read key was not made: make one in the administration (My account, API keys), or run\n    ${[rt, ...adminKeyArgs(o, cli)].map(quote).join(' ')}\n`);
      }
    }

    io.out(`\nExponential 6 runs on http://localhost:${o.port} (administration: http://localhost:${o.port}/admin, user admin).\n`);
    io.out(`The administrator's password: ${rt} exec ${o.name} cat ${ADMIN_PASSWORD_FILE}\n`);
    io.out('\nPut these lines into .env.local of your app (create-exponentialcms writes the first two):\n\n');
    io.out(`VITE_EXPONENTIAL_URL=http://localhost:${o.port}\n`);
    io.out(`VITE_EXPONENTIAL_SITEACCESS=${o.siteaccess}\n`);
    if (publicKey) io.out(`VITE_EXPONENTIAL_PUBLIC_KEY=${publicKey}\n`);
    if (adminKey) {
      io.out(`\nFor exponential-codegen only (a key of the administrator: never in a VITE_ variable, never in git):\n\n`);
      io.out(`EXPONENTIAL_API_KEY=${adminKey}\n`);
    }
    io.out(`\nStop: ${rt} stop ${o.name}   Start again: ${rt} start ${o.name}   The data stays on the volumes ${o.name}-var, ${o.name}-override and ${o.name}-siteaccess.\n`);
    return 0;
  } catch (error) {
    if (error instanceof ServerError) {
      io.err(`create-exponentialcms server: ${error.message}\n`);
      return 1;
    }
    throw error;
  }
}

/**
 * An existing container keeps its own port and image: they are read from the runtime, and a flag that differs is
 * reported (the flags apply to a new container only).
 */
async function adoptExisting(io: ServerIo, o: ServerOptions): Promise<ServerOptions> {
  const rt = o.runtime;
  const portOut = await io.run(rt, ['port', o.name, '8080/tcp']);
  const port = Number(/:(\d{1,5})\s*$/m.exec(portOut.stdout.trim().split('\n')[0] ?? '')?.[1] ?? NaN);
  if (portOut.code !== 0 || !Number.isInteger(port)) {
    throw new ServerError(`the container ${o.name} does not publish port 8080: ${rt} rm -f ${o.name} and run this again`);
  }
  const info = await io.run(rt, ['inspect', '-f', '{{.Config.Image}}{{range .Config.Env}}\n{{.}}{{end}}', o.name]);
  const [image = o.image, ...env] = info.stdout.trim().split('\n');
  const differs: string[] = [];
  if (port !== o.port) differs.push(`port ${port} (not ${o.port})`);
  if (image !== o.image) differs.push(`image ${image} (not ${o.image})`);
  if (differs.length > 0) {
    io.err(`Note: the existing container ${o.name} runs with ${differs.join(' and ')}; it is used as it is. For other settings: ${rt} rm -f ${o.name}, or --name another.\n`);
  }
  return { ...o, port, image, engine: engineOf(image, env) };
}

async function makePublicKey(io: ServerIo, o: ServerOptions, cli: string[]): Promise<string | undefined> {
  const rt = o.runtime;
  const list = await io.run(rt, [...cli, 'list']);
  let supported = list.code === 0 && `${list.stdout}${list.stderr}`.includes(PUBLIC_KEY_COMMAND);
  if (!supported) {
    const help = await io.run(rt, [...cli, PUBLIC_KEY_COMMAND, '--help']);
    supported = help.code === 0 && /public/i.test(`${help.stdout}${help.stderr}`);
  }
  if (!supported) {
    io.err(`Warning: this image has no ${PUBLIC_KEY_COMMAND} yet, so no public read key was made.\n${publicKeyManualSteps(o)}`);
    return undefined;
  }
  const made = await io.run(rt, [...cli, PUBLIC_KEY_COMMAND, `--siteaccess=${o.siteaccess}`, '--apply']);
  const text = `${made.stdout}\n${made.stderr}`;
  if (made.code !== 0) {
    io.err(`Warning: ${PUBLIC_KEY_COMMAND} failed (exit ${made.code}): ${redact(text.trim()).slice(-400)}\n${publicKeyManualSteps(o)}`);
    return undefined;
  }
  const key = extractKey(text);
  // the full key appears only when one is made; a key that exists already is named by its prefix alone
  if (!key || key.length < 16) {
    io.err(`Note: the public read key exists already${key ? ` (${key})` : ''}: it is shown only when it is made. Use the one you saved, or revoke it (see the list above) and run this again.\n`);
    return undefined;
  }
  return key;
}

function enableArgs(o: ServerOptions, cli: string[]): string[] {
  return [...cli, 'exp:graphql:enable', `--siteaccess=${o.siteaccess}`, `--origin=${o.origins.join(',')}`, '--apply'];
}

function adminKeyArgs(o: ServerOptions, cli: string[]): string[] {
  return [...cli, 'exp:graphql:enable', `--siteaccess=${o.siteaccess}`, '--key-for=admin', `--key-name=${ADMIN_KEY_NAME}`, '--apply'];
}

async function must(io: ServerIo, command: string, args: string[], what: string): Promise<void> {
  const result = await io.run(command, args);
  if (result.code !== 0) throw new ServerError(`${what} failed (exit ${result.code}): ${redact(result.stderr.trim() || result.stdout.trim()).slice(-600)}`);
}

async function waitHealthy(io: ServerIo, o: ServerOptions): Promise<void> {
  const deadline = io.now() + o.timeoutSeconds * 1000;
  let last = '';
  for (;;) {
    const result = await io.run(o.runtime, ['inspect', '-f', '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}', o.name]);
    const status = result.stdout.trim();
    if (status === 'healthy') return;
    if (status === 'unhealthy' || status === 'exited' || status === 'dead') {
      throw new ServerError(`the container is ${status}: ${o.runtime} logs --tail 80 ${o.name}`);
    }
    if (status !== last) {
      io.out(`  ${status || 'starting'} ... (the first start installs the site: a minute or two)\n`);
      last = status;
    }
    if (io.now() >= deadline) throw new ServerError(`the container did not become healthy in ${o.timeoutSeconds} seconds: ${o.runtime} logs --tail 80 ${o.name}`);
    await io.sleep(5000);
  }
}

async function probe(io: ServerIo, o: ServerOptions): Promise<boolean> {
  try {
    const response = await io.fetch(`http://127.0.0.1:${o.port}/api/graphql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Siteaccess': o.siteaccess },
      body: JSON.stringify({ query: 'query Probe($alias: String) { node(urlAlias: $alias) { name } }', variables: { alias: '' } }),
      signal: AbortSignal.timeout(15000),
    });
    const text = await response.text();
    return response.ok && text.includes('"node"');
  } catch {
    return false;
  }
}
