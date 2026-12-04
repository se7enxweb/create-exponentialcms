import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

async function docs(): Promise<[string, string][]> {
  const root = process.cwd();
  const files = ['README.md', ...(await readdir(join(root, 'docs'))).filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`),
    ...(await readdir(join(root, 'docs', 'options'))).map((f) => `docs/options/${f}`)];
  return Promise.all(files.map(async (f) => [f, await readFile(join(root, f), 'utf8')] as [string, string]));
}

test('the copy-paste commands work before the npm release', async () => {
  for (const [file, text] of await docs()) {
    assert.doesNotMatch(text, /npx create-exponentialcms/, `${file}: npx of an unpublished package`);
    for (const line of text.split('\n').filter((l) => /^(EXPONENTIAL_API_KEY=\S+ )?npx github:se7enxweb\/create-exponentialcms (?!server)/.test(l))) {
      assert.match(line, /--sdk-source github/, `${file}: ${line}`);
    }
    for (const line of text.split('\n').filter((l) => l.includes('exp:graphql:enable'))) {
      assert.match(line, /--siteaccess=/, `${file}: ${line}`);
    }
    assert.doesNotMatch(text, /Anonymous Users|frontend-reader|#v1\.0\.0/, file);
  }
  for (const file of ['README.md', 'docs/getting-started.md', 'docs/hello-world-snippet.md', 'docs/options/server.md']) {
    const text = (await docs()).find(([f]) => f === file)?.[1] ?? '';
    assert.match(text, /npx github:se7enxweb\/create-exponentialcms server/, file);
  }
});
