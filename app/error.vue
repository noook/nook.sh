<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()

// Nuxt's own message for an unknown address repeats the address.
const title = computed(() => props.error.statusCode === 404
  ? props.error.statusMessage?.replace(/:.*/, '') || 'Page not found'
  : 'Something went wrong')

useSiteHead()
useHead({ title })
</script>

<template>
  <UApp>
    <NuxtLayout>
      <UError
        as="div"
        class="min-h-[60vh]"
        :error="{ statusCode: error.statusCode, statusMessage: title }"
        :clear="{ label: 'Go back home' }"
      />
    </NuxtLayout>
  </UApp>
</template>
