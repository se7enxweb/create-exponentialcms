import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { checkRelativePath, prepareTarget, TargetError, writeProject } from '../src/write.js';
import { tempDir } from './helpers.js';

test('a new directory is made; an empty one and one with only .git are taken', async () => {
  const base = await tempDir();
  assert.ok((await prepareTarget('new/app', base)).endsWith(join('new', 'app')));
  await mkdir(join(base, 'empty'));
  await prepareTarget('empty', base);
  await mkdir(join(base, 'repo', '.git'), { recursive: true });
  await prepareTarget('repo', base);
});

test('a directory with files, a file and a symbolic link are refused', async () => {
  const base = await tempDir();
  await mkdir(join(base, 'full'));
  await writeFile(join(base, 'full', 'keep.txt'), 'mine');
  await assert.rejects(prepareTarget('full', base), (e: unknown) => e instanceof TargetError && /not empty \(keep\.txt\)/.test(e.message));
  await writeFile(join(base, 'file'), 'x');
  await assert.rejects(prepareTarget('file', base), /not a directory/);
  await mkdir(join(base, 'real'));
  await symlink(join(base, 'real'), join(base, 'link'));
  await assert.rejects(prepareTarget('link', base), /symbolic link/);
});

test('files are written exclusively, never over a file and never through a link out of the target', async () => {
  const base = await tempDir();
  const root = await prepareTarget('app', base);
  assert.deepEqual(await writeProject(root, [{ path: 'src/a.ts', content: 'a' }, { path: 'b.txt', content: 'b' }]), ['src/a.ts', 'b.txt']);
  assert.equal(await readFile(join(root, 'src', 'a.ts'), 'utf8'), 'a');
  await assert.rejects(writeProject(root, [{ path: 'b.txt', content: 'again' }]), /EEXIST/);
  assert.equal(await readFile(join(root, 'b.txt'), 'utf8'), 'b');
  // a link inside the target that points outside it
  await mkdir(join(base, 'outside'));
  await symlink(join(base, 'outside'), join(root, 'server'));
  await assert.rejects(writeProject(root, [{ path: 'server/x.ts', content: 'x' }]), /outside/);
  // a link at the file itself
  await symlink(join(base, 'outside', 'target.txt'), join(root, 'c.txt'));
  await assert.rejects(writeProject(root, [{ path: 'c.txt', content: 'x' }]), /EEXIST/);
});

test('unsafe file names are refused before anything is written', async () => {
  for (const bad of ['', '/etc/passwd', '../x', 'a/../b', 'a//b', './a', 'a\\b', 'a b', 'a/.']) {
    assert.throws(() => checkRelativePath(bad), TargetError, bad);
  }
  checkRelativePath('.env.local');
  checkRelativePath('src/App.vue');
  // the route files of the full-stack starters
  checkRelativePath('src/app/[[...path]]/page.tsx');
  checkRelativePath('src/routes/[...path]/+page.server.ts');
  for (const bad of ['a/..', '[..]/../x', 'a/b c', 'a/$x', 'a/x;y']) assert.throws(() => checkRelativePath(bad), TargetError, bad);
  const root = await prepareTarget('app', await tempDir());
  await assert.rejects(writeProject(root, [{ path: 'ok.txt', content: '' }, { path: '../evil', content: '' }]), TargetError);
  await assert.rejects(readFile(join(root, 'ok.txt')), /ENOENT/);
});
