// The block components of this app, by kind: src/components/ExpBlock.astro draws each kind. Register a kind for every
// block definition of your site (explayouts.ini [BlockDefinition_*]), by definition ('list') or definition and view
// type ('list:grid'). A block without one shows nothing on a public page and a note in edit mode.
import { createBlockRegistry } from '@exponentialcms/layouts';

/** What ExpBlock.astro knows how to draw. */
export type BlockKind = 'title' | 'text' | 'list' | 'columns' | 'unknown';

export const registry = createBlockRegistry<BlockKind>({
  blocks: { title: 'title', text: 'text', list: 'list', single: 'list', two_columns: 'columns' },
  fallback: 'unknown',
});
