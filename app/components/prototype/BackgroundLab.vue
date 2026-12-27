<script setup lang="ts">
// PROTOTYPE: try background textures on the real pages. Only rendered on
// preview builds and in dev (see layouts/default.vue). Delete once one is
// picked. `?bg=changsal` opens a page with that texture.
import { textures, type Rgb, type Texture } from '~/utils/backgroundTextures'

const route = useRoute()
const colorMode = useColorMode()
const appConfig = useAppConfig()
const reducedMotion = usePreferredReducedMotion()

const choice = useLocalStorage('nook-lab-texture', 'random')
const strength = useLocalStorage('nook-lab-strength', 1)
const calm = useLocalStorage('nook-lab-calm', false)
const motion = useLocalStorage('nook-lab-motion', true)
const open = useLocalStorage('nook-lab-open', window.innerWidth >= 640)

// "Surprise me" draws one per visit, the way esm.dev does.
const pick = () => textures[Math.floor(Math.random() * textures.length)]!.id
const drawn = ref(pick())
const current = computed(() => textures.find(t => t.id === (choice.value === 'random' ? drawn.value : choice.value)))

function surprise() {
  let next = pick()
  while (next === current.value?.id) next = pick()
  drawn.value = next
  choice.value = 'random'
}
const strengths = [{ label: 'faint', value: 0.6 }, { label: 'normal', value: 1 }, { label: 'strong', value: 1.8 }]

const canvas = ref<HTMLCanvasElement>()
let running: ReturnType<Texture['create']> | undefined
let ctx: CanvasRenderingContext2D
let ink: Rgb = [0, 0, 0]
let accent: Rgb = [0, 0, 0]
let pointer: { x: number, y: number } | null = null
let started = 0
let last = 0
let dirty = true
const size = { w: 0, h: 0 }

// Theme colours arrive as oklch() and friends: paint one pixel to read them as RGB.
function resolve(variable: string): Rgb {
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  probe.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(variable).trim()
  probe.fillRect(0, 0, 1, 1)
  const [r = 0, g = 0, b = 0] = probe.getImageData(0, 0, 1, 1).data
  return [r, g, b]
}

// Start over: new texture, size or colours.
function restart() {
  const el = canvas.value
  if (!el) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  size.w = window.innerWidth
  size.h = window.innerHeight
  el.width = size.w * dpr
  el.height = size.h * dpr
  ctx = el.getContext('2d')!
  ctx.scale(dpr, dpr)
  ink = resolve('--ui-text-highlighted')
  accent = resolve('--ui-primary')
  running = current.value?.create()
  started = performance.now()
  last = 0
  dirty = true
}

useRafFn(() => {
  const texture = current.value
  if (!running || !texture) return
  const now = performance.now()
  const animate = texture.moving && motion.value && reducedMotion.value !== 'reduce'
  if (!animate && !dirty) return
  if (animate && !dirty && now - last < 33) return
  last = now
  dirty = false
  // Without motion, a moving texture is frozen a little way in.
  const t = animate ? (now - started) / 1000 : 4
  if (!texture.keeps) ctx.clearRect(0, 0, size.w, size.h)
  const scene = { ctx, w: size.w, h: size.h, t, pointer, strength: strength.value, ink, accent }
  if (texture.keeps && !animate) {
    // A grown texture, without watching it grow.
    for (let i = 1; i <= (texture.still ?? 400); i++) running.draw({ ...scene, t: i })
  }
  else {
    running.draw(scene)
  }
})

onMounted(() => {
  const asked = route.query.bg
  if (typeof asked === 'string') choice.value = asked
  restart()
})
useEventListener('resize', useDebounceFn(restart, 200))
watch([choice, drawn, strength, motion, () => colorMode.value, () => appConfig.theme.preset], () => {
  // The theme's CSS variables change after this tick.
  setTimeout(restart, 80)
})

