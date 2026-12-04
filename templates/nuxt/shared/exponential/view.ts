// What /api/page sends to the pages: the content prepared on the server (rich text already rendered to safe HTML,
// image attributes checked), so the browser needs neither the client nor a key. Built from the generated types.
import type { AnyContent } from './types';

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
  /** The purge tags of the answer (empty for a preview). */
  tags: string[];
}
