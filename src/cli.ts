#!/usr/bin/env node
/**
 * The command: `create-exponentialcms [dir] [options]` scaffolds an app, `create-exponentialcms server` starts
 * Exponential 6 in a container.
 */

import { setTimeout as sleep } from 'node:timers/promises';
import { runCreate } from './create.js';
import { terminalAsk } from './prompts.js';
import { runProgram } from './run.js';
import { runServer } from './server.js';

const argv = process.argv.slice(2);
const out = (line: string): void => void process.stdout.write(line);
const err = (line: string): void => void process.stderr.write(line);

let code: number;
if (argv[0] === 'server') {
  code = await runServer(argv.slice(1), { out, err, run: runProgram, fetch: (url, init) => fetch(url, init), sleep: (ms) => sleep(ms), now: Date.now });
} else {
  const interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY) && !process.env['CI'];
  const terminal = interactive ? terminalAsk(process.stdin, process.stdout) : undefined;
  try {
    code = await runCreate(argv, { out, err, env: process.env, cwd: process.cwd(), run: runProgram, ...(terminal ? { ask: terminal.ask } : {}) });
  } finally {
    terminal?.close();
  }
}
process.exitCode = code;
