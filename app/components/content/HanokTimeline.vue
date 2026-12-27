<script setup lang="ts">
// The road from a first Raspberry Pi to the house: one stop per line, joined
// by a rail, so a decade reads at a glance.
type Stop = { when: string, title: string, note?: string, icon: string, accent?: boolean, trouble?: boolean }
const props = defineProps<{ stops: Stop[], caption?: string }>()
</script>

<template>
  <figure class="not-prose my-8">
    <ol>
      <li
        v-for="(s, i) in props.stops"
        :key="s.title"
        class="grid grid-cols-[2.75rem_1fr] gap-x-4"
      >
        <div class="flex flex-col items-center">
          <span
            class="grid size-11 shrink-0 place-items-center ring-1"
            :class="s.trouble ? 'bg-error/10 text-error ring-error/60' : s.accent ? 'bg-primary/10 text-primary ring-primary/60' : 'bg-elevated text-muted ring-default'"
          >
            <UIcon
              :name="s.icon"
              class="size-5"
            />
          </span>
          <span
            v-if="i < props.stops.length - 1"
            aria-hidden="true"
            class="w-px flex-1 bg-accented"
          />
        </div>
        <div class="pb-5">
          <p class="font-mono text-[11px] uppercase tracking-wider text-muted">
            {{ s.when }}
          </p>
          <p class="text-sm font-semibold text-highlighted">
            {{ s.title }}
          </p>
          <p
            v-if="s.note"
            class="text-sm text-muted"
          >
            {{ s.note }}
          </p>
        </div>
      </li>
    </ol>
    <figcaption
      v-if="props.caption"
      class="mt-1 font-mono text-xs text-muted"
    >
      {{ props.caption }}
    </figcaption>
  </figure>
</template>
