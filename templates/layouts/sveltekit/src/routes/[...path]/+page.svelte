<script lang="ts">
  import ContentView from '../../lib/ContentView.svelte';
  import Layout from '../../lib/Layout.svelte';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
</script>

<svelte:head><title>{data.page.title}</title></svelte:head>

<ContentView page={data.page} draft={data.draft} path={data.path} />
{#if data.layout}
  <Layout layout={data.layout} edit={false} />
{/if}
