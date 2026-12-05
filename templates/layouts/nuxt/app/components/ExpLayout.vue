<script setup lang="ts">
// A layout (Exponential Layouts): a div per zone, ExpBlock for each block (in edit mode with the data-exp-*
// attributes of the live edit overlay). Text only: a block's HTML parameter is never set as HTML.
import { computed } from 'vue';
import { renderTree } from '@exponentialcms/layouts';
import type { LayoutEntryView } from '#shared/exponential/view';
import type { Layout } from '@exponentialcms/layouts';
import { registry } from '../exponential/blocks';

const props = defineProps<{ layout: Layout<LayoutEntryView>; edit: boolean }>();
const tree = computed(() => renderTree(props.layout, registry, { edit: props.edit }));
</script>

<template>
  <div class="exp-layout" v-bind="tree.attributes">
    <div v-for="zone in tree.zones" :key="zone.key" :class="['exp-zone', `exp-zone-${zone.zone.identifier}`]" v-bind="zone.attributes">
      <ExpBlock v-for="node in zone.blocks" :key="node.key" :node="node" :edit="edit" />
    </div>
  </div>
</template>
