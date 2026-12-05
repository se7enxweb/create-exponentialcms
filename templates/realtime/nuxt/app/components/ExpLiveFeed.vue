<script setup lang="ts">
// The live events in the browser (--realtime): live-feed.ts connects to /api/exp-live (only after mounting: never on
// the server); this shows its state and the newest events. Signed out: a link to the sign-in.
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { startLiveFeed, type LiveState } from '../exponential/live-feed';

const state = ref<LiveState>({ status: 'connecting', items: [] });
let stop: (() => void) | undefined;
onMounted(() => {
  stop = startLiveFeed((next) => {
    state.value = next;
  });
});
onBeforeUnmount(() => stop?.());
</script>

<template>
  <section class="exp-live" :data-exp-live="state.status" aria-live="polite">
    <p v-if="state.status === 'signed-out'"><a href="/auth/login?returnTo=/live">Sign in</a> to see your live events.</p>
    <p v-else>Connection: {{ state.status }}</p>
    <ul>
      <li v-for="item in state.items" :key="item.id" :data-exp-live-event="item.id">
        {{ item.kind }}<template v-if="item.objectId !== null"> (content {{ item.objectId }})</template>
      </li>
    </ul>
  </section>
</template>
