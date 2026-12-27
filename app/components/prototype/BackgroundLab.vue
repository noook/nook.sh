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
const scroll = useLocalStorage('nook-lab-scroll', 'pinned')
const scrolls = [{ label: 'pinned', value: 'pinned', rate: 0 }, { label: 'slow', value: 'slow', rate: 0.35 }, { label: 'with page', value: 'page', rate: 1 }]

// A phone shows little around the text, and has no cursor.
const narrow = useMediaQuery('(max-width: 639px)')
const touch = useMediaQuery('(pointer: coarse)')
const bolder = useLocalStorage('nook-lab-bolder', true)
const wander = useLocalStorage('nook-lab-wander', true)
const glass = useLocalStorage('nook-lab-glass', window.innerWidth < 640)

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
/** seconds the current texture has been moving */
let elapsed = 0
let tick = 0
let last = 0
let dirty = true
const size = { w: 0, h: 0, madeAt: 0 }

// Theme colours arrive as oklch() and friends: paint one pixel to read them as RGB.
function resolve(variable: string): Rgb {
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  probe.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(variable).trim()
  probe.fillRect(0, 0, 1, 1)
  const [r = 0, g = 0, b = 0] = probe.getImageData(0, 0, 1, 1).data
  return [r, g, b]
}

// Same texture, new colours or size: everything is painted again.
function repaint() {
  ink = resolve('--ui-text-highlighted')
  accent = resolve('--ui-primary')
  dirty = true
}

// The canvas is as tall as the screen with the phone's toolbar hidden, so
// scrolling there doesn't resize it. Setting its size also wipes it.
function fit(el: HTMLCanvasElement) {
  size.w = el.clientWidth
  size.h = el.clientHeight
  // A canvas as long as a post has to drop resolution to fit in memory.
  const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(12e6 / (size.w * size.h)))
  el.width = size.w * dpr
  el.height = size.h * dpr
  ctx = el.getContext('2d')!
  ctx.scale(dpr, dpr)
  repaint()
}

// A new texture from the start.
function restart() {
  const el = canvas.value
  if (!el) return
  fit(el)
  running = current.value?.create()
  size.madeAt = size.w
  elapsed = 0
  last = 0
}

// Scrolling with the page: a longer canvas, slid up as the page goes down.
const rate = computed(() => current.value?.screen ? 0 : scrolls.find(s => s.value === scroll.value)?.rate ?? 0)
const extra = ref(0)
let offset = 0

function measure() {
  const room = document.documentElement.scrollHeight - window.innerHeight
  extra.value = Math.round(Math.min(Math.max(0, room) * rate.value, 4000))
  slide()
}

function slide() {
  const el = canvas.value
  if (!el) return
  offset = Math.min(window.scrollY * rate.value, extra.value)
  el.style.transform = offset ? `translate3d(0, ${-offset}px, 0)` : ''
}

useResizeObserver(() => document.body, useDebounceFn(measure, 200))
useEventListener('scroll', () => {
  slide()
  if (pointer && rate.value && !current.value?.inert) dirty = true
}, { passive: true })
watch(rate, measure)

// Where the light is when nothing is pointing: a slow figure of eight.
let light = { x: 0, y: 0 }
function drift(now: number) {
  const t = now / 1000
  const to = pointer ?? {
    x: size.w * (0.5 + 0.42 * Math.sin(t * 0.34)),
    y: window.innerHeight * (0.5 + 0.36 * Math.sin(t * 0.23)),
  }
  light = { x: light.x + (to.x - light.x) * 0.25, y: light.y + (to.y - light.y) * 0.25 }
  return light
}

function resize() {
  const el = canvas.value
  if (!el || (el.clientWidth === size.w && el.clientHeight === size.h)) return
  // A turned tablet is another page: what was grown for the old one won't fit.
  if (Math.abs(el.clientWidth - size.madeAt) > size.madeAt / 4) restart()
  else fit(el)
}

