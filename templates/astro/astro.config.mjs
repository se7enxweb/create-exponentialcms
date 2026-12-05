// @ts-check
import { defineConfig, envField } from 'astro/config';
import node from '@astrojs/node';
// @exp-if forms
import { loadEnv } from 'vite';
import { appSecurity } from '@exponentialcms/astro';

// --forms: APP_URL is read when the config loads (npm run build: .env, .env.local, .env.production and the shell):
// Astro trusts the Host of exactly that address (security.allowedDomains). Without it every request URL would be
// http://localhost:<port>, and Astro's origin check would refuse a same-origin form post that sends only an Origin.
const { APP_URL } = { ...loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), ''), ...process.env };
// @exp-endif

// Pages render on demand (output: 'server') with the Node adapter: `npm run build`, then `npm start` (PORT, HOST).
// The variables are secrets of the server (astro:env/server): never in the JavaScript a browser downloads.
export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  // @exp-if forms
  security: appSecurity(APP_URL),
  // @exp-endif
  env: {
    schema: {
      EXPONENTIAL_URL: envField.string({ context: 'server', access: 'secret', optional: true, url: true }),
      EXPONENTIAL_SITEACCESS: envField.string({ context: 'server', access: 'secret', optional: true }),
      EXPONENTIAL_READ_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      EXPONENTIAL_WEBHOOK_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      EXPONENTIAL_SECTION_ID: envField.number({ context: 'server', access: 'secret', optional: true, int: true }),
      // @exp-if forms
      // the forms (--forms): APP_URL is the only Origin a form post is taken from; FORMS_SECRET signs the form tokens
      APP_URL: envField.string({ context: 'server', access: 'secret', optional: true, url: true }),
      FORMS_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      EXPONENTIAL_FORM_CLASSES: envField.string({ context: 'server', access: 'secret', optional: true }),
      EXPONENTIAL_HIDDEN_FIELDS: envField.string({ context: 'server', access: 'secret', optional: true }),
      FORMS_RATE_LIMIT: envField.string({ context: 'server', access: 'secret', optional: true }),
      FORMS_RATE_WINDOW: envField.string({ context: 'server', access: 'secret', optional: true }),
      // @exp-endif
    },
  },
});
