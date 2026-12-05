// The write proxy of the live edit page: the editor's token is added here, on the server, and never sent to the
// browser. Only this app's own pages may call it (Origin, X-Exp-Edit); the site checks the editor's rights.
import { notConfigured } from '../../../exponential/editor-auth';
import { forwardEdit } from '../../../exponential/editor';

export async function POST(request: Request): Promise<Response> {
  try {
    return await forwardEdit(request);
  } catch (error) {
    return notConfigured(error);
  }
}
