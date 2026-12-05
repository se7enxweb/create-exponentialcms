// The layout of a page (Exponential Layouts): its zones and blocks, read with the page. Framework-neutral; the
// starter's views render it with the block components of its registry.
//
// A page has a layout when a layout rule of the site gives it one. A site whose API has no layouts (a release
// without the layout fields, or the page builder switched off) answers "Cannot query field layout": the page is
// then shown without a layout, like a page no rule matches.
import { ExponentialGraphQLError, type ExponentialClient } from '@exponentialcms/client';
import { fetchLayout, type Layout, type LayoutItem } from '@exponentialcms/layouts';

/**
 * What every item of a block's collection reads: its name and address, and the title of an article (the field the
 * live edit overlay makes editable). Change it with the classes of your site; it is checked before it is sent.
 */
export const LAYOUT_ITEMS = 'name urlAlias ... on article { title }';

/** An item of a block's collection, as LAYOUT_ITEMS reads it. */
export interface LayoutEntry extends LayoutItem {
  name?: string | null;
  urlAlias?: string | null;
  title?: string | null;
}

/** The layout of a page and the purge tags of the answer: the content's, plus exp-layout-<id> of every layout. */
export interface LoadedLayout {
  layout: Layout<LayoutEntry> | null;
  cacheTags: string[];
}

function layoutsMissing(error: unknown): boolean {
  return error instanceof ExponentialGraphQLError && error.errors.some((e) => /Cannot query field "?layout"?/i.test(e.message));
}

/** The layout of a URL alias ('' is the front page), or null when no rule gives the page one. */
export async function loadLayout(client: Pick<ExponentialClient, 'execute'>, alias: string): Promise<LoadedLayout> {
  try {
    const { layout, cacheTags } = await fetchLayout<LayoutEntry>(client, { urlAlias: alias }, { items: LAYOUT_ITEMS });
    return { layout, cacheTags };
  } catch (error) {
    if (layoutsMissing(error)) return { layout: null, cacheTags: [] };
    throw error;
  }
}

/** The path of an item of this app, or null (a safe relative path only: never another host). */
export function itemPath(item: LayoutEntry): string | null {
  const alias = item.urlAlias;
  if (typeof alias !== 'string') return null;
  const path = `/${alias.replace(/^\/+/, '')}`;
  return /^\/(?![/\\])[^\s]*$/.test(path) ? path : null;
}
