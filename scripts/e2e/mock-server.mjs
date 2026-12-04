// The mock site of the end-to-end test: @exponentialcms/mock's example site over HTTP on 127.0.0.1, with a read key
// for exponential-codegen and a public read key for the browser. Writes its address to the file given as the first
// argument and runs until it is stopped.
//
//   node mock-server.mjs <url-file>
import { writeFile } from 'node:fs/promises';
import { exampleSite, startMockServer } from '@exponentialcms/mock';

const file = process.argv[2];
if (!file) throw new Error('usage: node mock-server.mjs <url-file>');
const server = await startMockServer({
  port: 0,
  site: exampleSite(),
  keys: [
    { key: 'expk_e2e_codegen', scopes: ['graphql:read'] },
    { key: 'expk_e2e_public', scopes: ['graphql:read'], public: true, siteaccesses: ['site'] },
  ],
});
await writeFile(file, `${server.url}\n`);
console.log(`mock site on ${server.url}`);
const stop = () => void server.close().then(() => process.exit(0));
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