// Browsers stop animation frames in a hidden tab, and the capped step means
// a texture resumes where it was.
useRafFn(() => {
  const now = performance.now()
  const step = Math.min(now - tick, 100)
  tick = now
  const texture = current.value
  if (!running || !texture) return
  const still = !motion.value || reducedMotion.value === 'reduce'
  const animate = texture.moving && !still
  if (animate) elapsed += step / 1000
  const drifting = touch.value && wander.value && !still && !texture.inert
  if (!animate && !drifting && !dirty) return
  // A few milliseconds of slack, or frame jitter halves the rate.
  if (now - last < 1000 / (dirty ? 30 : texture.fps ?? 30) - 4) return
  last = now
  const full = dirty
  dirty = false
  const at = drifting ? drift(now) : pointer
  const scene = {
    ctx,
    w: size.w,
    h: size.h,
    // Without motion, a moving texture is frozen a little way in.
    t: animate ? elapsed : Math.max(elapsed, 4),
    still,
    // Asking for less motion also stops things following the cursor.
    pointer: reducedMotion.value === 'reduce' || !at ? null : { x: at.x, y: at.y + offset },
    strength: strength.value * (narrow.value && bolder.value ? 1.7 : 1),
    ink,
    accent,
  }
  if (!texture.keeps) ctx.clearRect(0, 0, size.w, size.h)
  else if (full) {
    ctx.clearRect(0, 0, size.w, size.h)
    running.repaint?.(scene)
  }
  if (texture.keeps && !animate) {
    // A grown texture, without watching it grow.
    for (let i = 0; i < (texture.still ?? 400); i++) running.draw(scene)
  }
  else {
    running.draw(scene)
  }
})

onMounted(() => {
  const asked = route.query.bg
  if (typeof asked === 'string') choice.value = asked
  restart()
  measure()
})
watchEffect(() => document.documentElement.toggleAttribute('data-lab-glass', glass.value))
useResizeObserver(canvas, useDebounceFn(resize, 200))
// A still texture drawn before its font arrived (Jamo) is painted again.
useEventListener(document.fonts, 'loadingdone', () => {
  dirty = true
})
watch(() => current.value?.id, restart)
watch([strength, motion, reducedMotion, narrow, bolder, wander, () => colorMode.value, () => appConfig.theme.preset], () => {
  // The theme's CSS variables change after this tick.
  setTimeout(repaint, 80)
})

function follow(at: { x: number, y: number } | null) {
  pointer = at
  if (!current.value?.inert) dirty = true
}
const move = (e: PointerEvent) => follow({ x: e.clientX, y: e.clientY })
useEventListener('pointermove', move, { passive: true })
useEventListener('pointerdown', move, { passive: true })
// Touch events keep coming while a finger scrolls, pointer events don't.
useEventListener('touchmove', (e: TouchEvent) => {
  const finger = e.touches[0]
  if (finger) follow({ x: finger.clientX, y: finger.clientY })
}, { passive: true })
useEventListener(['touchend', 'touchcancel'], () => follow(null), { passive: true })
useEventListener(document, 'mouseleave', () => follow(null))
// `click`, so that scrolling on a phone doesn't play a move.
useEventListener('click', (e: MouseEvent) => {
  if ((e.target as HTMLElement).closest('a, button, input, label, aside, pre, figure, p, li, h1, h2, h3')) return
  running?.press?.(e.clientX, e.clientY + offset)
  if (!current.value?.inert) dirty = true
})
</script>

