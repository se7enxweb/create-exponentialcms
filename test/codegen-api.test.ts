import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { renderProject, type TemplateOptions } from '../src/templates.js';
import { apiClientFile, CODEGEN_API_SCRIPT, CODEGEN_API_SCRIPT_FILE } from '../src/codegen-api.js';
import { STARTERS } from '../src/starters.js';
import { FRAMEWORKS, isFullStack } from '../src/options.js';
import { tempDir } from './helpers.js';

const base: TemplateOptions = {
  name: 'my-site', framework: 'react', url: 'http://localhost:8080', siteaccess: 'site',
  codegen: true, webhooks: false, aiTools: false, packageManager: 'npm', sdkSource: 'github',
};

type Pkg = { scripts: Record<string, string>; devDependencies: Record<string, string> };
const pkgOf = (files: { path: string; content: string }[]): Pkg => JSON.parse(files.find((f) => f.path === 'package.json')?.content ?? '') as Pkg;

test('codegen:api: the single-page apps with --codegen get the script, @exponentialcms/api and the README section', () => {
  for (const framework of ['react', 'vue'] as const) {
    const files = renderProject({ ...base, framework });
    const pkg = pkgOf(files);
    assert.equal(pkg.scripts['codegen:api'], CODEGEN_API_SCRIPT);
    assert.match(pkg.devDependencies['@exponentialcms/api'] ?? '', /^github:se7enxweb\/exponentialcms-api#[0-9a-f]{40}$/);
    const script = files.find((f) => f.path === CODEGEN_API_SCRIPT_FILE)?.content ?? '';
    assert.match(script, /^const OUT = "src\/exponential-api\.ts";$/m);
    assert.match(script, /^const SITE = process\.env\['EXPONENTIAL_URL'\] \|\| "http:\/\/localhost:8080";$/m);
    const readme = files.find((f) => f.path === 'README.md')?.content ?? '';
    assert.match(readme, /## The typed API client \(codegen:api\)/);
    assert.match(readme, /when the site serves it \(the contract pull requests of Exponential, not yet on main\)/);
    assert.match(readme, /otherwise: the default for now/);
    assert.match(readme, /give it no key, or a public read key only/);
  }
  const plain = renderProject({ ...base, codegen: false });
  assert.equal(pkgOf(plain).scripts['codegen:api'], undefined);
  assert.equal(plain.some((f) => f.path === CODEGEN_API_SCRIPT_FILE), false);
});

test('codegen:api: every full-stack starter writes the client next to its page query, on the server', () => {
  for (const framework of FRAMEWORKS.filter(isFullStack)) {
    const files = renderProject({ ...base, framework, webhooks: true, codegen: false });
    assert.equal(pkgOf(files).scripts['codegen:api'], CODEGEN_API_SCRIPT, framework);
    const out = apiClientFile(STARTERS[framework].contentDir);
    assert.match(files.find((f) => f.path === CODEGEN_API_SCRIPT_FILE)?.content ?? '', new RegExp(`^const OUT = "${out.replace(/[/.]/g, '\\$&')}";$`, 'm'));
    assert.match(files.find((f) => f.path === 'README.md')?.content ?? '', new RegExp(`\`${out.replace(/[/.]/g, '\\$&')}\``));
  }
});

/** Runs the project's scripts/codegen-api.mjs with a stand-in codegen that records its arguments. */
async function runScript(site: string): Promise<{ code: number | null; args: string[]; stdout: string }> {
  const dir = await tempDir();
  const files = renderProject({ ...base, url: site });
  await mkdir(join(dir, 'scripts'), { recursive: true });
  await writeFile(join(dir, CODEGEN_API_SCRIPT_FILE), files.find((f) => f.path === CODEGEN_API_SCRIPT_FILE)?.content ?? '');
  const api = join(dir, 'node_modules', '@exponentialcms', 'api');
  await mkdir(join(api, 'reference'), { recursive: true });
  await writeFile(join(api, 'package.json'), JSON.stringify({ name: '@exponentialcms/api', exports: { './reference.openapi.json': './reference/exponential-operations.openapi.json' } }));
  await writeFile(join(api, 'reference', 'exponential-operations.openapi.json'), '{"openapi":"3.1.0"}');
  const codegen = join(dir, 'node_modules', '@exponentialcms', 'codegen');
  await mkdir(join(codegen, 'dist', 'esm'), { recursive: true });
  await writeFile(join(codegen, 'package.json'), JSON.stringify({ name: '@exponentialcms/codegen', exports: { './package.json': './package.json' } }));
  await writeFile(join(codegen, 'dist', 'esm', 'cli.js'), `import { writeFileSync } from 'node:fs';\nwriteFileSync(${JSON.stringify(join(dir, 'args.json'))}, JSON.stringify(process.argv.slice(2)));\n`);
  const child = spawn(process.execPath, [CODEGEN_API_SCRIPT_FILE, '--check', '--other'], { cwd: dir, env: { ...process.env, EXPONENTIAL_URL: '' } });
  let stdout = '';
  child.stdout.on('data', (chunk: Buffer) => { stdout += chunk.toString(); });
  const code = await new Promise<number | null>((done) => child.on('close', done));
  const args = JSON.parse(await readFile(join(dir, 'args.json'), 'utf8')) as string[];
  return { code, args, stdout };
}

test('codegen:api: the reference document of @exponentialcms/api when the site serves no OpenAPI document', async () => {
  const server = createServer((_req, res) => { res.writeHead(404); res.end(); });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  try {
    const { port } = server.address() as AddressInfo;
    const { code, args, stdout } = await runScript(`http://127.0.0.1:${port}`);
    assert.equal(code, 0);
    assert.match(args[1] ?? '', /node_modules[\\/]@exponentialcms[\\/]api[\\/]reference[\\/]exponential-operations\.openapi\.json$/);
    assert.deepEqual([args[0], ...args.slice(2)], ['--openapi', '--out', 'src/exponential-api.ts', '--check']);
    assert.match(stdout, /the reference document of @exponentialcms\/api/);
  } finally {
    server.close();
  }
});

test('codegen:api: the site\'s own /api/openapi.json when it serves one', async () => {
  const server = createServer((req, res) => {
    if (req.url === '/api/openapi.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"openapi":"3.1.0","info":{"title":"t","version":"1"},"paths":{}}');
    } else {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  try {
    const { port } = server.address() as AddressInfo;
    const { code, args } = await runScript(`http://127.0.0.1:${port}`);
    assert.equal(code, 0);
    assert.equal(args[1], `http://127.0.0.1:${port}/api/openapi.json`);
  } finally {
    server.close();
  }
});
