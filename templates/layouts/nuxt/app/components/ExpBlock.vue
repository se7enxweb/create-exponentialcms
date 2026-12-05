<script setup lang="ts">
// One block, drawn by its kind (app/exponential/blocks.ts). A block of a linked (shared) zone is never edited here.
import { computed } from 'vue';
import { fieldAttributes, fieldText, type RenderBlockNode } from '@exponentialcms/layouts';
import type { LayoutEntryView } from '#shared/exponential/view';
import { itemPath, type BlockKind } from '../exponential/blocks';

const props = defineProps<{ node: RenderBlockNode<BlockKind, LayoutEntryView>; edit: boolean }>();
const kind = computed(() => props.node.component);
const editable = computed(() => props.edit && props.node.editable);
const parameters = computed(() => props.node.block.parameters);
const hasTitle = (item: LayoutEntryView): boolean => item.title !== undefined && item.title !== null;
const label = (item: LayoutEntryView): string => (hasTitle(item) ? fieldText(item, 'title') : (item.name ?? ''));
const attributes = (item: LayoutEntryView): Record<string, string> => (hasTitle(item) ? fieldAttributes(item, 'title', { edit: editable.value }) : {});
</script>

<template>
  <div :class="['exp-block', `exp-block-${node.block.definition}`]" v-bind="node.attributes">
    <h2 v-if="kind === 'title'">{{ parameters['title'] ?? node.block.name ?? '' }}</h2>
    <p v-else-if="kind === 'text'">{{ parameters['content'] ?? '' }}</p>
    <section v-else-if="kind === 'list'">
      <h2 v-if="parameters['title']">{{ parameters['title'] }}</h2>
      <ul>
        <li v-for="item in node.block.items" :key="item.id">
          <!-- in edit mode a link would navigate away from the field being edited -->
          <NuxtLink v-if="itemPath(item) && !editable" :to="itemPath(item) ?? '/'"><span v-bind="attributes(item)">{{ label(item) }}</span></NuxtLink>
          <span v-else v-bind="attributes(item)">{{ label(item) }}</span>
        </li>
      </ul>
    </section>
    <div v-else-if="kind === 'columns'" class="exp-columns">
      <div><ExpBlock v-for="child in node.placeholders['left'] ?? []" :key="child.key" :node="child" :edit="edit" /></div>
      <div><ExpBlock v-for="child in node.placeholders['right'] ?? []" :key="child.key" :node="child" :edit="edit" /></div>
    </div>
    <p v-else-if="edit" class="exp-block-unknown">No component for the block "{{ node.block.definition }}".</p>
  </div>
</template>
