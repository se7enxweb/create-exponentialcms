// The environment variables of this app (see .env.example). None is public: they are read on the server from
// $app/env/private, which code that runs in the browser cannot import (SvelteKit refuses the build).
import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (value: string | undefined): string => value ?? '';

export const variables = defineEnvVars({
  EXPONENTIAL_URL: {
    description: 'The Exponential site, https://www.example.com',
    schema: (value) => {
      if (value && !/^https?:\/\/[^\s]+$/.test(value)) throw new Error('EXPONENTIAL_URL must be an http or https address');
      return optional(value);
    },
  },
  EXPONENTIAL_SITEACCESS: { description: 'The siteaccess to answer in; empty: the host\'s own', schema: optional },
  EXPONENTIAL_READ_KEY: { description: 'A read key of a user who may only read; empty: anonymous reads', schema: optional },
  EXPONENTIAL_WEBHOOK_SECRET: { description: 'The signing secret of the webhook end point', schema: optional },
  // the sign-in (all four, or /auth/* answers 503)
  APP_URL: { description: 'The address of this app as the browser sees it; the site redirects to APP_URL/auth/callback', schema: optional },
  EXPONENTIAL_OAUTH_CLIENT_ID: { description: 'The application registered in Exponential (Setup, oAuth admin)', schema: optional },
  EXPONENTIAL_OAUTH_CLIENT_SECRET: { description: 'Its secret (a confidential client: it stays on this server)', schema: optional },
  AUTH_SECRET: { description: 'The key of the session cookie: at least 32 random characters', schema: optional },
  // @exp-if auth
  EXPONENTIAL_SOCIAL_PROVIDERS: { description: 'The social providers the site has switched on, comma-separated: google,github', schema: optional },
  EXPONENTIAL_OIDC_ISSUER: { description: 'Optional: an external OpenID Connect provider (its https issuer)', schema: optional },
  EXPONENTIAL_OIDC_CLIENT_ID: { description: 'The client id registered at the external provider', schema: optional },
  EXPONENTIAL_OIDC_CLIENT_SECRET: { description: 'Its secret (stays on this server); empty for a public client', schema: optional },
  // @exp-endif
  // @exp-if forms
  // the forms (--forms)
  FORMS_SECRET: { description: 'The key of the form tokens: at least 32 random characters; empty: AUTH_SECRET', schema: optional },
  EXPONENTIAL_FORM_CLASSES: { description: 'The classes whose pages show a form, comma-separated (default feedback_form)', schema: optional },
  EXPONENTIAL_HIDDEN_FIELDS: { description: 'Fields never shown besides the site\'s own list: <class>/<attribute> or */<attribute>', schema: optional },
  FORMS_RATE_LIMIT: { description: 'Forms one visitor may send to one form per window (default 5)', schema: optional },
  FORMS_RATE_WINDOW: { description: 'The window of FORMS_RATE_LIMIT in seconds (default 600)', schema: optional },
  // @exp-endif
  // @exp-if commerce
  // the shop (--commerce)
  COMMERCE_SECRET: { description: 'The key of the basket forms\' CSRF tokens: at least 32 random characters; empty: AUTH_SECRET', schema: optional },
  EXPONENTIAL_PRODUCT_CLASSES: { description: 'The classes whose pages show a price and an add-to-basket form, comma-separated (default product)', schema: optional },
  EXPONENTIAL_PAYMENT_HOSTS: { description: 'The hosts of the payment provider\'s hosted pages, comma-separated: checkout redirects nowhere else', schema: optional },
  COMMERCE_LOCALE: { description: 'The locale prices are written in (default en-GB)', schema: optional },
  // @exp-endif
  // @exp-if realtime
  EXPONENTIAL_LIVE_NOTIFICATIONS: { description: 'true: /live also shows the user\'s notifications (the site needs the kind notification.created)', schema: optional },
  // @exp-endif
});
