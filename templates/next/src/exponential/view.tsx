// The content of a page: name, image, rich text and the list of children. A server component: no JavaScript of it
// reaches the browser.
import Link from 'next/link';
import { pageImage, pathOf, richTextHtml, type Page } from './content';

export function ContentView({ page, draft, path }: { page: Page; draft: boolean; path: string }) {
  const image = pageImage(page);
  const intro = richTextHtml(page.intro);
  const body = richTextHtml(page.body ?? page.description);
  return (
    <main>
      {draft && (
        <p className="preview">
          A preview of a draft. <a href={`/api/preview/exit?to=${encodeURIComponent(path)}`}>Leave the preview</a>
        </p>
      )}
      <h1>{page.title || page.name}</h1>
      {image && (
        <img src={image.src} alt={image.alt} width={image.width} height={image.height} srcSet={image.srcset} sizes={image.sizes} />
      )}
      {/* richTextHtml escapes every text and attribute and keeps only safe links: safe to insert */}
      {intro && <div className="intro" dangerouslySetInnerHTML={{ __html: intro }} />}
      {body && <div className="body" dangerouslySetInnerHTML={{ __html: body }} />}
      {page.children.nodes.length > 0 && (
        <ul>
          {page.children.nodes.map((child) => {
            const href = pathOf(child);
            return <li key={child.id}>{href ? <Link href={href}>{child.name}</Link> : child.name}</li>;
          })}
        </ul>
      )}
    </main>
  );
}
