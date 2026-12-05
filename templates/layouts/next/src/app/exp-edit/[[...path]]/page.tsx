// The live edit of a page's layout, for a signed-in editor: /exp-edit/news shows the layout of /news with the
// <exp-live-edit> overlay. src/proxy.ts sends a visitor who is not signed in to /auth/login first, so this page is
// rendered for editors only, for every request, and never cached (Cache-Control: private, no-store).
//
// It shows the PUBLISHED layout and writes the edits of its items' text fields as drafts of those contents; Publish
// publishes them. Drafts of the layout itself (block parameters, a layout draft) wait for the kernel's layout
// editing API.
import { Suspense } from 'react';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { exponential } from '../../../exponential/client';
import { aliasOf } from '../../../exponential/content';
import { loadLayout } from '../../../exponential/layout';
import { LiveEditView } from '../../../exponential/live-edit-view';

async function Editor({ params }: { params: Promise<{ path?: string[] }> }) {
  await connection();
  const segments = (await params).path ?? [];
  const alias = aliasOf(segments);
  if (alias === null) notFound();
  const { layout } = await loadLayout(exponential(), alias);
  if (!layout) {
    return (
      <main>
        <p>This page has no layout to edit.</p>
      </main>
    );
  }
  const path = `/${segments.map(encodeURIComponent).join('/')}`;
  return (
    <main>
      <p className="preview">
        Live edit of <a href={path}>{path}</a>: click a text to edit it. Edits are saved as drafts; Publish makes them public.
      </p>
      {/* a plain copy: the model's parameter maps have no prototype, which React cannot pass to a client component */}
      <LiveEditView layout={JSON.parse(JSON.stringify(layout)) as typeof layout} />
      <form method="post" action="/auth/logout">
        <button type="submit">Sign out</button>
      </form>
    </main>
  );
}

export default function EditPage({ params }: { params: Promise<{ path?: string[] }> }) {
  return (
    <Suspense fallback={<p>Loading the editor</p>}>
      <Editor params={params} />
    </Suspense>
  );
}
