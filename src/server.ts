/**
 * `create-exponentialcms server`: Exponential 6 in a container for development. Starts the official image (Velocity
 * by default), waits until it is healthy, switches the GraphQL API on for the public siteaccess with the Vite
 * development server as an allowed origin, optionally makes a public read key, and prints the lines for .env.local.
 * It never prints the administrator's password; it says where it is.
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

/** The official image: Velocity (`edge-velocity`) or Apache with PHP-FPM (`edge`), both from the main branch. */
export const IMAGES: Readonly<Record<Engine, string>> = {
  velocity: 'ghcr.io/se7enxweb/exponential:edge-velocity',
  apache: 'ghcr.io/se7enxweb/exponential:edge',
};

/** The user a public read key belongs to: made in the anonymous users' group, so it may only read. */
export const READER_LOGIN = 'frontend-reader';

/** Where the image writes the generated administrator password (readable by www-data only). */
export const ADMIN_PASSWORD_FILE = 'var/log/initial-admin-password';

export const SERVER_USAGE = `Usage: create-exponentialcms server [options]

Starts Exponential 6 in a container on http://localhost:<port>, switches the GraphQL API on and prints
the lines for .env.local. Needs Docker (or Podman). Nothing is removed: an existing container of the
same name is started and used again.

Options:
  --engine velocity|apache   the server in the image (default velocity: ${IMAGES.velocity})
  --image IMAGE              another image (a fixed tag such as 6.0.15-velocity)
  --name NAME                the container's name (default exponential-dev)
  --port PORT                the port on 127.0.0.1 (default 8080)
  --admin-email EMAIL        the administrator's e-mail (default admin@example.com)
  --siteaccess NAME          the public siteaccess the API answers in (default site)
  --origin URL               a front end allowed to call the API from a browser (default
                             http://localhost:5173, the Vite development server; repeat for more)
  --key-public               also make a PUBLIC read key (only graphql:read, only the siteaccess,
                             owned by a user who only reads); Exponential 6.0.15 or later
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
  const image = v.image ?? IMAGES[engine];
  if (!/^[a-z0-9][a-z0-9._/:@-]{0,254}$/.test(image)) throw new UsageError(`--image is not an image reference: ${JSON.stringify(image)}`);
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
    engine,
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

/**
 * Checks an origin for CORS: http or https, a host and maybe a port, nothing else.
 *
 * @example
 * ```ts
 * checkOrigin('http://localhost:5173/'); // 'http://localhost:5173'
 * ```
 * @throws UsageError when it is not one.
 */
export function checkOrigin(value: string): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new UsageError(`--origin is not an address: ${JSON.stringify(value)}`);
  }
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) {
    throw new UsageError(`--origin must be scheme://host[:port] only: ${JSON.stringify(value)}`);
  }
  return url.origin;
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
 * The longest API key in a command's output: exp:graphql:enable shows the key in full once and also names it by its
 * first characters, so the longest match is the key.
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

/**
 * Runs the server command. Returns the exit code: 0 ready, 1 a step failed (the message says which), 2 a wrong
 * command line.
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
    if (o.keyPublic) show([...cli, 'exp:user:create', `--login=${READER_LOGIN}`, `--email=${READER_LOGIN}@example.invalid`, '--group=Anonymous Users', '--generate-password', '--apply']);
    show(enableArgs(o, cli));
    if (o.adminKey) show([...cli, 'exp:graphql:enable', `--siteaccess=${o.siteaccess}`, '--key-for=admin', '--key-name=create-exponentialcms codegen', '--apply']);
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
      io.out(`The container ${o.name} exists (${status}): using it again (to start over: ${rt} rm -f ${o.name}).\n`);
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

    let keyPublic = o.keyPublic;
    if (keyPublic) {
      const help = await io.run(rt, [...cli, 'exp:graphql:enable', '--help']);
      if (!`${help.stdout}${help.stderr}`.includes('key-public')) {
        io.err('This image has no public read keys yet (Exponential 6.0.15 or later): continuing with anonymous reads.\n');
        keyPublic = false;
      } else {
        const user = await io.run(rt, [...cli, 'exp:user:create', `--login=${READER_LOGIN}`, `--email=${READER_LOGIN}@example.invalid`, '--group=Anonymous Users', '--generate-password', '--apply']);
        // the output holds the generated password of that user: it is never shown
        if (user.code !== 0 && !/exist|taken|already/i.test(`${user.stdout}${user.stderr}`)) {
          io.err(`Could not make the user ${READER_LOGIN} for the public key (exit ${user.code}): continuing with anonymous reads.\n`);
          keyPublic = false;
        }
      }
    }

    const enable = await io.run(rt, enableArgs({ ...o, keyPublic }, cli));
    const enableText = `${enable.stdout}\n${enable.stderr}`;
    if (enable.code !== 0) throw new ServerError(`exp:graphql:enable failed (exit ${enable.code}): ${redact(enableText.trim()).slice(-800)}`);
    const publicKey = keyPublic ? extractKey(enableText) : undefined;
    if (keyPublic && !publicKey) io.err('The public read key was not made (see exp:graphql:keys --list in the container): continuing with anonymous reads.\n');

    let adminKey: string | undefined;
    if (o.adminKey) {
      const made = await io.run(rt, [...cli, 'exp:graphql:enable', `--siteaccess=${o.siteaccess}`, '--key-for=admin', '--key-name=create-exponentialcms codegen', '--apply']);
      adminKey = made.code === 0 ? extractKey(`${made.stdout}\n${made.stderr}`) : undefined;
      if (!adminKey) io.err('The administrator\'s read key was not made: make one in the administration (My account, API keys).\n');
    }

    // The API answers? Velocity's workers keep the settings of their start: restart once when it does not
    if (!(await probe(io, o))) {
      io.out('The API does not answer yet: restarting the container once ...\n');
      await must(io, rt, ['restart', o.name], `${rt} restart`);
      await waitHealthy(io, o);
      if (!(await probe(io, o))) throw new ServerError(`the GraphQL API of http://localhost:${o.port} does not answer: ${rt} logs ${o.name}`);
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

function enableArgs(o: ServerOptions, cli: string[]): string[] {
  const args = [...cli, 'exp:graphql:enable', `--siteaccess=${o.siteaccess}`, `--origin=${o.origins.join(',')}`];
  if (o.keyPublic) args.push(`--key-for=${READER_LOGIN}`, '--key-public', '--key-name=create-exponentialcms public');
  args.push('--apply');
  return args;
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
