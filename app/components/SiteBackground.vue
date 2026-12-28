<script setup lang="ts">
// The texture behind every page, drawn on a canvas. One of those settled for
// this kind of device, at random per visit. On previews and in dev, the devtools
// pick it instead (`driven`).
import { settledTextures } from '~/utils/backgroundLooks'
import type { Rgb, Texture } from '~/utils/backgroundTextures'

const props = defineProps<{ driven?: boolean }>()

const colorMode = useColorMode()
const appConfig = useAppConfig()
const { texture, strength, calm, motion, bolder, wander, glass, light, reducedMotion, narrow, wide, touch, device, current, idle, mode, rate, dress } = useBackground()

if (!props.driven) {
  // Another one only if this one isn't wanted in the new colour mode.
  watch(() => colorMode.value, (now) => {
    const wanted = settledTextures(device, now)
    if (!texture.value || !wanted.includes(texture.value)) texture.value = wanted[Math.floor(Math.random() * wanted.length)]!
    dress(texture.value, now)
  }, { immediate: true })
}

const canvas = ref<HTMLCanvasElement>()
// It arrives after the page, so it fades in.
const shown = ref(false)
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
    style.setProperty('--bg-extra', `${extra}px`)
    style.animation = 'bg-slide linear both'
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
  shown.value = true
  size.madeAt = size.w
  elapsed = 0
  last = 0
}

// Nothing here moves the canvas from a scroll event: the browser has scrolled
// the page before the script hears of it, so the texture would trail behind.
// "With page" puts the canvas in the page. "Slow" ties it to the scroll in CSS.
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
  if (pointer && mode.value !== 'pinned' && !idle.value) dirty = true
}, { passive: true })

// Where the pointer is taken to be when nothing is pointing: a slow figure of eight.
let glide = { x: 0, y: 0 }
function drift(now: number) {
  const t = now / 1000
  const to = pointer ?? {
    x: size.w * (0.5 + 0.42 * Math.sin(t * 0.34)),
    y: window.innerHeight * (0.5 + 0.36 * Math.sin(t * 0.23)),
  }
  // Under a finger it keeps up exactly; on its own it glides.
  const k = pointer ? 1 : 0.08
  glide = { x: glide.x + (to.x - glide.x) * k, y: glide.y + (to.y - glide.y) * k }
  return glide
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
  const drawing = current.value
  if (!running || !drawing) return
  const still = !motion.value || reducedMotion.value === 'reduce'
  const animate = drawing.moving && !still
  if (animate) elapsed += step / 1000
  follows()
  const drifting = touch.value && wander.value && !still && !idle.value
  if (!animate && !drifting && !dirty) return
  // A few milliseconds of slack, or frame jitter halves the rate.
  if (now - last < 1000 / (dirty || (pointer && !idle.value) ? 60 : drawing.fps ?? 30) - 4) return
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
    lit: light.value,
    strength: strength.value * (narrow.value && bolder.value ? 1.7 : 1),
    ink,
    accent,
  }
  if (!drawing.keeps) ctx.clearRect(0, size.top, size.w, size.view)
  else if (full) {
    ctx.clearRect(0, size.top, size.w, size.view)
    running.repaint?.(scene)
  }
  if (drawing.keeps && !animate) {
    // A grown texture, without watching it grow.
    for (let i = 0; i < (drawing.still ?? 400); i++) running.draw(scene)
  }
  else {
    running.draw(scene)
  }
})

onMounted(restart)
watch(mode, () => canvas.value && fit(canvas.value))
watchEffect(() => document.documentElement.toggleAttribute('data-bg-glass', glass.value))
const resized = useDebounceFn(resize, 200)
useResizeObserver(() => document.body, resized)
useEventListener('resize', resized)
watch(() => current.value?.id, restart)
watch([strength, light, motion, reducedMotion, narrow, bolder, wander, () => colorMode.value, () => appConfig.theme.preset], () => {
  // The theme's CSS variables change after this tick.
  setTimeout(repaint, 80)
})

function follow(at: { x: number, y: number } | null) {
  pointer = at
  if (!idle.value) dirty = true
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
  if (!running?.press) return
  running.press(e.clientX, e.clientY + window.scrollY * rate())
  dirty = true
})
</script>

<template>
  <canvas
    ref="canvas"
    aria-hidden="true"
    class="pointer-events-none fixed top-0 left-0 -z-10 h-lvh w-full transition-opacity duration-500 motion-reduce:transition-none print:hidden"
    :class="[shown ? '' : 'opacity-0', calm && wide ? 'mask-[linear-gradient(to_right,black,black_calc(50%-34rem),rgb(0_0_0/0.55)_calc(50%-19rem),rgb(0_0_0/0.55)_calc(50%+19rem),black_calc(50%+34rem),black)]' : '']"
  />
</template>

<style>
@keyframes bg-slide {
  to {
    transform: translate3d(0, calc(var(--bg-extra) * -1), 0);
  }
}

/* Lets the texture through the cards and placeholders, but not
   through an article or what is in it. */
html[data-bg-glass] main .bg-default:not(article, article *) {
  background-color: color-mix(in oklab, var(--ui-bg) 45%, transparent);
}

html[data-bg-glass] main .bg-elevated:not(article, article *) {
  background-color: color-mix(in oklab, var(--ui-bg-elevated) 45%, transparent);
}
</style>
