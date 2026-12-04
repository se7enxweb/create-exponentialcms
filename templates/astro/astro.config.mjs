// @ts-check
import { defineConfig, envField } from 'astro/config';
import node from '@astrojs/node';

// Pages render on demand (output: 'server') with the Node adapter: `npm run build`, then `npm start` (PORT, HOST).
// The variables are secrets of the server (astro:env/server): never in the JavaScript a browser downloads.
export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  env: {
    schema: {
      EXPONENTIAL_URL: envField.string({ context: 'server', access: 'secret', optional: true, url: true }),
      EXPONENTIAL_SITEACCESS: envField.string({ context: 'server', access: 'secret', optional: true }),
      EXPONENTIAL_READ_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      EXPONENTIAL_WEBHOOK_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      EXPONENTIAL_SECTION_ID: envField.number({ context: 'server', access: 'secret', optional: true, int: true }),
    },
  },
});
