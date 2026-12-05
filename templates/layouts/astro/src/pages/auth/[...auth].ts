// The editor sign-in: /auth/login?returnTo=/exp-edit/..., /auth/callback (the site redirects here after its web
// form), POST /auth/logout, /auth/refresh, /auth/session. 503 until the variables of the sign-in are set.
import type { APIRoute } from 'astro';
import { notConfigured } from '../../exponential/editor-auth';
import { auth } from '../../exponential/editor';

export const prerender = false;

export const ALL: APIRoute = async ({ request }) => {
  try {
    return (await auth().handle(request)) ?? new Response('Not found\n', { status: 404 });
  } catch (error) {
    return notConfigured(error);
  }
};
