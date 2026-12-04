import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { VERSION } from '../src/version.js';
import * as api from '../src/index.js';

test('VERSION equals package.json, and the library exports the steps', async () => {
  const pkg = JSON.parse(await readFile(join(process.cwd(), 'package.json'), 'utf8')) as { version: string; bin: Record<string, string> };
  assert.equal(VERSION, pkg.version);
  assert.equal(pkg.bin['create-exponentialcms'], './dist/cli.js');
  for (const name of ['runCreate', 'runServer', 'renderProject', 'parseCreateArgs', 'prepareTarget', 'writeProject', 'sdkSpec']) {
    assert.equal(typeof (api as Record<string, unknown>)[name], 'function', name);
  }
});
