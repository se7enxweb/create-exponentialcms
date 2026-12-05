// @ts-check
import { defineConfig, envField } from 'astro/config';
import node from '@astrojs/node';
import { loadEnv } from 'vite';
import { appSecurity } from '@exponentialcms/astro';

// APP_URL is read when the config loads (npm run build: .env, .env.local, .env.production and the shell): Astro trusts
// the Host of exactly that address (security.allowedDomains). Without it every request URL would be
// http://localhost:<port>, and Astro's origin check would refuse a same-origin POST that sends only an Origin header.
const { APP_URL } = { ...loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), ''), ...process.env };

// Pages render on demand (output: 'server') with the Node adapter: `npm run build`, then `npm start` (PORT, HOST).
// The variables are secrets of the server (astro:env/server): never in the JavaScript a browser downloads.
export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  security: appSecurity(APP_URL),
  env: {
    schema: {
      EXPONENTIAL_URL: envField.string({ context: 'server', access: 'secret', optional: true, url: true }),
      EXPONENTIAL_SITEACCESS: envField.string({ context: 'server', access: 'secret', optional: true }),
      EXPONENTIAL_READ_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      EXPONENTIAL_WEBHOOK_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      EXPONENTIAL_SECTION_ID: envField.number({ context: 'server', access: 'secret', optional: true, int: true }),
      // the sign-in (all four, or /auth/* answers 503)
      APP_URL: envField.string({ context: 'server', access: 'secret', optional: true, url: true }),
      EXPONENTIAL_OAUTH_CLIENT_ID: envField.string({ context: 'server', access: 'secret', optional: true }),
      EXPONENTIAL_OAUTH_CLIENT_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      AUTH_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      // @exp-if auth
      // the social providers the site has switched on (google,github) and an optional external OpenID Connect provider
      EXPONENTIAL_SOCIAL_PROVIDERS: envField.string({ context: 'server', access: 'secret', optional: true }),
      EXPONENTIAL_OIDC_ISSUER: envField.string({ context: 'server', access: 'secret', optional: true, url: true }),
      EXPONENTIAL_OIDC_CLIENT_ID: envField.string({ context: 'server', access: 'secret', optional: true }),
      EXPONENTIAL_OIDC_CLIENT_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      // @exp-endif
      // @exp-if forms
      // the forms (--forms): FORMS_SECRET signs the form tokens (empty: AUTH_SECRET)
      FORMS_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      EXPONENTIAL_FORM_CLASSES: envField.string({ context: 'server', access: 'secret', optional: true }),
      EXPONENTIAL_HIDDEN_FIELDS: envField.string({ context: 'server', access: 'secret', optional: true }),
      FORMS_RATE_LIMIT: envField.string({ context: 'server', access: 'secret', optional: true }),
      FORMS_RATE_WINDOW: envField.string({ context: 'server', access: 'secret', optional: true }),
      // @exp-endif
      // @exp-if commerce
      // the shop (--commerce): COMMERCE_SECRET signs the basket forms (empty: AUTH_SECRET)
      COMMERCE_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      EXPONENTIAL_PRODUCT_CLASSES: envField.string({ context: 'server', access: 'secret', optional: true }),
      EXPONENTIAL_PAYMENT_HOSTS: envField.string({ context: 'server', access: 'secret', optional: true }),
      COMMERCE_LOCALE: envField.string({ context: 'server', access: 'secret', optional: true }),
      // @exp-endif
      // @exp-if realtime
      // true: /live also shows the user's notifications (the site needs the kind notification.created)
      EXPONENTIAL_LIVE_NOTIFICATIONS: envField.string({ context: 'server', access: 'secret', optional: true }),
      // @exp-endif
    },
  },
});
