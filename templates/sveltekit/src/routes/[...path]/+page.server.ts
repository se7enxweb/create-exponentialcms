// Every page of the site: the front page (/) and each content by its URL alias (/news/hello-world), loaded on the
// server. A published page names the purge tags of the answer (Cache-Tag, written by the handle hook) and may be kept
// by a CDN until a webhook purges them; with the preview cookie the draft is shown, private and never cached.
import { error } from '@sveltejs/kit';
import { exponentialQuery, previewTokenOf } from '@exponentialcms/sveltekit';
import { exponential } from '../../lib/exponential/client';
import { aliasOf, loadPage, PAGE_QUERY } from '../../lib/exponential/content';
import { toView } from '../../lib/exponential/view';
// @exp-if commerce
import { commerceEnv } from '../../lib/server/commerce-env';
import { priceForPage } from '../../lib/server/commerce';
// @exp-endif
// @exp-if forms
import { formsEnv } from '../../lib/server/forms-env';
import { formForPage } from '../../lib/server/forms';
// @exp-endif
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const alias = aliasOf(event.params.path);
  if (alias === null) error(404, 'Not found');
  const path = `/${alias.split('/').filter(Boolean).map(encodeURIComponent).join('/')}`;
  const token = previewTokenOf(event);
  if (token) {
    const loaded = await loadPage(exponential(), alias, token);
    if (!loaded.page) error(404, 'Not found');
    return {
      page: toView(loaded.page),
      draft: loaded.draft,
      path,
      // @exp-if commerce
      product: await priceForPage(commerceEnv(), loaded.page.classIdentifier, loaded.page.id),
      // @exp-endif
      // @exp-if forms
      form: await formForPage(formsEnv(), loaded.page.classIdentifier, path),
      // @exp-endif
    };
  }
  const data = await exponentialQuery(event, exponential(), PAGE_QUERY, { alias, token: '', preview: false });
  if (!data.node) error(404, 'Not found');
  event.setHeaders({ 'Cache-Control': 'public, max-age=0, s-maxage=3600' });
  return {
    page: toView(data.node),
    draft: false,
    path,
    // @exp-if commerce
    product: await priceForPage(commerceEnv(), data.node.classIdentifier, data.node.id),
    // @exp-endif
    // @exp-if forms
    form: await formForPage(formsEnv(), data.node.classIdentifier, path),
    // @exp-endif
  };
};
