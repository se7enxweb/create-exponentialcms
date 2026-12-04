<template>
  <!-- a page per address: the catch-all page is made again for every path -->
  <NuxtPage :page-key="(route) => route.fullPath" />
</template>
