<script lang="ts">
  // The live events in the browser (--realtime): live-feed.ts connects to /api/exp-live (in the browser only, after
  // mounting); this shows its state and the newest events. Signed out: a link to the sign-in.
  import { onMount } from 'svelte';
  import { startLiveFeed, type LiveState } from './exponential/live-feed';

  let state = $state<LiveState>({ status: 'connecting', items: [] });
  onMount(() =>
    startLiveFeed((next) => {
      state = next;
    }),
  );
</script>

<section class="exp-live" data-exp-live={state.status} aria-live="polite">
  {#if state.status === 'signed-out'}
    <p><a href="/auth/login?returnTo=/live">Sign in</a> to see your live events.</p>
  {:else}
    <p>Connection: {state.status}</p>
  {/if}
  <ul>
    {#each state.items as item (item.id)}
      <li data-exp-live-event={item.id}>{item.kind}{item.objectId !== null ? ` (content ${item.objectId})` : ''}</li>
    {/each}
  </ul>
</section>
