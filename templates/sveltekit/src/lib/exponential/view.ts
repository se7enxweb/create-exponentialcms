// A page of the query as the view the page component renders: rich text rendered to safe HTML and image attributes
// checked on the server, so the browser needs neither the client nor a key. Built from the generated types.
import { pageImage, pathOf, richTextHtml, type Page } from './content';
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

export function toView(page: Page): PageView {
  const image = pageImage(page);
  return {
    id: page.id,
    name: page.name,
    classIdentifier: page.classIdentifier,
    title: page.title || page.name,
    introHtml: richTextHtml(page.intro),
    bodyHtml: richTextHtml(page.body ?? page.description),
    image: image ? { ...image } : null,
    children: page.children.nodes.map((child) => ({ id: child.id, name: child.name, href: pathOf(child) })),
  };
}
