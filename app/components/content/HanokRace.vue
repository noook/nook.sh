<script setup lang="ts">
// The same job on two machines: two bars each, longest job sets the scale.
type Job = { name: string, slow: number, fast: number }
const props = defineProps<{ slow: string, fast: string, jobs: Job[], caption?: string }>()

const longest = computed(() => Math.max(...props.jobs.flatMap(j => [j.slow, j.fast])))
const time = (s: number) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}`)
</script>

<template>
  <figure class="not-prose my-8 bg-default ring ring-default p-4 sm:p-5">
    <div class="mb-4 flex gap-4 font-mono text-xs text-muted">
      <span class="flex items-center gap-1.5"><span class="size-2.5 bg-accented" />{{ props.slow }}</span>
      <span class="flex items-center gap-1.5"><span class="size-2.5 bg-primary" />{{ props.fast }}</span>
    </div>
    <dl class="space-y-3">
      <div
        v-for="j in props.jobs"
        :key="j.name"
      >
        <dt class="mb-1 text-sm text-highlighted">
          {{ j.name }}
        </dt>
        <dd
          v-for="(run, i) in [{ on: props.slow, s: j.slow }, { on: props.fast, s: j.fast }]"
          :key="run.on"
          class="mb-0.5 flex items-center gap-2"
        >
          <span class="sr-only">{{ run.on }}:</span>
          <span class="flex-1">
            <span
              class="block h-2.5"
              :class="i ? 'bg-primary' : 'bg-accented'"
              :style="{ width: `${(run.s / longest) * 100}%` }"
            />
          </span>
          <span class="w-20 text-right font-mono text-[11px] text-muted tabular-nums">{{ time(run.s) }}</span>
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
