// The draft of a page, for an editor with the preview cookie: src/proxy.ts rewrites their requests here, so the
// address in the browser stays /news/hello-world. Rendered for every request and never cached: Next.js sends
// Cache-Control: private, no-store for it.
import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { previewToken } from '@exponentialcms/next';
import { exponential } from '../../../exponential/client';
import { aliasOf, loadPage } from '../../../exponential/content';
import { ContentView } from '../../../exponential/view';

async function Draft({ params }: { params: Promise<{ path?: string[] }> }) {
  const segments = (await params).path ?? [];
  const alias = aliasOf(segments);
  if (alias === null) notFound();
  const loaded = await loadPage(exponential(), alias, previewToken(await cookies()) ?? undefined);
  if (!loaded.page) notFound();
  return <ContentView page={loaded.page} draft={loaded.draft} path={`/${segments.map(encodeURIComponent).join('/')}`} />;
}

export default function DraftPage({ params }: { params: Promise<{ path?: string[] }> }) {
  return (
    <Suspense fallback={<p>Loading the preview</p>}>
      <Draft params={params} />
    </Suspense>
  );
}
