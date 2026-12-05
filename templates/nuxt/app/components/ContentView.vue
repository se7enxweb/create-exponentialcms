<script setup lang="ts">
// The content of a page: name, image, rich text and the list of children.
import type { PageView } from '#shared/exponential/view';

defineProps<{ page: PageView; draft: boolean; path: string }>();
</script>

<template>
  <main>
    <p v-if="draft" class="preview">
      A preview of a draft. <a :href="`/api/preview/exit?to=${encodeURIComponent(path)}`">Leave the preview</a>
    </p>
    <h1>{{ page.title }}</h1>
    <img
      v-if="page.image"
      :src="page.image.src"
      :alt="page.image.alt"
      :width="page.image.width"
      :height="page.image.height"
      :srcset="page.image.srcset"
      :sizes="page.image.sizes"
    >
    <!-- escaped by @exponentialcms/richtext on the server: every text and attribute, only safe links -->
    <div v-if="page.introHtml" class="intro" v-html="page.introHtml" />
    <div v-if="page.bodyHtml" class="body" v-html="page.bodyHtml" />
    <ul v-if="page.children.length > 0">
      <li v-for="child in page.children" :key="child.id">
        <NuxtLink v-if="child.href" :to="child.href">{{ child.name }}</NuxtLink>
        <template v-else>{{ child.name }}</template>
      </li>
    </ul>
    <!-- @exp-if commerce -->
    <ExpPrice :class-identifier="page.classIdentifier" :content-id="page.id" />
    <!-- @exp-endif -->
    <!-- @exp-if forms -->
    <ExpForm :class-identifier="page.classIdentifier" :path="path" />
    <!-- @exp-endif -->
  </main>
</template>
