// The write proxy of the live edit page: the editor's token is added here, on the server, and never sent to the
// browser. Only this app's own pages may call it (Origin, X-Exp-Edit); the site checks the editor's rights.
import type { APIRoute } from 'astro';
import { notConfigured } from '../../exponential/editor-auth';
import { forwardEdit } from '../../exponential/editor';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  try {
    return await forwardEdit(request);
  } catch (error) {
    return notConfigured(error);
  }
};
