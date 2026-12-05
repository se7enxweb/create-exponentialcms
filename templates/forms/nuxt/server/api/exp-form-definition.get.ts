// GET /api/exp-form-definition?class=<class identifier>&path=/<url alias> (--forms): the form of a page as
// ExpForm.vue renders it, or null. Only pages of EXPONENTIAL_FORM_CLASSES ask the site; only the fields its definition
// lists, and only when it says apiSubmittable. The answer holds the CSRF token of the form and no other secret.
import { formsEnv } from '../exponential/forms-env';
import { formForPage } from '../exponential/forms';
import type { RenderedForm } from '../../shared/exponential/form-view';

export default defineEventHandler(async (event): Promise<RenderedForm | null> => {
  const query = getQuery(event);
  const classIdentifier = typeof query['class'] === 'string' ? query['class'] : '';
  const path = typeof query['path'] === 'string' ? query['path'] : '';
  if (!classIdentifier || !path.startsWith('/')) return null;
  return formForPage(formsEnv(), classIdentifier, path);
});
