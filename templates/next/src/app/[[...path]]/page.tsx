// Every published page of the site: the front page (/) and each content by its URL alias (/news/hello-world).
//
// The whole page is a cached function: 'use cache' keeps it, cacheTag() labels it with the purge tags Exponential
// sent with the answer (c51, l61 ...), and /api/revalidate drops those tags when the content changes. A request that
// carries the preview cookie never gets here: src/proxy.ts sends it to /exp-draft (the draft, never cached).
import { cacheLife, cacheTag } from 'next/cache';
import { notFound } from 'next/navigation';
import { tagsOf } from '@exponentialcms/next';
import { exponential } from '../../exponential/client';
import { aliasOf, loadPage } from '../../exponential/content';
import { ContentView } from '../../exponential/view';

// The whole page is static output: the first request for a page waits for it (so an unknown alias answers 404, not
// a streamed shell), later requests get it from the cache.
export const ensureStatic = 'navigation';

// The front page is rendered at build time; every other page on its first request, then served from the cache.
export function generateStaticParams(): { path: string[] }[] {
  return [{ path: [] }];
}

export default async function ContentPage({ params }: { params: Promise<{ path?: string[] }> }) {
  'use cache';
  const segments = (await params).path ?? [];
  const alias = aliasOf(segments);
  if (alias === null) notFound();
  const loaded = await loadPage(exponential(), alias);
  cacheTag(...tagsOf(loaded));
  // an unknown alias is not kept long: content published there later carries none of this answer's tags
  if (!loaded.page) {
    cacheLife('minutes');
    notFound();
  }
  cacheLife('max');
  return <ContentView page={loaded.page} draft={false} path={`/${segments.map(encodeURIComponent).join('/')}`} />;
}
