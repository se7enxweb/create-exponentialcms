// The write proxy of the live edit page: the editor's token is added here, on the server, and never sent to the
// browser. Only this app's own pages may call it (Origin, X-Exp-Edit); the site checks the editor's rights.
import { notConfigured } from '../../../lib/server/editor-auth';
import { forwardEdit } from '../../../lib/server/editor';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
  try {
    return await forwardEdit(request);
  } catch (error) {
    return notConfigured(error);
  }
};
