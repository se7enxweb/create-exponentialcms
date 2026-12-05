<script lang="ts">
  // The live edit of a page's layout, for a signed-in editor: /exp-edit/news shows the layout of /news with the
  // <exp-live-edit> overlay. It shows the PUBLISHED layout and writes the edits of its items' text fields as drafts
  // of those contents; Publish publishes them. Drafts of the layout itself (block parameters, a layout draft) wait
  // for the kernel's layout editing API.
  import { onMount } from 'svelte';
  import Layout from '../../../lib/Layout.svelte';
  import { startLiveEdit } from '../../../lib/exponential/live-edit';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
  // the store after every edit: the page updates without a reload
  let live = $state.raw<typeof data.layout>(null);
  const shown = $derived(live ?? data.layout);
  onMount(() => {
    const initial = data.layout;
    if (!initial) return;
    const running = startLiveEdit(initial);
    const stop = running.live.subscribe((next) => {
      live = next;
    });
    return () => {
      stop();
      running.stop();
    };
  });
</script>

<svelte:head><title>Live edit of {data.path}</title></svelte:head>

<main>
  {#if shown}
    <p class="preview">Live edit of <a href={data.path} data-sveltekit-reload>{data.path}</a>: click a text to edit it. Edits are saved as drafts; Publish makes them public.</p>
    <Layout layout={shown} edit={true} />
  {:else}
    <p>This page has no layout to edit.</p>
  {/if}
  <form method="post" action="/auth/logout" data-sveltekit-reload>
    <button type="submit">Sign out</button>
  </form>
</main>
