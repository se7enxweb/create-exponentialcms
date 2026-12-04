/**
 * Writes the files of a new app, safely: into a directory that is new or empty, never through a symbolic link, never
 * over a file, never outside the directory.
 */

import { lstat, mkdir, open, readdir, realpath } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { ProjectFile } from './templates.js';

/** The target cannot be written: the message says why; nothing was written. */
export class TargetError extends Error {
  override name = 'TargetError';
}

/**
 * Checks a file path of a template: relative, `/`-separated, no empty part, no `.` or `..`, only safe characters
 * (letters, digits, `. _ -`, and the `[ ] +` of route files such as `[...path]/+page.svelte`).
 *
 * @example
 * ```ts
 * checkRelativePath('src/App.tsx'); // ok
 * checkRelativePath('../x');        // throws
 * ```
 * @throws TargetError when the path could leave the directory.
 */
export function checkRelativePath(path: string): void {
  if (path === '' || isAbsolute(path) || path.includes('\\')) throw new TargetError(`unsafe file name: ${JSON.stringify(path)}`);
  for (const part of path.split('/')) {
    if (part === '' || part === '.' || part === '..' || !/^[A-Za-z0-9._+[\]-]+$/.test(part)) {
      throw new TargetError(`unsafe file name: ${JSON.stringify(path)}`);
    }
  }
}

/**
 * Prepares the target directory: creates it when it is missing; refuses one that is a symbolic link, is not a
 * directory, or holds anything (a `.git` directory alone is allowed, as `git init` leaves it).
 *
 * @example
 * ```ts
 * const root = await prepareTarget('my-site'); // the absolute, real path
 * ```
 * @throws TargetError with the reason.
 */
export async function prepareTarget(dir: string, cwd: string = process.cwd()): Promise<string> {
  const target = resolve(cwd, dir);
  let info;
  try {
    info = await lstat(target);
  } catch {
    info = undefined;
  }
  if (info) {
    if (info.isSymbolicLink()) throw new TargetError(`${dir} is a symbolic link: give the real directory`);
    if (!info.isDirectory()) throw new TargetError(`${dir} exists and is not a directory`);
    const entries = (await readdir(target)).filter((name) => name !== '.git');
    if (entries.length > 0) {
      throw new TargetError(`${dir} is not empty (${entries.slice(0, 3).join(', ')}${entries.length > 3 ? ' ...' : ''}): choose a new directory`);
    }
  } else {
    await mkdir(target, { recursive: true });
  }
  // the real path: parents may be links (a home directory on another disk), which is fine; below it, nothing may be
  return realpath(target);
}

/**
 * Writes the files below a directory made by {@link prepareTarget}. Each file is created exclusively (`wx`: never
 * over an existing file or a link), each directory is checked to be a real directory below the root.
 *
 * @example
 * ```ts
 * const root = await prepareTarget('my-site');
 * await writeProject(root, renderProject(options));
 * ```
 * @throws TargetError when a path is unsafe or would leave the root.
 */
export async function writeProject(root: string, files: readonly ProjectFile[], mode = 0o644): Promise<string[]> {
  for (const file of files) checkRelativePath(file.path);
  const written: string[] = [];
  for (const file of files) {
    const target = join(root, ...file.path.split('/'));
    const parent = dirname(target);
    await mkdir(parent, { recursive: true });
    const realParent = await realpath(parent);
    const rel = relative(root, realParent);
    if (rel.startsWith('..') || isAbsolute(rel) || (rel !== '' && rel.split(sep).includes('..'))) {
      throw new TargetError(`${file.path} would be written outside ${root}`);
    }
    const handle = await open(join(realParent, file.path.split('/').pop() ?? ''), 'wx', mode);
    try {
      await handle.writeFile(file.content, 'utf8');
    } finally {
      await handle.close();
    }
    written.push(file.path);
  }
  return written;
}
