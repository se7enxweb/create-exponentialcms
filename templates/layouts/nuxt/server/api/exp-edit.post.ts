// The write proxy of the live edit page: the editor's token is added here, on the server, and never sent to the
// browser. Only this app's own pages may call it (Origin, X-Exp-Edit); the site checks the editor's rights.
import { notConfigured } from '../exponential/editor-auth';
import { forwardEdit } from '../exponential/editor';

export default defineEventHandler(async (event) => {
  try {
    return await forwardEdit(toWebRequest(event));
  } catch (error) {
    return notConfigured(error);
  }
});
