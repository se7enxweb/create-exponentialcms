<script lang="ts">
  import ContentView from '../../lib/ContentView.svelte';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
</script>

<svelte:head><title>{data.page.title}</title></svelte:head>

<ContentView page={data.page} draft={data.draft} path={data.path} />
