<script setup lang="ts">
// The road from a first Raspberry Pi to the house: one square per stop, on a
// rail. Picking one tells its story underneath, so eight years take a few lines.
type Stop = { year: string, title: string, text: string, icon: string, accent?: boolean, trouble?: boolean, link?: { text: string, url: string } }
const props = defineProps<{ stops: Stop[], caption?: string }>()

const picked = ref(0)
</script>

<template>
  <figure class="not-prose my-8 bg-default ring ring-default">
    <div class="relative mx-2 py-4 sm:mx-4 sm:py-5">
      <span
        aria-hidden="true"
        class="absolute inset-x-[7%] top-10 hidden h-px bg-accented sm:block"
      />
      <div class="relative grid grid-cols-4 gap-y-3 sm:flex sm:justify-between">
        <button
          v-for="(s, i) in props.stops"
          :key="s.title"
          type="button"
          class="group flex cursor-pointer flex-col items-center gap-1 focus-visible:outline-2 focus-visible:outline-primary sm:flex-1"
          :aria-pressed="i === picked"
          :aria-label="`${s.year}: ${s.title}`"
          @click="picked = i"
        >
          <span class="grid size-10 place-items-center bg-default">
            <span
              class="grid size-10 place-items-center ring-1 transition-colors"
              :class="i === picked
                ? (s.trouble ? 'bg-error text-inverted ring-error' : 'bg-primary text-inverted ring-primary')
                : (s.trouble ? 'bg-error/10 text-error ring-error/60' : s.accent ? 'bg-primary/10 text-primary ring-primary/60' : 'bg-elevated text-muted ring-default group-hover:ring-primary/60')"
            >
              <UIcon
                :name="s.icon"
                class="size-5"
              />
            </span>
          </span>
          <span
            class="font-mono text-[11px]"
            :class="i === picked ? 'text-highlighted' : 'text-muted'"
          >{{ s.year }}</span>
        </button>
      </div>
    </div>
    <!-- All the stories share one cell, so the page doesn't jump when picking. -->
    <div
      class="grid border-t border-default p-4 sm:p-5"
      aria-live="polite"
    >
      <div
        v-for="(s, i) in props.stops"
        :key="s.title"
        class="col-start-1 row-start-1"
        :class="i === picked ? 'visible' : 'invisible'"
      >
        <p class="text-sm font-semibold text-highlighted">
          {{ s.title }}
        </p>
        <p class="mt-1 text-sm text-default">
          {{ s.text }}
          <a
            v-if="s.link"
            :href="s.link.url"
            target="_blank"
            rel="noopener"
            class="text-highlighted underline decoration-primary/50 underline-offset-4 hover:decoration-primary"
          >{{ s.link.text }}</a>
        </p>
      </div>
    </div>
    <figcaption
      v-if="props.caption"
      class="px-4 pb-4 font-mono text-xs text-muted sm:px-5"
    >
      {{ props.caption }}
    </figcaption>
  </figure>
</template>
