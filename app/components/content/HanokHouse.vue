<script setup lang="ts">
// The homelab drawn as a hanok. Pick a visitor and the rooms they can open
// light up: the access rules, without reading the access rules.
type Room = { id: string, name: string, note: string, icon: string, door: 'front' | 'side' }
type Visitor = { id: string, label: string, icon: string, line: string, opens?: string[] }
type Door = { title: string, note: string }
const props = defineProps<{
  visitors: Visitor[]
  rooms: Room[]
  front: Door
  side: Door
  shed: Door & { id: string }
  caption?: string
}>()

const picked = ref(props.visitors[0]?.id)
const visitor = computed(() => props.visitors.find(v => v.id === picked.value) ?? props.visitors[0]!)
const open = (id: string) => visitor.value.opens?.includes(id) ?? false
const wings = computed(() => (['front', 'side'] as const).map(door => ({
  ...props[door],
  door,
  rooms: props.rooms.filter(r => r.door === door),
})))
</script>

<template>
  <figure class="not-prose my-8">
    <p class="mb-2 font-mono text-xs uppercase tracking-wider text-muted">
      Who is knocking?
    </p>
    <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <button
        v-for="v in props.visitors"
        :key="v.id"
        type="button"
        class="flex cursor-pointer items-center justify-center gap-2 px-2 py-2 text-sm ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-primary"
        :class="v.id === picked ? 'bg-primary text-inverted ring-primary' : 'bg-elevated text-default ring-default hover:ring-primary/60'"
        :aria-pressed="v.id === picked"
        @click="picked = v.id"
      >
        <UIcon
          :name="v.icon"
          class="size-4 shrink-0"
        />
        {{ v.label }}
      </button>
    </div>
    <p
      class="mt-3 min-h-10 text-sm text-default"
      aria-live="polite"
    >
      {{ visitor.line }}
    </p>

    <!-- The roof: rows of tiles, a sagging ridge and the raised eaves of a hanok.
         It covers the top of the walls, so no sky shows between them. -->
    <svg
      viewBox="0 0 600 90"
      preserveAspectRatio="none"
      class="relative mt-3 block h-20 w-full sm:h-24"
      aria-hidden="true"
    >
      <path
        d="M110 10 Q300 30 490 10 Q512 50 598 54 Q500 88 300 84 Q100 88 2 54 Q88 50 110 10 Z"
        class="fill-slate-700 dark:fill-slate-600"
      />
      <path
        d="M128 16 Q90 47 28 62 M147 18 Q113 50 58 66 M166 19 Q137 52 88 70 M185 20 Q160 55 119 73 M204 21 Q183 57 149 76 M224 22 Q207 58 179 78 M243 23 Q230 59 209 80 M262 24 Q253 60 240 81 M281 24 Q277 61 270 82 M300 24 Q300 61 300 82 M319 24 Q323 61 330 82 M338 24 Q347 60 360 81 M357 23 Q370 59 391 80 M376 22 Q393 58 421 78 M396 21 Q417 57 451 76 M415 20 Q440 55 481 73 M434 19 Q463 52 512 70 M453 18 Q487 50 542 66 M472 16 Q510 47 572 62"
        class="fill-none stroke-white opacity-25"
        stroke-width="4"
      />
      <path
        d="M2 54 Q100 88 300 84 Q500 88 598 54"
        class="fill-none stroke-slate-800 dark:stroke-slate-500"
        stroke-width="7"
        stroke-dasharray="11 5"
      />
      <path
        d="M100 4 Q116 14 140 13 Q300 32 460 13 Q484 14 500 4"
        class="fill-none stroke-(--ui-primary)"
        stroke-width="7"
      />
    </svg>

    <div class="mx-2 -mt-7 grid grid-cols-2 bg-default sm:mx-6 sm:-mt-8">
      <div
        v-for="(wing, w) in wings"
        :key="wing.door"
        class="flex flex-col gap-2 border-l-4 border-(--ui-text-highlighted)/70 px-2 pt-8 pb-2 sm:px-3 sm:pt-10 sm:pb-3"
        :class="w === 1 ? 'border-r-4' : ''"
      >
        <div class="border border-dashed border-accented px-2 py-1.5 text-center">
          <p class="text-xs font-semibold text-highlighted">
            {{ wing.title }}
          </p>
          <p class="font-mono text-[10px] leading-snug text-muted">
            {{ wing.note }}
          </p>
        </div>
        <div
          v-for="r in wing.rooms"
          :key="r.id"
          class="relative flex-1 px-2 py-3 text-center ring-1 transition-colors duration-300"
          :class="open(r.id) ? 'bg-primary/15 ring-primary' : 'bg-elevated ring-default'"
        >
          <UIcon
            :name="open(r.id) ? 'i-lucide-door-open' : 'i-lucide-lock'"
            class="absolute right-1.5 top-1.5 size-3.5"
            :class="open(r.id) ? 'text-primary' : 'text-dimmed'"
          />
          <UIcon
            :name="r.icon"
            class="mx-auto block size-6"
            :class="open(r.id) ? 'text-primary' : 'text-dimmed'"
          />
          <p
            class="mt-1 text-sm font-semibold"
            :class="open(r.id) ? 'text-highlighted' : 'text-muted'"
          >
            {{ r.name }}
          </p>
          <p class="font-mono text-[10px] leading-snug text-muted">
            {{ r.note }}
          </p>
          <span class="sr-only">{{ open(r.id) ? 'open' : 'locked' }}</span>
        </div>
      </div>
    </div>
    <!-- the stone base -->
    <div
      aria-hidden="true"
      class="h-3 bg-accented"
    />

    <div
      class="mt-3 ml-auto flex w-full items-center gap-3 border-2 border-dashed px-3 py-2.5 transition-colors sm:w-2/3"
      :class="open(props.shed.id) ? 'border-primary bg-primary-soft' : 'border-accented bg-default'"
    >
      <UIcon
        name="i-lucide-hammer"
        class="size-6 shrink-0"
        :class="open(props.shed.id) ? 'text-primary' : 'text-dimmed'"
      />
      <div>
        <p class="text-sm font-semibold text-highlighted">
          {{ props.shed.title }}
        </p>
        <p class="font-mono text-[10px] leading-snug text-muted">
          {{ props.shed.note }}
        </p>
      </div>
    </div>
    <figcaption
      v-if="props.caption"
      class="mt-3 text-center font-mono text-xs text-muted"
    >
      {{ props.caption }}
    </figcaption>
  </figure>
</template>
