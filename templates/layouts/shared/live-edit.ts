// The live edit of a layout, in the browser (the edit page only): the <exp-live-edit> overlay of
// @exponentialcms/layouts makes the text fields of the blocks' items editable in place. An edit is saved as a DRAFT a
// moment after the last keystroke, the page updates without a reload, and only the overlay's Publish button publishes.
//
// The GraphQL requests go to this app's own /api/exp-edit, never to the site: the editor's token stays in the
// server's session cookie, and this file holds no key. The site checks the editor's rights for every write.
import { createClient } from '@exponentialcms/client';
import { createLiveLayout, type Layout, type LiveLayout } from '@exponentialcms/layouts';
import { createEditSession, createLocalChannel, defineLiveEditElement, type LiveEditElement } from '@exponentialcms/layouts/edit';
import { createWriter } from '@exponentialcms/write';
import type { LayoutEntry } from './layout';

/** The running live edit: the store the page renders from, and stop(). */
export interface LiveEdit {
  live: LiveLayout<LayoutEntry>;
  stop(): void;
}

/** Starts the live edit of a layout in this window: the overlay, the draft session, the store. */
export function startLiveEdit(layout: Layout<LayoutEntry>, win: Window & typeof globalThis = window): LiveEdit {
  const client = createClient({
    url: win.location.origin,
    headers: { 'X-Exp-Edit': '1' },
    // every request of the session goes to the same-origin proxy, with the session cookie
    fetch: (_input, init) => win.fetch('/api/exp-edit', { ...init, credentials: 'same-origin' }),
  });
  const live = createLiveLayout(layout);
  const session = createEditSession({ writer: createWriter(client), reader: client });
  defineLiveEditElement(win);
  const overlay = win.document.createElement('exp-live-edit') as LiveEditElement;
  overlay.channel = createLocalChannel({ session, live });
  win.document.body.append(overlay);
  return {
    live,
    stop() {
      overlay.channel = null;
      overlay.remove();
    },
  };
}
