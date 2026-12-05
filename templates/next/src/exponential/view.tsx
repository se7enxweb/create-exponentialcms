// The content of a page: name, image, rich text and the list of children. A server component: RichText and ExpImage
// come from @exponentialcms/react/server, the entry that is safe in React Server Components (no context, no hooks),
// so no JavaScript of this view reaches the browser.
import Link from 'next/link';
import { ExpImage, RichText } from '@exponentialcms/react/server';
import { IMAGE_ALIAS, pathOf, SRCSET_ALIASES, type Page } from './content';

export function ContentView({ page, draft, path }: { page: Page; draft: boolean; path: string }) {
  const image = page.file ?? page.picture?.file ?? null;
  const body = page.body ?? page.description;
  return (
    <main>
      {draft && (
        <p className="preview">
          A preview of a draft. <a href={`/api/preview/exit?to=${encodeURIComponent(path)}`}>Leave the preview</a>
        </p>
      )}
      <h1>{page.title || page.name}</h1>
      {/* a safe src, width, height and a srcset of the aliases asked for; nothing for an unsafe address */}
      <ExpImage image={image} alias={IMAGE_ALIAS} srcSetAliases={SRCSET_ALIASES} sizes="(min-width: 800px) 800px, 100vw" alt={page.name} loading="eager" />
      {/* React elements from the parsed rich text: every text escaped, only safe link addresses */}
      {page.intro?.xml && (
        <div className="intro">
          <RichText xml={page.intro.xml} links={page.intro.links} headingOffset={1} />
        </div>
      )}
      {body?.xml && (
        <div className="body">
          <RichText xml={body.xml} links={body.links} headingOffset={1} />
        </div>
      )}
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
