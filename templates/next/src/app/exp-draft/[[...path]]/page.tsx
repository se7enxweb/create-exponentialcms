// The draft of a page, for an editor in a preview: src/proxy.ts rewrites their requests here, so the address in the
// browser stays /news/hello-world. Only Next.js draft mode opens it: /api/preview switches draft mode on after the
// site accepted the token, and Next.js signs its cookie, so an exp_preview cookie alone (or a request straight to
// /exp-draft) answers 404 and costs nothing. A draft is rendered for every request and never cached: Next.js sends
// Cache-Control: private, no-store for it.
import { Suspense } from 'react';
import { cookies, draftMode } from 'next/headers';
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

export default async function DraftPage({ params }: { params: Promise<{ path?: string[] }> }) {
  // outside the Suspense boundary: without draft mode the answer is a 404 before anything streams
  if (!(await draftMode()).isEnabled) notFound();
  return (
    <Suspense fallback={<p>Loading the preview</p>}>
      <Draft params={params} />
    </Suspense>
  );
}
