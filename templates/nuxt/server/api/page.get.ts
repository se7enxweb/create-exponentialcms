// The data of a page by its URL alias (?alias=news/hello-world), for the pages of app/pages. A published page is kept
// in Nitro's cache storage and noted in the tag index under the purge tags of Exponential's answer, until
// /api/revalidate drops those tags. A request with the preview cookie gets the draft, never cached.
import { PREVIEW_COOKIE } from '@exponentialcms/client';
import { keyHash } from '@exponentialcms/nuxt';
import { exponential, pageCache, tagIndex } from '../exponential/client';
import { aliasOf, loadPage } from '../exponential/content';
import { toView } from '../exponential/to-view';
import type { PageResponse } from '../../shared/exponential/view';

const TOKEN = /^[\w.-]{1,4096}$/;

export default defineEventHandler(async (event): Promise<PageResponse> => {
  const raw = getQuery(event)['alias'];
  const alias = aliasOf(typeof raw === 'string' ? raw : '');
  if (alias === null) return { page: null, draft: false, tags: [] };
  const token = getCookie(event, PREVIEW_COOKIE);
  if (token !== undefined) {
    setResponseHeader(event, 'Cache-Control', 'private, no-store');
    const loaded = await loadPage(exponential(), alias, TOKEN.test(token) ? token : undefined);
    return { page: toView(loaded.page), draft: loaded.draft, tags: [] };
  }
  const key = `exp-page:${keyHash(alias)}`;
  const cached = await pageCache().getItem<PageResponse>(key);
  if (cached) return cached;
  const loaded = await loadPage(exponential(), alias);
  const response: PageResponse = { page: toView(loaded.page), draft: false, tags: loaded.cacheTags };
  if (loaded.page) {
    // the index first: a webhook that arrives in between finds the key and drops it
    await tagIndex().remember(key, loaded.cacheTags);
    await pageCache().setItem(key, response);
  }
  return response;
});
