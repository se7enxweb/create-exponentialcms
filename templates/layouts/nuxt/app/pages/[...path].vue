<script setup lang="ts">
// Every page of the site: the front page (/) and each content by its URL alias (/news/hello-world). The data comes
// from this app's own /api/page, on the server for the first view and from the browser on navigation; no key of
// Exponential ever reaches the browser.
import type { PageResponse } from '#shared/exponential/view';

const route = useRoute();
const segments = ([] as string[]).concat(route.params.path ?? []);
const alias = segments.join('/');
const { data, error } = await useFetch<PageResponse>('/api/page', {
  key: `exp-page:${alias}`,
  query: { alias },
  // the preview cookie, on the server, so a draft is rendered for the editor who has it
  headers: useRequestHeaders(['cookie']),
});
if (error.value) {
  // the site could not be read: an error of the server, never a 404 for a page that may exist
  throw createError({ statusCode: 502, statusMessage: 'The site could not be read', fatal: true });
}
const response = data.value;
if (!response?.page) {
  throw createError({ statusCode: 404, statusMessage: 'Not found', fatal: true });
}
if (import.meta.server) {
  // a draft never reaches a shared cache; a published page names its purge tags for a CDN
  useResponseHeader('Cache-Control').value = response.draft ? 'private, no-store' : 'public, max-age=0, s-maxage=3600';
  if (!response.draft && response.tags.length > 0) useResponseHeader('Cache-Tag').value = response.tags.join(',');
}
const page = response.page;
const path = `/${segments.map(encodeURIComponent).join('/')}`;
useHead({ title: page.title });
</script>

<template>
  <ContentView :page="page" :draft="response?.draft ?? false" :path="path" />
  <ExpLayout v-if="response?.layout" :layout="response.layout" :edit="false" />
</template>
