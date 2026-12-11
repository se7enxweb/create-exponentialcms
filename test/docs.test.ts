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

test('the copy-paste commands use the npm release', async () => {
  for (const [file, text] of await docs()) {
    assert.doesNotMatch(text, /npx create-exponentialcms/, `${file}: npx instead of npm create`);
    assert.doesNotMatch(text, /npx github:se7enxweb\/create-exponentialcms/, `${file}: the GitHub copy instead of the npm release`);
    assert.doesNotMatch(text, /not on npm yet|not published yet|after the npm release|until the packages are on npm/i, `${file}: a note from before the npm release`);
    // npm passes the wizard's options on only after --
    for (const line of text.split('\n').filter((l) => /npm create exponentialcms@latest .*\s--[a-z]/.test(l))) {
      assert.match(line, /npm create exponentialcms@latest -- /, `${file}: ${line}`);
    }
    for (const line of text.split('\n').filter((l) => /^(EXPONENTIAL_API_KEY=\S+ )?npm create exponentialcms@latest -- (?!server)/.test(l))) {
      assert.doesNotMatch(line, /--sdk-source github/, `${file}: ${line}`);
    }
    for (const line of text.split('\n').filter((l) => l.includes('exp:graphql:enable'))) {
      assert.match(line, /--siteaccess=/, `${file}: ${line}`);
    }
    assert.doesNotMatch(text, /Anonymous Users|frontend-reader|#v1\.0\.0/, file);
  }
  for (const file of ['docs/getting-started.md', 'docs/hello-world-snippet.md', 'docs/options/server.md', 'README.md']) {
    const text = (await docs()).find(([f]) => f === file)?.[1] ?? '';
    assert.match(text, /npm create exponentialcms@latest -- server/, file);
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
