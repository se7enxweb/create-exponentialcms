// --layouts: the layout of the page (Exponential Layouts) is read with it; its tags (exp-layout-<id>) join the
// content's in the tag index.
// The data of a page by its URL alias (?alias=news/hello-world), for the pages of app/pages. A published page is kept
// in Nitro's cache storage and noted in the tag index under the purge tags of Exponential's answer, until
// /api/revalidate drops those tags. Only a preview cookie this server signed gets the draft, never cached; any other
// cookie gets the cached page. When the site cannot be read the answer is 502 (never a 404 for an existing page).
import { PREVIEW_COOKIE } from '@exponentialcms/client';
import { keyHash } from '@exponentialcms/nuxt';
import { exponential, pageCache, tagIndex } from '../exponential/client';
import { aliasOf, loadPage, type LoadedPage } from '../exponential/content';
import { loadLayout, type LoadedLayout } from '../exponential/layout';
import { PREVIEW_SIGNATURE_COOKIE, verifiedPreviewToken } from '../exponential/preview';
import { toView } from '../exponential/to-view';
import type { PageResponse } from '../../shared/exponential/view';

async function load(alias: string, token?: string): Promise<LoadedPage & { layout: LoadedLayout }> {
  try {
    const [page, layout] = await Promise.all([loadPage(exponential(), alias, token), loadLayout(exponential(), alias)]);
    return { ...page, layout };
  } catch (error) {
    console.error(error);
    throw createError({ statusCode: 502, statusMessage: 'The site could not be read' });
  }
}

export default defineEventHandler(async (event): Promise<PageResponse> => {
  const raw = getQuery(event)['alias'];
  const alias = aliasOf(typeof raw === 'string' ? raw : '');
  if (alias === null) return { page: null, draft: false, tags: [], layout: null };
  const token = verifiedPreviewToken(getCookie(event, PREVIEW_COOKIE), getCookie(event, PREVIEW_SIGNATURE_COOKIE));
  if (token) {
    setResponseHeader(event, 'Cache-Control', 'private, no-store');
    const loaded = await load(alias, token);
    return { page: toView(loaded.page), draft: loaded.draft, tags: [], layout: loaded.layout.layout };
  }
  const key = `exp-page:${keyHash(alias)}`;
  const cached = await pageCache().getItem<PageResponse>(key);
  if (cached) return cached;
  const loaded = await load(alias);
  const tags = [...new Set([...loaded.cacheTags, ...loaded.layout.cacheTags])];
  const response: PageResponse = { page: toView(loaded.page), draft: false, tags, layout: loaded.layout.layout };
  if (loaded.page) {
    // the index first: a webhook that arrives in between finds the key and drops it
    await tagIndex().remember(key, tags);
    await pageCache().setItem(key, response);
  }
  return response;
});
