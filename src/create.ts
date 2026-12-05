/**
 * The wizard: options from the command line and the prompts, the files of the template, then (when asked) the install
 * and the content types.
 */

import { open } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { askMissing, type Ask } from './prompts.js';
import {
  DEFAULTS,
  detectPackageManager,
  isFullStack,
  packageName,
  parseCreateArgs,
  redact,
  USAGE,
  UsageError,
  type ProjectOptions,
} from './options.js';
import { contentTypesFile, installCommand, renderProject, runCommand } from './templates.js';
import { STARTERS } from './starters.js';
import { prepareTarget, TargetError, writeProject } from './write.js';
import type { Runner } from './run.js';
import { VERSION } from './version.js';

/** What the wizard talks to: injected, so tests run it without a terminal or a network. */
export interface CreateIo {
  out: (line: string) => void;
  err: (line: string) => void;
  env: Readonly<Record<string, string | undefined>>;
  cwd: string;
  /** Present when a person can answer questions; absent in CI and with a pipe. */
  ask?: Ask;
  /** Runs the package manager (install, codegen). */
  run: Runner;
}

/** The largest key file read, in bytes. */
const KEY_FILE_LIMIT = 4096;

/**
 * Reads a signed-in API key from a file: the first line, trimmed; refused when it is too long or has characters a
 * key never has.
 *
 * @example
 * ```ts
 * const key = await readKeyFile('.exponential-key');
 * ```
 * @throws UsageError when the file cannot be read or holds no key.
 */
export async function readKeyFile(path: string): Promise<string> {
  let text: string;
  try {
    const handle = await open(path, 'r');
    try {
      const buffer = Buffer.alloc(KEY_FILE_LIMIT + 1);
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
      if (bytesRead > KEY_FILE_LIMIT) throw new UsageError(`--key-file ${path} is larger than ${KEY_FILE_LIMIT} bytes: not a key file`);
      text = buffer.subarray(0, bytesRead).toString('utf8');
    } finally {
      await handle.close();
    }
  } catch (error) {
    if (error instanceof UsageError) throw error;
    throw new UsageError(`--key-file ${path} cannot be read`);
  }
  const key = (text.split(/\r?\n/)[0] ?? '').trim();
  if (!/^[A-Za-z0-9_.~+/=-]{8,512}$/.test(key)) throw new UsageError(`--key-file ${path} does not hold a key on its first line`);
  return key;
}

/**
 * Runs the wizard with a command line (after the program name). Returns the exit code: 0 done, 1 a step failed
 * (the files are written; the message says what to run), 2 a wrong command line or target.
 *
 * @example
 * ```ts
 * const code = await runCreate(['my-site', '--framework', 'vue', '--yes'], io);
 * ```
 */
