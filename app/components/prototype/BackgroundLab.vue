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
// `h` is the drawing, `view` the canvas showing the part that starts at `top`.
const size = { w: 0, h: 0, view: 0, top: 0, dpr: 1, madeAt: 0 }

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

// Puts the canvas where the mode wants it, and says how big everything is.
function measure(el: HTMLCanvasElement) {
  const page = Math.max(document.body.offsetHeight, window.innerHeight)
  const room = page - window.innerHeight
  const style = el.style
  style.position = style.top = style.height = style.animation = ''
  style.removeProperty('animation-timeline')
  if (mode.value === 'page') {
    style.position = 'absolute'
    style.height = `${Math.min(page, window.innerHeight * 2)}px`
  }
  else if (mode.value === 'slow') {
    const extra = Math.round(room * rate())
    style.height = `calc(100lvh + ${extra}px)`
    style.setProperty('--lab-extra', `${extra}px`)
    style.animation = 'lab-slide linear both'
    style.setProperty('animation-timeline', 'scroll(root)')
  }
  // Otherwise the class keeps it as tall as the screen with a phone's toolbar
  // hidden, so scrolling doesn't resize it.
  const view = el.clientHeight
  return { w: el.clientWidth, view, h: mode.value === 'page' ? page : view }
}

// Setting a canvas's size also wipes it, so this is followed by a repaint.
function fit(el: HTMLCanvasElement) {
  Object.assign(size, measure(el))
  size.top = mode.value === 'page' ? Math.round(Math.max(0, Math.min(window.scrollY - (size.view - window.innerHeight) / 2, size.h - size.view))) : 0
  if (mode.value === 'page') el.style.top = `${size.top}px`
  // A large canvas has to drop resolution to fit in memory.
  size.dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(12e6 / (size.w * size.view)))
  el.width = size.w * size.dpr
  el.height = size.view * size.dpr
  ctx = el.getContext('2d')!
  ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, -size.top * size.dpr)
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

// Nothing here moves the canvas from a scroll event: the browser has scrolled
// the page before the script hears of it, so the texture would trail behind.
// "With page" puts the canvas in the page. "Slow" ties it to the scroll in CSS.
const canSlide = CSS.supports('animation-timeline', 'scroll()')
const mode = computed(() => {
  if (current.value?.screen || (scroll.value === 'slow' && !canSlide)) return 'pinned'
  return scroll.value
})
const options = canSlide ? scrolls : scrolls.filter(s => s.value !== 'slow')

// How far down the drawing the pointer is, per pixel scrolled.
const rate = () => scrolls.find(s => s.value === mode.value)?.rate ?? 0

// With the page, the canvas covers two screens and is moved on before its edge
// comes into view. It is redrawn in the same frame, so the move doesn't show.
function follows() {
  const el = canvas.value
  if (!el || mode.value !== 'page') return
  const view = window.innerHeight
  const y = window.scrollY
  const margin = view / 4
  if (y >= size.top + margin && y + view <= size.top + size.view - margin) return
  const top = Math.round(Math.max(0, Math.min(y - (size.view - view) / 2, size.h - size.view)))
  if (top === size.top) return
  size.top = top
  el.style.top = `${top}px`
  ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, -top * size.dpr)
  dirty = true
  last = 0
}

useEventListener('scroll', () => {
  if (pointer && mode.value !== 'pinned' && !current.value?.inert) dirty = true
}, { passive: true })

// Where the light is when nothing is pointing: a slow figure of eight.
let light = { x: 0, y: 0 }
function drift(now: number) {
  const t = now / 1000
  const to = pointer ?? {
    x: size.w * (0.5 + 0.42 * Math.sin(t * 0.34)),
    y: window.innerHeight * (0.5 + 0.36 * Math.sin(t * 0.23)),
  }
  // Under a finger it keeps up exactly; on its own it glides.
  const k = pointer ? 1 : 0.08
  light = { x: light.x + (to.x - light.x) * k, y: light.y + (to.y - light.y) * k }
  return light
}

function resize() {
  const el = canvas.value
  if (!el) return
  const next = measure(el)
  if (mode.value === 'page') el.style.top = `${size.top}px`
  if (next.w === size.w && next.h === size.h && next.view === size.view) return
  // A turned tablet is another page: what was grown for the old one won't fit.
  if (Math.abs(next.w - size.madeAt) > size.madeAt / 4) restart()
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
  follows()
  const drifting = touch.value && wander.value && !still && !texture.inert
  if (!animate && !drifting && !dirty) return
  // A few milliseconds of slack, or frame jitter halves the rate.
  if (now - last < 1000 / (dirty || pointer ? 60 : texture.fps ?? 30) - 4) return
  last = now
  const full = dirty
  dirty = false
  const at = drifting ? drift(now) : pointer
  const scene = {
    ctx,
    w: size.w,
    h: size.h,
    top: size.top,
    bottom: size.top + size.view,
    // Without motion, a moving texture is frozen a little way in.
    t: animate ? elapsed : Math.max(elapsed, 4),
    still,
    // Asking for less motion also stops things following the cursor.
    pointer: reducedMotion.value === 'reduce' || !at ? null : { x: at.x, y: at.y + window.scrollY * rate() },
    strength: strength.value * (narrow.value && bolder.value ? 1.7 : 1),
    ink,
    accent,
  }
  if (!texture.keeps) ctx.clearRect(0, size.top, size.w, size.view)
  else if (full) {
    ctx.clearRect(0, size.top, size.w, size.view)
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
})
watch(mode, () => canvas.value && fit(canvas.value))
watchEffect(() => document.documentElement.toggleAttribute('data-lab-glass', glass.value))
const resized = useDebounceFn(resize, 200)
useResizeObserver(() => document.body, resized)
useEventListener('resize', resized)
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
  running?.press?.(e.clientX, e.clientY + window.scrollY * rate())
  if (!current.value?.inert) dirty = true
})
</script>

<template>
  <div>
    <canvas
      ref="canvas"
      aria-hidden="true"
      class="pointer-events-none fixed top-0 left-0 -z-10 h-lvh w-full print:hidden"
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
            v-for="s in options"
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
@keyframes lab-slide {
  to {
    transform: translate3d(0, calc(var(--lab-extra) * -1), 0);
  }
}

/* PROTOTYPE: let the texture through the cards and placeholders. */
html[data-lab-glass] main .bg-default {
  background-color: color-mix(in oklab, var(--ui-bg) 45%, transparent);
}

html[data-lab-glass] main .bg-elevated {
  background-color: color-mix(in oklab, var(--ui-bg-elevated) 45%, transparent);
}
</style>
