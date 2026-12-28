<script setup lang="ts">
// A machine as a character sheet: what it had, and what it has now.
type Row = { label: string, before: string, after: string }
const props = defineProps<{ name: string, price?: string, rows: Row[], caption?: string }>()
</script>

<template>
  <figure class="not-prose my-8 bg-default ring ring-default p-4 sm:p-5">
    <div class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
      <p class="text-sm font-semibold text-highlighted">
        {{ props.name }}
      </p>
      <p
        v-if="props.price"
        class="font-mono text-xs text-primary"
      >
        {{ props.price }}
      </p>
    </div>
    <dl class="space-y-2">
      <div
        v-for="r in props.rows"
        :key="r.label"
        class="grid grid-cols-[3.5rem_1fr_1rem_1fr] items-center gap-2 font-mono text-xs"
      >
        <dt class="text-muted">
          {{ r.label }}
        </dt>
        <dd class="bg-elevated px-2 py-1.5 text-center text-muted ring-1 ring-default">
          {{ r.before }}
        </dd>
        <dd
          aria-hidden="true"
          class="text-center text-dimmed"
        >
          →
        </dd>
        <dd class="bg-primary/10 px-2 py-1.5 text-center text-primary ring-1 ring-primary/60">
          {{ r.after }}
        </dd>
      </div>
    </dl>
    <figcaption
      v-if="props.caption"
      class="mt-4 font-mono text-xs text-muted"
    >
      {{ props.caption }}
    </figcaption>
  </figure>
</template>
