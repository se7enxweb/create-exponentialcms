import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import type { CreateIo } from '../src/create.js';
import type { RunOptions, RunResult } from '../src/run.js';

/** A fresh directory below build-test/ (never the system's temp directory). */
export async function tempDir(): Promise<string> {
  const base = join(process.cwd(), 'build-test', 'tmp');
  await mkdir(base, { recursive: true });
  return mkdtemp(join(base, 'case-'));
}

export interface Call {
  command: string;
  args: readonly string[];
  options: RunOptions | undefined;
}

/** A fake program runner: records every call and answers from a function. */
export function fakeRunner(answer: (call: Call) => Partial<RunResult> = () => ({})): { run: (c: string, a: readonly string[], o?: RunOptions) => Promise<RunResult>; calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    run: async (command, args, options) => {
      const call = { command, args, options };
      calls.push(call);
      return { code: 0, stdout: '', stderr: '', ...answer(call) };
    },
  };
}

/** The io of the wizard, collecting the output. */
export function fakeCreateIo(cwd: string, overrides: Partial<CreateIo> = {}): CreateIo & { stdout: string[]; stderr: string[] } {
  const stdout: string[] = [];
  const stderr: string[] = [];
  return {
    stdout,
    stderr,
    out: (l) => void stdout.push(l),
    err: (l) => void stderr.push(l),
    env: {},
    cwd,
    run: fakeRunner().run,
    ...overrides,
  };
}
