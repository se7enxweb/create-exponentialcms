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
});
