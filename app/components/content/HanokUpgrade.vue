<script setup lang="ts">
// A machine as a character sheet: what was upgraded, and optionally the one
// stat that can't be, shown as a full bar.
type Row = { label: string, before: string, after: string }
type Gauge = { label: string, text: string }
const props = defineProps<{ name: string, price?: string, rows: Row[], gauge?: Gauge, caption?: string }>()
</script>

<template>
  <figure class="not-prose my-8 ring ring-default p-4 sm:p-5">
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
      <div
        v-if="props.gauge"
        class="grid grid-cols-[3.5rem_1fr] items-center gap-2 pt-1 font-mono text-xs"
      >
        <dt class="text-muted">
          {{ props.gauge.label }}
        </dt>
        <dd>
          <span
            aria-hidden="true"
            class="flex gap-0.5"
          >
            <span
              v-for="n in 20"
              :key="n"
              class="h-4 flex-1"
              :class="n > 16 ? 'bg-error' : 'bg-primary'"
            />
          </span>
          <span class="mt-1 block text-error">{{ props.gauge.text }}</span>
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
