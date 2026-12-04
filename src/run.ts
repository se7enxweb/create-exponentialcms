/**
 * Runs a program (the package manager, docker): no shell, arguments as a list, so no value is ever read by a shell.
 */

import { spawn } from 'node:child_process';

/** The options of one run. */
export interface RunOptions {
  cwd?: string;
  env?: Readonly<Record<string, string | undefined>>;
  /** Show the output on the terminal instead of collecting it. */
  inherit?: boolean;
  /** Text for the program's standard input. */
  input?: string;
}

/** What a run gave: the exit code (127 when the program is missing) and, unless inherited, the output. */
export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

/** Runs a program; never rejects (a missing program is exit code 127). */
export type Runner = (command: string, args: readonly string[], options?: RunOptions) => Promise<RunResult>;

/**
 * The real runner, on node:child_process. On Windows, npm, pnpm and yarn are .cmd files that need a shell; the
 * arguments are then the wizard's own constants and checked values, never free text.
 *
 * @example
 * ```ts
 * const { code, stdout } = await runProgram('docker', ['version', '--format', '{{.Server.Version}}']);
 * ```
 */
export const runProgram: Runner = (command, args, options = {}) =>
  new Promise((resolvePromise) => {
    const child = spawn(command, [...args], {
      cwd: options.cwd,
      env: options.env ? { ...options.env } : process.env,
      stdio: [options.input === undefined ? 'ignore' : 'pipe', options.inherit ? 'inherit' : 'pipe', options.inherit ? 'inherit' : 'pipe'],
      shell: process.platform === 'win32' && /^(npm|pnpm|yarn|npx)$/.test(command),
    });
    let stdout = '';
    let stderr = '';
    child.stdout?.on('data', (chunk: Buffer) => (stdout += chunk.toString('utf8')));
    child.stderr?.on('data', (chunk: Buffer) => (stderr += chunk.toString('utf8')));
    if (options.input !== undefined) child.stdin?.end(options.input);
    child.on('error', (error: NodeJS.ErrnoException) => resolvePromise({ code: error.code === 'ENOENT' ? 127 : 1, stdout, stderr: stderr || error.message }));
    child.on('close', (code) => resolvePromise({ code: code ?? 1, stdout, stderr }));
  });
