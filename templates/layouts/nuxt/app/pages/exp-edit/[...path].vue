<script setup lang="ts">
// The live edit of a page's layout, for a signed-in editor: /exp-edit/news shows the layout of /news with the
// <exp-live-edit> overlay. the middleware exp-edit.ts of the server sends a visitor who is not signed in to /auth/login first;
// the page is private, no-store.
//
// It shows the PUBLISHED layout and writes the edits of its items' text fields as drafts of those contents; Publish
// publishes them. Drafts of the layout itself (block parameters, a layout draft) wait for the kernel's layout
// editing API.
import { onBeforeUnmount, onMounted, shallowRef } from 'vue';
import type { LayoutView } from '#shared/exponential/view';
import { startLiveEdit, type LiveEdit } from '../../exponential/live-edit';

const route = useRoute();
const segments = ([] as string[]).concat(route.params.path ?? []);
const alias = segments.join('/');
const path = `/${segments.map(encodeURIComponent).join('/')}`;
const { data, error } = await useFetch<{ layout: LayoutView }>('/api/exp-edit-layout', {
  key: `exp-edit:${alias}`,
  query: { alias },
  headers: useRequestHeaders(['cookie']),
});
if (error.value) {
  throw createError({ statusCode: error.value.statusCode ?? 502, statusMessage: 'The layout could not be read', fatal: true });
}
const shown = shallowRef(data.value?.layout ?? null);
let running: LiveEdit | undefined;
onMounted(() => {
  const layout = shown.value;
  if (!layout) return;
  running = startLiveEdit(layout);
  // the store after every edit: the page updates without a reload
  running.live.subscribe((next) => {
    shown.value = next;
  });
});
onBeforeUnmount(() => running?.stop());
useHead({ title: `Live edit of ${path}` });
</script>

<template>
  <main>
    <template v-if="shown">
      <p class="preview">
        Live edit of <a :href="path">{{ path }}</a>: click a text to edit it. Edits are saved as drafts; Publish makes them public.
      </p>
      <ExpLayout :layout="shown" :edit="true" />
    </template>
    <p v-else>This page has no layout to edit.</p>
    <form method="post" action="/auth/logout">
      <button type="submit">Sign out</button>
    </form>
  </main>
</template>
