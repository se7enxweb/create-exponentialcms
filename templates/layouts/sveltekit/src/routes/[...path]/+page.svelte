<script lang="ts">
  import ContentView from '../../lib/ContentView.svelte';
  import Layout from '../../lib/Layout.svelte';
  // @exp-if commerce
  import ExpPrice from '../../lib/ExpPrice.svelte';
  // @exp-endif
  // @exp-if forms
  import ExpForm from '../../lib/ExpForm.svelte';
  // @exp-endif
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
</script>

<svelte:head><title>{data.page.title}</title></svelte:head>

<ContentView page={data.page} draft={data.draft} path={data.path} />
<!-- @exp-if commerce -->
{#if data.product}
  <ExpPrice product={data.product} />
{/if}
<!-- @exp-endif -->
<!-- @exp-if forms -->
{#if data.form}
  <ExpForm form={data.form} />
{/if}
<!-- @exp-endif -->
{#if data.layout}
  <Layout layout={data.layout} edit={false} />
{/if}
