<script setup lang="ts">
// The live events of the signed-in user (--realtime). The page holds nothing of the user: the browser opens
// /api/exp-live, which answers only with a session.
useHead({ title: 'Live events' });
</script>

<template>
  <main>
    <h1>Live events</h1>
    <ExpLiveFeed />
  </main>
</template>
