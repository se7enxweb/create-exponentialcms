<script lang="ts">
  // One block, drawn by its kind (blocks.ts). A block of a linked (shared) zone is never edited here.
  import { fieldAttributes, fieldText, type RenderBlockNode } from '@exponentialcms/layouts';
  import Block from './Block.svelte';
  import type { BlockKind } from './blocks';
  import { itemPath, type LayoutEntry } from './exponential/layout';

  let { node, edit }: { node: RenderBlockNode<BlockKind, LayoutEntry>; edit: boolean } = $props();
  const editable = $derived(edit && node.editable);
  const parameters = $derived(node.block.parameters);
  const hasTitle = (item: LayoutEntry): boolean => item.title !== undefined && item.title !== null;
  const label = (item: LayoutEntry): string => (hasTitle(item) ? fieldText(item, 'title') : (item.name ?? ''));
  const attributes = (item: LayoutEntry): Record<string, string> => (hasTitle(item) ? fieldAttributes(item, 'title', { edit: editable }) : {});
</script>

<div class="exp-block exp-block-{node.block.definition}" {...node.attributes}>
  {#if node.component === 'title'}
    <h2>{parameters['title'] ?? node.block.name ?? ''}</h2>
  {:else if node.component === 'text'}
    <p>{parameters['content'] ?? ''}</p>
  {:else if node.component === 'list'}
    <section>
      {#if parameters['title']}<h2>{parameters['title']}</h2>{/if}
      <ul>
        {#each node.block.items as item (item.id)}
          {@const href = itemPath(item)}
          <!-- in edit mode a link would navigate away from the field being edited -->
          <li>
            {#if href && !editable}<a {href}><span {...attributes(item)}>{label(item)}</span></a>{:else}<span {...attributes(item)}>{label(item)}</span>{/if}
          </li>
        {/each}
      </ul>
    </section>
  {:else if node.component === 'columns'}
    <div class="exp-columns">
      <div>{#each node.placeholders['left'] ?? [] as child (child.key)}<Block node={child} {edit} />{/each}</div>
      <div>{#each node.placeholders['right'] ?? [] as child (child.key)}<Block node={child} {edit} />{/each}</div>
    </div>
  {:else if edit}
    <p class="exp-block-unknown">No component for the block "{node.block.definition}".</p>
  {/if}
</div>