const move = (e: PointerEvent) => {
  pointer = { x: e.clientX, y: e.clientY }
  if (!current.value?.keeps) dirty = true
}
useEventListener('pointermove', move, { passive: true })
useEventListener('pointerdown', (e: PointerEvent) => {
  move(e)
  if (!(e.target as HTMLElement).closest('a, button, input, pre, figure, p, li, h1, h2, h3')) running?.press?.(e.clientX, e.clientY)
}, { passive: true })
useEventListener(document, 'mouseleave', () => {
  pointer = null
  if (!current.value?.keeps) dirty = true
})
</script>

<template>
  <div>
    <canvas
      ref="canvas"
      aria-hidden="true"
      class="pointer-events-none fixed inset-0 -z-10 size-full print:hidden"
      :class="calm ? 'mask-[linear-gradient(to_right,black,black_calc(50%-30rem),rgb(0_0_0/0.25)_calc(50%-22rem),rgb(0_0_0/0.25)_calc(50%+22rem),black_calc(50%+30rem),black)]' : ''"
    />

    <aside
      class="fixed right-2 bottom-2 z-50 max-w-[calc(100vw-1rem)] bg-default font-mono text-xs ring ring-accented shadow-lg print:hidden"
      :class="open ? 'w-72' : ''"
      aria-label="Background playground"
    >
      <button
        type="button"
        class="flex w-full cursor-pointer items-center justify-between gap-3 px-3 py-2 text-highlighted"
        :aria-expanded="open"
        @click="open = !open"
      >
        <span>texture: {{ current?.name ?? 'none' }}{{ choice === 'random' ? ' (random)' : '' }}</span>
        <UIcon
          :name="open ? 'i-lucide-chevron-down' : 'i-lucide-chevron-up'"
          class="size-4"
        />
      </button>
      <div
        v-if="open"
        class="max-h-[70dvh] space-y-3 overflow-y-auto border-t border-default p-3"
      >
        <button
          type="button"
          class="flex w-full cursor-pointer items-center justify-center gap-2 py-1.5 ring-1"
          :class="choice === 'random' ? 'bg-elevated text-highlighted ring-primary' : 'ring-default hover:ring-primary/60'"
          @click="surprise"
        >
          <UIcon
            name="i-lucide-dices"
            class="size-4"
          />
          surprise me (new one each visit)
        </button>
        <div class="grid grid-cols-2 gap-1">
          <button
            v-for="t in [{ id: 'none', name: 'none (today)' }, ...textures]"
            :key="t.id"
            type="button"
            class="cursor-pointer px-2 py-1.5 text-left ring-1"
            :class="choice === t.id ? 'bg-primary text-inverted ring-primary' : 'ring-default hover:ring-primary/60'"
            :aria-pressed="choice === t.id"
            @click="choice = t.id"
          >
            {{ t.name }}
          </button>
        </div>
        <p
          v-if="current"
          class="text-muted"
        >
          {{ current.note }}
        </p>
        <div class="flex items-center gap-1">
          <button
            v-for="s in strengths"
            :key="s.label"
            type="button"
            class="flex-1 cursor-pointer py-1 ring-1"
            :class="strength === s.value ? 'bg-elevated text-highlighted ring-primary' : 'text-muted ring-default'"
            :aria-pressed="strength === s.value"
            @click="strength = s.value"
          >
            {{ s.label }}
          </button>
        </div>
        <label class="flex cursor-pointer items-center gap-2 text-muted">
          <input
            v-model="motion"
            type="checkbox"
            class="accent-(--ui-primary)"
          >
          motion
        </label>
        <label class="flex cursor-pointer items-center gap-2 text-muted">
          <input
            v-model="calm"
            type="checkbox"
            class="accent-(--ui-primary)"
          >
          calmer behind the text (wide screens)
        </label>
        <div class="flex items-center gap-2 text-muted">
          theme <ThemePicker />
        </div>
      </div>
    </aside>
  </div>
</template>
