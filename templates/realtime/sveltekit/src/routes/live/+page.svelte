<script lang="ts">
  // The live events of the signed-in user (--realtime). The page holds nothing of the user: the browser opens
  // /api/exp-live, which answers only with a session.
  import LiveFeed from '../../lib/LiveFeed.svelte';
</script>

<svelte:head><title>Live events</title></svelte:head>

<main>
  <h1>Live events</h1>
  <LiveFeed />
</main>
