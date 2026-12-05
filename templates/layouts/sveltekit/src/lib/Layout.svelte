<script lang="ts">
  // A layout (Exponential Layouts): a div per zone, Block for each block (in edit mode with the data-exp-* attributes
  // of the live edit overlay). Text only: a block's HTML parameter is never set as HTML.
  import { renderTree, type Layout } from '@exponentialcms/layouts';
  import Block from './Block.svelte';
  import { registry } from './blocks';
  import type { LayoutEntry } from './exponential/layout';

  let { layout, edit }: { layout: Layout<LayoutEntry>; edit: boolean } = $props();
  const tree = $derived(renderTree(layout, registry, { edit }));
</script>

<div class="exp-layout" {...tree.attributes}>
  {#each tree.zones as zone (zone.key)}
    <div class="exp-zone exp-zone-{zone.zone.identifier}" {...zone.attributes}>
      {#each zone.blocks as node (node.key)}
        <Block {node} {edit} />
      {/each}
    </div>
  {/each}
</div>