export async function runCreate(argv: readonly string[], io: CreateIo): Promise<number> {
  let parsed;
  try {
    parsed = parseCreateArgs(argv);
  } catch (error) {
    if (error instanceof UsageError) {
      io.err(`create-exponentialcms: ${error.message}\n`);
      io.err(USAGE);
      return 2;
    }
    throw error;
  }
  if (parsed.help) {
    io.out(USAGE);
    return 0;
  }
  if (parsed.version) {
    io.out(`${VERSION}\n`);
    return 0;
  }

  let partial = parsed.partial;
  partial.packageManager ??= detectPackageManager(io.env['npm_config_user_agent']);
  partial.sdkSource ??= DEFAULTS.sdkSource;
  let keyEnv = parsed.keyEnv;
  try {
    if (io.ask && !parsed.yes) {
      io.out('create-exponentialcms: an app on Exponential (React, Vue, Next.js, Nuxt, SvelteKit, Astro). Enter takes the value in brackets.\n');
      partial = await askMissing(partial, io.ask);
      if (partial.codegen && keyEnv === undefined && parsed.keyFile === undefined) {
        const answer = await io.ask('Environment variable that holds a signed-in API key (empty: run codegen later)', io.env['EXPONENTIAL_API_KEY'] ? 'EXPONENTIAL_API_KEY' : '');
        if (answer !== '') keyEnv = parseCreateArgs(['--key-env', answer]).keyEnv;
      }
    }
  } catch (error) {
    if (error instanceof UsageError) {
      io.err(`create-exponentialcms: ${error.message}\n`);
      return 2;
    }
    throw error;
  }

  const dir = partial.dir ?? DEFAULTS.dir;
  const framework = partial.framework ?? DEFAULTS.framework;
  const fullStack = isFullStack(framework);
  if (fullStack && partial.webhooks === false) {
    io.err(`create-exponentialcms: the ${framework} starter always has its webhook route (/api/revalidate); --no-webhooks applies to react and vue only\n`);
    return 2;
  }
  for (const [flag, on] of [['layouts', partial.layouts], ['auth', partial.auth], ['forms', partial.forms], ['realtime', partial.realtime], ['commerce', partial.commerce]] as const) {
    if (!fullStack && on) {
      io.err(`create-exponentialcms: --${flag} applies to the full-stack starters (next, nuxt, sveltekit, astro), not to ${framework}\n`);
      return 2;
    }
  }
  const options: ProjectOptions = {
    dir,
    name: packageName(dir),
    framework,
    url: partial.url ?? DEFAULTS.url,
    siteaccess: partial.siteaccess ?? DEFAULTS.siteaccess,
    // the full-stack starters always carry the types; codegen runs when a key is given (unless --no-codegen)
    codegen: partial.codegen ?? fullStack,
    webhooks: fullStack || (partial.webhooks ?? false),
    aiTools: partial.aiTools ?? false,
    layouts: fullStack && (partial.layouts ?? false),
    auth: fullStack && (partial.auth ?? false),
    forms: fullStack && (partial.forms ?? false),
    realtime: fullStack && (partial.realtime ?? false),
    commerce: fullStack && (partial.commerce ?? false),
    packageManager: partial.packageManager ?? DEFAULTS.packageManager,
    sdkSource: partial.sdkSource ?? DEFAULTS.sdkSource,
    install: partial.install ?? false,
  };

  let key: string | undefined;
  try {
    if (parsed.keyFile !== undefined) key = await readKeyFile(resolve(io.cwd, parsed.keyFile));
  } catch (error) {
    if (error instanceof UsageError) {
      io.err(`create-exponentialcms: ${error.message}\n`);
      return 2;
    }
    throw error;
  }
  if (keyEnv !== undefined) {
    key = io.env[keyEnv]?.trim() || undefined;
    if (!key) io.err(`create-exponentialcms: the environment variable ${keyEnv} is empty: the content types are left for later\n`);
  }
  if (key && !options.codegen) {
    io.err('create-exponentialcms: a key was given without --codegen: it is not used\n');
  }

  let root: string;
  try {
    root = await prepareTarget(options.dir, io.cwd);
    const written = await writeProject(root, renderProject(options));
    io.out(`Wrote ${written.length} files to ${options.dir} (${isFullStack(options.framework) ? STARTERS[options.framework].title : `${options.framework}, Vite`}, TypeScript).\n`);
  } catch (error) {
    if (error instanceof TargetError) {
      io.err(`create-exponentialcms: ${error.message}\n`);
      return 2;
    }
    throw error;
  }

  const pm = options.packageManager;
  let code = 0;
  let installed = false;
  if (options.install) {
    io.out(`Installing the dependencies (${installCommand(pm)}) ...\n`);
    const result = await io.run(pm, ['install'], { cwd: root, env: io.env, inherit: true });
    installed = result.code === 0;
    if (!installed) {
      io.err(`create-exponentialcms: ${installCommand(pm)} failed (exit ${result.code}); run it again in ${options.dir}\n`);
      code = 1;
    }
  }
  const typesFile = contentTypesFile(options.framework);
  if (options.codegen) {
    if (installed && key) {
      io.out(`Generating the content types of ${options.url} into ${typesFile} ...\n`);
      // The key goes to the child in its environment only: never on a command line
      const env = { ...io.env, EXPONENTIAL_API_KEY: key };
      const result = await io.run(pm, pm === 'npm' || pm === 'bun' ? ['run', 'codegen'] : ['codegen'], { cwd: root, env, inherit: false });
      if (result.code === 0) {
        io.out(`${redact((result.stdout.trim() || result.stderr.trim()).split('\n').pop() ?? '')}\n`);
      } else {
        io.err(`create-exponentialcms: the content types could not be generated: ${redact(result.stderr.trim() || result.stdout.trim()).slice(-600)}\n`);
        io.err(`  ${typesFile} keeps its placeholder; run: EXPONENTIAL_API_KEY=expk_... ${runCommand(pm, 'codegen')}\n`);
        code = 1;
      }
    } else {
      io.out(
        `The content types: ${typesFile} is a placeholder${fullStack ? ' (the classes of a standard install: folder, article, image, user; the app compiles and runs with it)' : ''} until you run, with a key of a signed-in user,\n  EXPONENTIAL_API_KEY=expk_... ${runCommand(pm, 'codegen')}\n`,
      );
    }
  } else if (fullStack) {
    io.out(`The content types: ${typesFile} is a placeholder (a standard install's classes) until you run EXPONENTIAL_API_KEY=expk_... ${runCommand(pm, 'codegen')}\n`);
  }

  const cd = relative(io.cwd, root) || '.';
  io.out('\nNext:\n');
  if (cd !== '.') io.out(`  cd ${/\s/.test(cd) ? JSON.stringify(cd) : cd}\n`);
  if (!installed) io.out(`  ${installCommand(pm)}\n`);
  io.out(`  ${runCommand(pm, 'dev')}\n`);
  if (isFullStack(options.framework)) {
    const starter = STARTERS[options.framework];
    io.out(`\nOpen ${starter.devUrl}: the front page of ${options.url}, and every content by its URL alias. Set EXPONENTIAL_WEBHOOK_SECRET in ${starter.envFile} for /api/revalidate; README.md has the rest.\n`);
  } else {
    io.out(`\nOpen http://localhost:5173: the front page of ${options.url} and the content below it.\n`);
  }
  return code;
}
