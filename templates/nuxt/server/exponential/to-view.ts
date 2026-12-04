// A page of the query as the view the pages render: rich text rendered to safe HTML and image attributes checked
// here, on the server.
import { pageImage, pathOf, richTextHtml, type Page } from './content';
import type { PageView } from '../../shared/exponential/view';

export function toView(page: Page | null): PageView | null {
  if (!page) return null;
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
