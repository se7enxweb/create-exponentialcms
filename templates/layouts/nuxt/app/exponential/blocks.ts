// The block components of this app, by kind: ExpBlock.vue draws each kind. Register a kind for every block
// definition of your site (explayouts.ini [BlockDefinition_*]), by definition ('list') or definition and view type
// ('list:grid'). A block without one shows nothing on a public page and a note in edit mode.
import { createBlockRegistry } from '@exponentialcms/layouts';

/** What ExpBlock.vue knows how to draw. */
export type BlockKind = 'title' | 'text' | 'list' | 'columns' | 'unknown';

export const registry = createBlockRegistry<BlockKind>({
  blocks: { title: 'title', text: 'text', list: 'list', single: 'list', two_columns: 'columns' },
  fallback: 'unknown',
});

/** The path of an item of this app, or null (a safe relative path only: never another host). */
export function itemPath(item: { urlAlias?: string | null }): string | null {
  const alias = item.urlAlias;
  if (typeof alias !== 'string') return null;
  const path = `/${alias.replace(/^\/+/, '')}`;
  return /^\/(?![/\\])[^\s]*$/.test(path) ? path : null;
}
