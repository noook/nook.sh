<script setup lang="ts">
useHead({
  title: 'Hangul',
  link: [
    { rel: 'canonical', href: `${useSiteConfig().url.replace(/\/$/, '')}/hangul` },
  ],
})
useSeoMeta({
  ogTitle: 'Hangul — Neil Richter',
})
defineOgImage('Default', { title: 'Hangul — Neil Richter' })

// Less space around than other pages: the keys should fit a phone screen.
</script>

<template>
  <div class="-my-7 sm:-my-2">
    <h1 class="mx-auto max-w-3xl text-xl font-bold text-highlighted sm:mb-3 sm:text-3xl">
      Hangul <span
        lang="ko"
        class="text-muted"
      >한글</span>
    </h1>
    <HangulBlocks />
  </div>
</template>
