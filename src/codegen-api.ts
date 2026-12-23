// The typed client of the Exponential API contract in a new project: `npm run codegen:api` runs
// scripts/codegen-api.mjs, which hands an OpenAPI document to @exponentialcms/codegen (--openapi). The document is the
// site's own /api/openapi.json when the site serves one (the contract pull requests, not yet in an Exponential
// release); otherwise, and that is the default for now, the reference document that @exponentialcms/api ships.
/** The script of package.json that writes the client. */
export const CODEGEN_API_SCRIPT = 'node scripts/codegen-api.mjs';

/** The file of the project that holds the script. */
export const CODEGEN_API_SCRIPT_FILE = 'scripts/codegen-api.mjs';

/**
 * Where `npm run codegen:api` writes the client: `src/exponential-api.ts` in react and vue (no content directory);
 * `api.ts` in the content directory of a full-stack starter (next to the page query, code that runs on the server).
 *
 * @example
 * ```ts
 * apiClientFile();                   // 'src/exponential-api.ts'
 * apiClientFile('server/exponential'); // 'server/exponential/api.ts'
 * ```
 */
export function apiClientFile(contentDir?: string): string {
  return contentDir ? `${contentDir}/api.ts` : 'src/exponential-api.ts';
}

/**
 * The text of scripts/codegen-api.mjs for a project: the site's address (the one the scaffolder was given; the
 * environment's EXPONENTIAL_URL wins) and where the client goes.
 *
 * @example
 * ```ts
 * const text = codegenApiScript('http://localhost:8080', 'src/exponential-api.ts');
 * ```
 */
export function codegenApiScript(url: string, out: string): string {
  return `// Writes ${out}: a typed client of the Exponential API contract (OpenAPI 3.1), made by @exponentialcms/codegen.
//
//   npm run codegen:api                  the site of EXPONENTIAL_URL, else ${url}
//   npm run codegen:api -- --check       exit 1 when ${out} is out of date (CI)
//
// The OpenAPI document: the site's own /api/openapi.json when the site serves it (the contract pull requests of
// Exponential, not yet in a release); otherwise the reference document of @exponentialcms/api, which describes every
// feature set. A site answers only the sets it switched on, so a call of another set answers 404 or 403.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const OUT = ${JSON.stringify(out)};
const SITE = process.env['EXPONENTIAL_URL'] || ${JSON.stringify(url)};
const require = createRequire(import.meta.url);

/** The address of the site's OpenAPI document, or null when the site serves none (or cannot be reached). */
async function siteDocument() {
  let url;
  try {
    url = new URL('/api/openapi.json', SITE).href;
  } catch {
    return null;
  }
  try {
    const response = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) return null;
    const document = await response.json();
    return typeof document?.openapi === 'string' && document.openapi.startsWith('3.') ? url : null;
  } catch {
    return null;
  }
}

const site = await siteDocument();
const source = site ?? require.resolve('@exponentialcms/api/reference.openapi.json');
console.log(site ? \`codegen:api: the OpenAPI document of \${site}\` : 'codegen:api: the reference document of @exponentialcms/api (the site serves no /api/openapi.json)');
const cli = join(dirname(require.resolve('@exponentialcms/codegen/package.json')), 'dist', 'esm', 'cli.js');
const args = [cli, '--openapi', source, '--out', OUT, ...process.argv.slice(2).filter((arg) => arg === '--check')];
const result = spawnSync(process.execPath, args, { stdio: 'inherit' });
process.exit(result.status ?? 1);
`;
}

/**
 * The README section about the client.
 *
 * @example
 * ```ts
 * const spa = codegenApiReadme('npm run codegen:api');                            // react, vue
 * const next = codegenApiReadme('npm run codegen:api', 'src/exponential');         // a full-stack starter
 * ```
 */
export function codegenApiReadme(command: string, contentDir?: string): string {
  const out = apiClientFile(contentDir);
  const browser = contentDir === undefined;
  return `## The typed API client (codegen:api)

\`${command}\` writes \`${out}\`: a typed client of every operation of the Exponential API contract (health,
search, media, taxonomy, SEO, the ezjscore server functions a site opts in to ...), made by \`@exponentialcms/codegen\`
from an OpenAPI document. It needs no key.

| The document | When |
|---|---|
| the site's own \`/api/openapi.json\` | when the site serves it (the contract pull requests of Exponential, not yet on main) |
| the reference document of \`@exponentialcms/api\` | otherwise: the default for now |

\`\`\`ts
import { createContentApi } from '${browser ? './exponential-api' : './api'}';

const api = createContentApi({ baseUrl: ${browser ? "import.meta.env['VITE_EXPONENTIAL_URL']" : "process.env['EXPONENTIAL_URL']"} });
const version = await api.getVersion(); // { api: 1, schemaHash: '...', ... }: every site has it
\`\`\`

A site answers only the feature sets it switched on (\`rest.ini [ApiOperationSettings] EnabledSetList[]\`) and only
the operations the caller may run; anything else answers 404 or 403 (\`ExponentialApiError\`). Run the command again
when the site's schema hash changes (\`SCHEMA_HASH\` in the file, the \`X-Exponential-Schema\` header of an answer);
\`${command} -- --check\` fails in CI when the file is out of date.${browser ? `

This client runs in the browser: give it no key, or a public read key only. Operations that write need a server.` : ''}
`;
}