<template>
  <div>
    <canvas
      ref="canvas"
      aria-hidden="true"
      class="pointer-events-none fixed top-0 left-0 -z-10 h-lvh w-full print:hidden"
      :style="extra ? { height: `calc(100lvh + ${extra}px)` } : undefined"
      :class="calm ? 'mask-[linear-gradient(to_right,black,black_calc(50%-30rem),rgb(0_0_0/0.25)_calc(50%-22rem),rgb(0_0_0/0.25)_calc(50%+22rem),black_calc(50%+30rem),black)]' : ''"
    />

    <aside
      class="fixed right-2 bottom-2 z-50 max-w-[calc(100vw-1rem)] bg-default font-mono text-xs ring ring-accented shadow-lg print:hidden"
      :class="open ? 'w-80' : ''"
      aria-label="Background playground"
    >
      <button
        type="button"
        class="flex w-full cursor-pointer items-center justify-between gap-3 px-2 py-1.5 text-highlighted"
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
        class="max-h-[calc(100dvh-3rem)] space-y-2 overflow-y-auto border-t border-default p-2"
      >
        <div class="grid grid-cols-3 gap-1">
          <button
            v-for="t in [{ id: 'none', name: 'none (today)' }, ...textures]"
            :key="t.id"
            type="button"
            class="cursor-pointer px-1.5 py-1 text-left ring-1"
            :class="choice === t.id ? 'bg-primary text-inverted ring-primary' : 'ring-default hover:ring-primary/60'"
            :aria-pressed="choice === t.id"
            @click="choice = t.id"
          >
            {{ t.name }}
          </button>
          <button
            type="button"
            class="col-span-2 flex cursor-pointer items-center justify-center gap-1.5 py-1 ring-1"
            :class="choice === 'random' ? 'bg-elevated text-highlighted ring-primary' : 'ring-default hover:ring-primary/60'"
            title="A new one on each visit"
            @click="surprise"
          >
            <UIcon
              name="i-lucide-dices"
              class="size-4"
            />
            surprise me
          </button>
        </div>
        <p
          v-if="current"
          class="min-h-8 text-muted"
        >
          {{ current.note }}
        </p>
        <div class="flex items-center gap-1">
          <button
            v-for="s in strengths"
            :key="s.label"
            type="button"
            class="flex-1 cursor-pointer py-0.5 ring-1"
            :class="strength === s.value ? 'bg-elevated text-highlighted ring-primary' : 'text-muted ring-default'"
            :aria-pressed="strength === s.value"
            @click="strength = s.value"
          >
            {{ s.label }}
          </button>
        </div>
        <div class="flex items-center gap-1">
          <span class="pr-1 text-muted">scroll</span>
          <button
            v-for="s in scrolls"
            :key="s.value"
            type="button"
            class="flex-1 cursor-pointer py-0.5 ring-1"
            :class="scroll === s.value ? 'bg-elevated text-highlighted ring-primary' : 'text-muted ring-default'"
            :aria-pressed="scroll === s.value"
            @click="scroll = s.value"
          >
            {{ s.label }}
          </button>
        </div>
        <p
          v-if="current?.screen && scroll !== 'pinned'"
          class="text-muted"
        >
          This one is drawn for a single screen, so it stays pinned.
        </p>
        <div class="flex flex-wrap gap-x-4 gap-y-1 text-muted">
          <label class="flex cursor-pointer items-center gap-1.5">
            <input
              v-model="glass"
              type="checkbox"
              class="accent-(--ui-primary)"
            >
            see-through cards
          </label>
          <label
            v-if="narrow"
            class="flex cursor-pointer items-center gap-1.5"
          >
            <input
              v-model="bolder"
              type="checkbox"
              class="accent-(--ui-primary)"
            >
            bolder on phone
          </label>
          <label
            v-if="touch"
            class="flex cursor-pointer items-center gap-1.5"
          >
            <input
              v-model="wander"
              type="checkbox"
              class="accent-(--ui-primary)"
            >
            drifting light
          </label>
          <label class="flex cursor-pointer items-center gap-1.5">
            <input
              v-model="motion"
              type="checkbox"
              class="accent-(--ui-primary)"
            >
            motion
          </label>
          <label class="hidden cursor-pointer items-center gap-1.5 lg:flex">
            <input
              v-model="calm"
              type="checkbox"
              class="accent-(--ui-primary)"
            >
            calmer behind text
          </label>
        </div>
        <div class="flex items-center gap-2 text-muted">
          theme <ThemePicker />
        </div>
      </div>
    </aside>
  </div>
</template>

<style>
/* PROTOTYPE: let the texture through the cards and placeholders. */
html[data-lab-glass] main .bg-default {
  background-color: color-mix(in oklab, var(--ui-bg) 45%, transparent);
}

html[data-lab-glass] main .bg-elevated {
  background-color: color-mix(in oklab, var(--ui-bg-elevated) 45%, transparent);
}
</style>
