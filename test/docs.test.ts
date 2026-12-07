import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

async function docs(): Promise<[string, string][]> {
  const root = process.cwd();
  const files = ['README.md', ...(await readdir(join(root, 'docs'))).filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`),
    ...(await readdir(join(root, 'docs', 'options'))).map((f) => `docs/options/${f}`),
    ...(await readdir(join(root, 'docs', 'frameworks'))).map((f) => `docs/frameworks/${f}`)];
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
  for (const file of ['docs/getting-started.md', 'docs/hello-world-snippet.md', 'docs/options/server.md']) {
    const text = (await docs()).find(([f]) => f === file)?.[1] ?? '';
    assert.match(text, /npx github:se7enxweb\/create-exponentialcms server/, file);
  }
  // The README shows the npm commands; until the release a note under Install (removed by the release commit) says
  // to run the GitHub copy with --sdk-source github instead.
  const readme = (await docs()).find(([f]) => f === 'README.md')?.[1] ?? '';
  assert.match(readme, /npm create exponentialcms@latest -- server/);
  const note = /^> Not on npm yet\b[^\n]*(?:\n>[^\n]*)*/m.exec(readme)?.[0] ?? '';
  if (note) {
    assert.match(note, /npx github:se7enxweb\/create-exponentialcms/);
    assert.match(note, /--sdk-source github/);
  }
});

test('one guide per full-stack starter, listed in getting-started, the README and the framework option', async () => {
  const all = Object.fromEntries(await docs());
  for (const framework of ['next', 'nuxt', 'sveltekit', 'astro']) {
    const guide = all[`docs/frameworks/${framework}.md`] ?? '';
    assert.match(guide, new RegExp(`--framework ${framework}`), framework);
    for (const topic of ['/api/revalidate', '/api/preview', 'npm run codegen', '## Security']) assert.ok(guide.includes(topic), `${framework}: ${topic}`);
    assert.doesNotMatch(guide, /alpha\.se7enx|\.my\.se7enx/, `${framework}: an internal host`);
    for (const file of ['docs/getting-started.md', 'README.md', 'docs/options/framework.md']) {
      assert.ok((all[file] ?? '').includes(`frameworks/${framework}.md`), `${file} links ${framework}`);
    }
  }
});
