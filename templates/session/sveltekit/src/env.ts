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
});
