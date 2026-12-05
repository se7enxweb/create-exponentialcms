// The page query of this app and its types, shared by the home page and the content pages. It runs on the server
// only, with the server's client (never in the browser).
//
// The fragments name the classes of a standard Exponential install: folder, article and image. A site with classes
// of its own: change the fragments below, run `npm run codegen`, and the types follow, because they are built from
// the generated module (types.ts) and not written by hand.
import { ExponentialGraphQLError, gql, imageAttributes, type ExponentialClient, type ImageAttributes } from '@exponentialcms/client';
import { parseRichText, toHtml, type RichTextLink } from '@exponentialcms/richtext';
import type { AnyContent, article, folder, image } from './types';

/** The image alias a page shows, and the aliases of its srcset (all of them are asked for in the query). */
export const IMAGE_ALIAS = 'medium';
export const SRCSET_ALIASES = ['medium', 'large'];

type ImageValue = NonNullable<image['image']>;
type Variation = ImageValue['variations'][number];
/** A rich text as the query reads it: its XML and its links with the address the server resolved (RichText.links). */
type Xml<T extends { xml: string | null } | null> = { xml: NonNullable<T>['xml']; links?: readonly RichTextLink[] | null } | null;

/** What the query asks of a rich text field: links into the site take the address the server resolved. */
const RICH_TEXT_FIELDS = 'xml links { urlId nodeId objectId nodeRemoteId objectRemoteId href anchor }';

/** An image as the query reads it: its alternative text and the variations asked for. */
export type PageImage = Pick<ImageValue, 'alt'> & { variations: Pick<Variation, 'alias' | 'url' | 'width' | 'height'>[] };

/** An item of the list of children. */
export type ChildItem = Pick<AnyContent, 'id' | 'name' | 'classIdentifier' | 'urlAlias'>;

/** A page: what every content has, and the fields of the classes the fragments name (absent for other classes). */
export type Page = Pick<AnyContent, 'id' | 'name' | 'classIdentifier' | 'urlAlias'> & {
  title?: article['title'];
  intro?: Xml<article['intro']>;
  body?: Xml<article['body']>;
  description?: Xml<folder['description']>;
  /** An article's image: the related image content. */
  picture?: { file?: PageImage | null } | null;
  /** An image's own file. */
  file?: PageImage | null;
  children: { nodes: ChildItem[] };
};

const IMAGE_FIELDS = 'alt variations(aliases: ["medium", "large"]) { alias url width height }';

/**
 * The page by its URL alias ('' is the front page) and, when a preview token is given, the draft that token names.
 * Every value travels as a variable, never pasted into the document.
 */
export const PAGE_QUERY = gql<{ node: Page | null; draft?: Page | null }, { alias: string; token: string; preview: boolean }>`
  query ExpPage($alias: String!, $token: String!, $preview: Boolean!) {
    node(urlAlias: $alias) { ...ExpPageFields }
    draft: preview(token: $token) @include(if: $preview) { ...ExpPageFields }
  }
  fragment ExpPageFields on Content {
    id name classIdentifier urlAlias
    ... on article { title intro { ${RICH_TEXT_FIELDS} } body { ${RICH_TEXT_FIELDS} } picture: image { ... on image { file: image { ${IMAGE_FIELDS} } } } }
    ... on folder { description { ${RICH_TEXT_FIELDS} } }
    ... on image { file: image { ${IMAGE_FIELDS} } }
    children(first: 50) { nodes { id name classIdentifier urlAlias } }
  }`;

/** A loaded page: null when the alias is unknown; draft when the preview token's draft is shown. */
export interface LoadedPage {
  page: Page | null;
  draft: boolean;
  /** The purge tags of the answer (empty for a preview: a preview is never cached). */
  cacheTags: string[];
}

/**
 * Loads the page of a URL alias. With a preview token, the draft it names is shown when it is the content at this
 * alias; an expired or unknown token shows the published page (the request is still never cached).
 */
export async function loadPage(client: Pick<ExponentialClient, 'execute'>, alias: string, previewToken?: string): Promise<LoadedPage> {
  if (previewToken) {
    try {
      const { data } = await client.execute(PAGE_QUERY, { alias, token: previewToken, preview: true });
      if (data.draft && data.node && data.draft.id === data.node.id) {
        return { page: data.draft, draft: true, cacheTags: [] };
      }
      return { page: data.node, draft: false, cacheTags: [] };
    } catch (error) {
      if (!(error instanceof ExponentialGraphQLError)) throw error;
    }
  }
  const result = await client.execute(PAGE_QUERY, { alias, token: '', preview: false });
  return { page: result.data.node, draft: false, cacheTags: result.cacheTags };
}

/**
 * The URL alias of a request path or of the segments of a catch-all route: no slashes at the ends; null for what no
 * alias can be (control characters, very long).
 */
export function aliasOf(path: string | readonly string[] | undefined): string | null {
  const text = (typeof path === 'string' ? path : (path ?? []).join('/')).replace(/^\/+|\/+$/g, '');
  // eslint-disable-next-line no-control-regex -- control characters are what is refused here
  if (text.length > 1000 || /[\u0000-\u001f\u007f]/.test(text)) return null;
  return text;
}

/** The path of this app that shows a content (each segment of its URL alias encoded), or null without an alias. */
export function pathOf(item: Pick<AnyContent, 'urlAlias'>): string | null {
  if (item.urlAlias === null) return null;
  return `/${item.urlAlias.split('/').map(encodeURIComponent).join('/')}`;
}

/**
 * The rich text of a field as HTML: every text and attribute escaped, only safe link addresses. A link into the site
 * (url_id, node_id, object_id) takes the address the server resolved for the reader (RichText.links).
 */
export function richTextHtml(value: { xml: string | null; links?: readonly RichTextLink[] | null } | null | undefined): string {
  return value?.xml ? toHtml(parseRichText(value.xml), { headingOffset: 1, links: value.links }) : '';
}

/** The attributes of the page's image (an image's own file, or an article's image): a safe src, width, height, srcset. */
export function pageImage(page: Page): ImageAttributes | null {
  const file = page.file ?? page.picture?.file ?? null;
  return imageAttributes(file, IMAGE_ALIAS, { srcSetAliases: SRCSET_ALIASES, sizes: '(min-width: 800px) 800px, 100vw', alt: page.name });
}
