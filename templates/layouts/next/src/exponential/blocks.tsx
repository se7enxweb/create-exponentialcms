// The block components of this app and the view of a layout. No hooks and no context: the published pages render
// it as a server component (no JavaScript of it reaches the browser), the edit page as a client component.
//
// Add a component for every block definition of your site (explayouts.ini [BlockDefinition_*]): by definition
// ('list') or by definition and view type ('list:grid'). A block without one shows nothing on a public page and a
// note in edit mode. Every value is written as text: a block's HTML parameter is never set as HTML here.
import type { ReactNode } from 'react';
import Link from 'next/link';
import { createBlockRegistry, fieldAttributes, fieldText, renderTree, type Layout, type LayoutBlock, type RenderBlockNode } from '@exponentialcms/layouts';
import { itemPath, type LayoutEntry } from './layout';

/** What a block component gets. */
export interface BlockViewProps {
  block: LayoutBlock<LayoutEntry>;
  /** Edit mode, and the block is this layout's own (a block of a linked, shared zone is never edited here). */
  edit: boolean;
  /** The blocks of a container: all of them, or those of one placeholder ('left', 'right'). */
  renderChildren: (placeholder?: string) => ReactNode;
}

/** A block component. */
export type BlockView = (props: BlockViewProps) => ReactNode;

function Title({ block }: BlockViewProps) {
  return <h2>{block.parameters['title'] ?? block.name ?? ''}</h2>;
}

function Text({ block }: BlockViewProps) {
  return <p>{block.parameters['content'] ?? ''}</p>;
}

/** A manual collection: each item linked, its title editable in place in edit mode. */
function List({ block, edit }: BlockViewProps) {
  const heading = block.parameters['title'];
  return (
    <section>
      {heading && <h2>{heading}</h2>}
      <ul>
        {block.items.map((item) => {
          const href = itemPath(item);
          const title = item.title !== undefined && item.title !== null;
          const label = <span {...(title ? fieldAttributes(item, 'title', { edit }) : {})}>{title ? fieldText(item, 'title') : (item.name ?? '')}</span>;
          // in edit mode a link would navigate away from the field being edited
          return <li key={item.id}>{href && !edit ? <Link href={href}>{label}</Link> : label}</li>;
        })}
      </ul>
    </section>
  );
}

function TwoColumns({ renderChildren }: BlockViewProps) {
  return (
    <div className="exp-columns">
      <div>{renderChildren('left')}</div>
      <div>{renderChildren('right')}</div>
    </div>
  );
}

function Unknown({ block, edit }: BlockViewProps) {
  return edit ? <p className="exp-block-unknown">No component for the block &quot;{block.definition}&quot;.</p> : null;
}

/** The registry: definition, or definition:viewType, to component. */
export const registry = createBlockRegistry<BlockView>({
  blocks: { title: Title, text: Text, list: List, single: List, two_columns: TwoColumns },
  fallback: Unknown,
});

function BlockNode({ node, edit }: { node: RenderBlockNode<BlockView, LayoutEntry>; edit: boolean }) {
  const Component = node.component;
  const renderChildren = (placeholder?: string): ReactNode =>
    (placeholder === undefined ? node.children : (node.placeholders[placeholder] ?? [])).map((child) => <BlockNode key={child.key} node={child} edit={edit} />);
  return (
    <div className={`exp-block exp-block-${node.block.definition}`} {...node.attributes}>
      <Component block={node.block} edit={edit && node.editable} renderChildren={renderChildren} />
    </div>
  );
}

/** A layout: a div per zone, a div per block (in edit mode with the overlay's data-exp-* attributes). */
export function LayoutView({ layout, edit }: { layout: Layout<LayoutEntry>; edit: boolean }) {
  const tree = renderTree(layout, registry, { edit });
  return (
    <div className="exp-layout" {...tree.attributes}>
      {tree.zones.map((zone) => (
        <div key={zone.key} className={`exp-zone exp-zone-${zone.zone.identifier}`} {...zone.attributes}>
          {zone.blocks.map((node) => (
            <BlockNode key={node.key} node={node} edit={edit} />
          ))}
        </div>
      ))}
    </div>
  );
}
