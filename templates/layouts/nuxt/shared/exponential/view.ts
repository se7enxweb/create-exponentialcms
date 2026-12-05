// What /api/page sends to the pages: the content prepared on the server (rich text already rendered to safe HTML,
// image attributes checked), so the browser needs neither the client nor a key. Built from the generated types.
import type { Layout } from '@exponentialcms/layouts';
import type { AnyContent } from './types';

/** An item of a block's collection, as LAYOUT_ITEMS of server/exponential/layout.ts reads it. */
export interface LayoutEntryView {
  id: number;
  name?: string | null;
  urlAlias?: string | null;
  title?: string | null;
  [field: string]: unknown;
}

/** The layout of a page (Exponential Layouts), or null when no layout rule gives the page one. */
export type LayoutView = Layout<LayoutEntryView> | null;

export interface PageView {
  id: AnyContent['id'];
  name: AnyContent['name'];
  classIdentifier: AnyContent['classIdentifier'];
  /** The title of an article, else the name. */
  title: string;
  introHtml: string;
  bodyHtml: string;
  image: { src: string; alt: string; width?: number; height?: number; srcset?: string; sizes?: string } | null;
  children: { id: AnyContent['id']; name: AnyContent['name']; href: string | null }[];
}

export interface PageResponse {
  /** null: no content at this URL alias. */
  page: PageView | null;
  /** The draft of a preview token is shown (never cached). */
  draft: boolean;
  /** The purge tags of the answer (empty for a preview): the content's and exp-layout-<id> of the layout. */
  tags: string[];
  /** The page's layout (--layouts). */
  layout: LayoutView;
}
