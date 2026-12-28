<script setup lang="ts">
// Two homes with the same address, and where the mail ends up. A toggle
// shows the fix.
type State = { button: string, mine: string, theirs: string, line: string }
const props = defineProps<{ before: State, after: State, caption?: string }>()
const fixed = ref(false)
const state = computed(() => (fixed.value ? props.after : props.before))
</script>

<template>
  <figure class="not-prose my-8 bg-default ring ring-default p-4 sm:p-5">
    <div class="grid grid-cols-[1fr_auto_1fr] items-end gap-2 sm:gap-4">
      <template
        v-for="(home, i) in [{ name: 'My place', address: state.mine }, { name: 'Family’s place', address: state.theirs }]"
        :key="home.name"
      >
        <div
          class="text-center"
          :class="i === 0 ? 'order-1' : 'order-3'"
        >
          <UIcon
            name="i-lucide-house"
            class="size-14"
            :class="fixed && i === 1 ? 'text-primary' : !fixed && i === 0 ? 'text-error' : 'text-muted'"
          />
          <p class="text-sm font-semibold text-highlighted">
            {{ home.name }}
          </p>
          <p class="font-mono text-xs text-muted">
            {{ home.address }}
          </p>
        </div>
      </template>
      <div
        class="order-2 flex flex-col items-center gap-1 pb-8"
        aria-hidden="true"
      >
        <UIcon
          name="i-lucide-package"
          class="size-6 transition-transform duration-500"
          :class="fixed ? 'translate-x-4 text-primary sm:translate-x-12' : '-translate-x-4 text-error sm:-translate-x-12'"
        />
        <span class="font-mono text-dimmed">{{ fixed ? '→' : '←' }}</span>
      </div>
    </div>
    <p
      class="mt-3 min-h-10 text-center text-sm text-default"
      aria-live="polite"
    >
      {{ state.line }}
    </p>
    <div class="mt-3 flex justify-center gap-2">
      <button
        v-for="(s, i) in [props.before, props.after]"
        :key="s.button"
        type="button"
        class="cursor-pointer px-3 py-1.5 font-mono text-xs ring-1 focus-visible:outline-2 focus-visible:outline-primary"
        :class="fixed === (i === 1) ? 'bg-primary text-inverted ring-primary' : 'bg-elevated text-default ring-default'"
        :aria-pressed="fixed === (i === 1)"
        @click="fixed = i === 1"
      >
        {{ s.button }}
      </button>
    </div>
    <figcaption
      v-if="props.caption"
      class="mt-3 text-center font-mono text-xs text-muted"
    >
      {{ props.caption }}
    </figcaption>
  </figure>
</template>
