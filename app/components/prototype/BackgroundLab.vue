<script setup lang="ts">
// PROTOTYPE: try background textures on the real pages. Only rendered on
// preview builds and in dev (see layouts/default.vue). Delete once one is
// picked. `?bg=changsal` opens a page with that texture.
// Likes and dislikes are kept per device; `?lab=<list>` adds another device's.
import { textures, type Rgb, type Texture } from '~/utils/backgroundTextures'
import { comboKey, decodeVotes, describeCombo, finalists, groupVotes, isOut, mergeVotes, nextStep, sameAnswer, scrolls, settledFor, strengths, textureName, texturesLeft, voteKey, votesAsText, type Combo, type Device, type Question, type Setting, type Switch, type Vote } from '~/utils/backgroundVotes'
import { THEME_STORAGE_KEY } from '~/utils/theme'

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

// A phone shows little around the text, and has no cursor.
const narrow = useMediaQuery('(max-width: 639px)')
const touch = useMediaQuery('(pointer: coarse)')
const bolder = useLocalStorage('nook-lab-bolder', true)
const wander = useLocalStorage('nook-lab-wander', true)
const glass = useLocalStorage('nook-lab-glass', window.innerWidth < 640)
// Off until it is known which textures want it.
const light = useLocalStorage('nook-lab-light', false)
const wide = useMediaQuery('(min-width: 1024px)')

const votes = useLocalStorage<Vote[]>('nook-lab-votes', [])
// By the screen, not the window: turning a phone doesn't make it a tablet.
const device: Device = !touch.value ? 'desktop' : Math.min(screen.width, screen.height) < 640 ? 'phone' : 'tablet'

// What this device thinks of a texture, whatever the settings.
const verdicts = computed(() => {
  const found: Record<string, 'liked' | 'disliked'> = {}
  for (const { id } of textures) {
    const mine = votes.value.filter(v => v.device === device && v.texture === id)
    const whole = mine.filter(v => !v.about)
    if (isOut(votes.value, device, id)) found[id] = 'disliked'
    else if (mine.some(v => v.liked)) found[id] = 'liked'
    else if (whole.length) found[id] = 'disliked'
    else found[id] = settledFor(device, id, colorMode.value) ? 'liked' : 'disliked'
  }
  return found
})

// Any of them but the one given, unless it is the only one.
function draw<T>(from: T[], not?: T) {
  const others = from.filter(one => one !== not)
  return (others.length ? others : from)[Math.floor(Math.random() * (others.length || from.length))]
}

// "Surprise me" draws one per visit, the way esm.dev does, leaving out what is
// disliked here.
function pick(not?: Texture) {
  const left = textures.filter(t => verdicts.value[t.id] !== 'disliked')
  return draw(left.length ? left : textures, not)!.id
}
const drawn = ref(pick())
// Asking about one texture after another, instead of trying them freely.
const guided = useLocalStorage('nook-lab-questions', false)
function choose(id: string) {
  guided.value = false
  choice.value = id
  dress(id)
}
const current = computed(() => textures.find(t => t.id === (choice.value === 'random' || choice.value === 'liked' ? drawn.value : choice.value)))
// Nothing about it changes when the pointer moves.
const idle = computed(() => !current.value || current.value.inert || (current.value.light === 'all' && !light.value))

function surprise() {
  guided.value = false
  drawn.value = pick(current.value)
  choice.value = 'random'
  dress(drawn.value)
}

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
  const texture = current.value
  if (!running || !texture) return
  const still = !motion.value || reducedMotion.value === 'reduce'
  const animate = texture.moving && !still
  if (animate) elapsed += step / 1000
  follows()
  const drifting = touch.value && wander.value && !still && !idle.value
  if (!animate && !drifting && !dirty) return
  // A few milliseconds of slack, or frame jitter halves the rate.
  if (now - last < 1000 / (dirty || (pointer && !idle.value) ? 60 : texture.fps ?? 30) - 4) return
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

// The background as it shows right now: settings that do nothing on this
// device, or to this texture, are left out.
const combo = computed<Combo | undefined>(() => {
  if (!current.value) return
  const on: Record<Switch, boolean> = {
    motion: motion.value && reducedMotion.value !== 'reduce',
    glass: glass.value,
    bolder: narrow.value && bolder.value,
    wander: touch.value && wander.value && !idle.value,
    calm: wide.value && calm.value,
    light: light.value && !!current.value.light,
  }
  return {
    device,
    texture: current.value.id,
    strength: strengths.find(s => s.value === strength.value)?.label ?? 'normal',
    scroll: mode.value,
    theme: appConfig.theme.preset,
    mode: colorMode.value,
    on: (Object.keys(on) as Switch[]).filter(s => on[s]),
  }
})
const comboId = computed(() => combo.value && comboKey(combo.value))
const verdict = computed(() => guided.value ? undefined : votes.value.find(v => !v.about && comboKey(v) === comboId.value)?.liked)

const setting = computed<Setting>(() => ({ device, mode: colorMode.value, scrolls: options.map(s => s.value), calm: wide.value }))
/** the texture being asked about */
const focus = useLocalStorage('nook-lab-focus', '')
const step = computed(() => guided.value ? nextStep(votes.value, setting.value, focus.value) : undefined)
const left = computed(() => texturesLeft(votes.value, setting.value))
const otherMode = computed(() => colorMode.value === 'dark' ? 'light' : 'dark')
const leftInOther = computed(() => texturesLeft(votes.value, { ...setting.value, mode: otherMode.value }))
const question = computed(() => {
  const s = step.value
  if (!s) return `all judged in ${colorMode.value}`
  if (s.about === 'calm') return 'calmer behind text?'
  const option = s.about === 'scroll' ? scrolls.find(o => o.value === s.scroll)!.label : `${s.strength} in ${colorMode.value}`
  return `${s.about === 'scroll' ? 'scroll: ' : ''}${option}? ${s.at}/${s.of}`
})

// Shows what the question is about.
function ask() {
  const s = step.value
  if (!s) return
  focus.value = s.texture
  choice.value = s.texture
  strength.value = strengths.find(o => o.label === s.strength)!.value
  if (!textures.find(t => t.id === s.texture)?.screen) scroll.value = s.scroll
  if (wide.value) calm.value = s.calm
}
watch(() => JSON.stringify(step.value), ask)

// What is on screen gets the vote, even if a setting was changed meanwhile.
function answer(about: Question, liked: boolean) {
  if (!combo.value) return
  const given: Vote = { ...combo.value, about, liked }
  votes.value = [given, ...votes.value.filter(v => !sameAnswer(v, given))]
  ask()
}
const latest = computed(() => votes.value.find(v => v.about && v.device === device && v.mode === colorMode.value))
function undo() {
  if (!latest.value) return
  focus.value = latest.value.texture
  forget(latest.value)
  ask()
}
function resume() {
  focus.value = current.value?.id ?? ''
  guided.value = true
  ask()
}

// Trying things freely, the same button again takes the vote back.
function vote(liked: boolean) {
  if (step.value) return answer(step.value.about, liked)
  if (!combo.value) return
  const before = verdict.value
  const others = votes.value.filter(v => v.about || comboKey(v) !== comboId.value)
  votes.value = before === liked ? others : [{ ...combo.value, liked }, ...others]
}
const forget = (gone: Vote) => {
  votes.value = votes.value.filter(v => voteKey(v) !== voteKey(gone))
}
// To be asked again.
const forgetAnswers = (from: Device, texture: string) => {
  votes.value = votes.value.filter(v => !(v.about && v.device === from && v.texture === texture))
}

// Everything but the theme, which belongs to the visitor.
function wear(c: Combo) {
  drawn.value = c.texture
  strength.value = strengths.find(s => s.label === c.strength)!.value
  // One that is always pinned says nothing about the others.
  if (!textures.find(t => t.id === c.texture)?.screen) scroll.value = c.scroll
  motion.value = c.on.includes('motion')
  glass.value = c.on.includes('glass')
  if (narrow.value) bolder.value = c.on.includes('bolder')
  if (touch.value && !idle.value) wander.value = c.on.includes('wander')
  if (wide.value) calm.value = c.on.includes('calm')
  if (textures.find(t => t.id === c.texture)?.light) light.value = c.on.includes('light')
}

// Each texture has its own scroll, strength and so on: as liked on this device,
// or as settled until then.
function dress(id: string) {
  const own = finalists(votes.value, device, colorMode.value).find(c => c.texture === id)
  if (own) return wear(own)
  const found = settledFor(device, id, colorMode.value) ?? settledFor(device, id, 'dark')!
  strength.value = strengths.find(s => s.label === found.strength)!.value
  if (!textures.find(t => t.id === id)?.screen) scroll.value = found.scroll
  if (wide.value) calm.value = found.calm
}

// From the list: exactly what was judged, theme included.
function show(v: Combo) {
  guided.value = false
  wear(v)
  choice.value = v.texture
  held = v.mode !== colorMode.value
  colorMode.preference = v.mode
  const preset = appConfig.theme.presets.find(p => p.name === v.theme)
  if (!preset) return
  appConfig.theme.preset = preset.name
  appConfig.theme.blackAsPrimary = preset.primary === 'black'
  appConfig.ui.colors.primary = preset.primary === 'black' ? 'zinc' : preset.primary
  appConfig.ui.colors.neutral = preset.neutral
  localStorage.setItem(THEME_STORAGE_KEY, preset.name)
}

// What the site could end up doing: one of the validated ones per visit, on this
// kind of device.
const pool = computed(() => textures.filter(t => verdicts.value[t.id] === 'liked'))
function shuffle() {
  const next = draw(pool.value, current.value)
  if (!next) return surprise()
  guided.value = false
  drawn.value = next.id
  choice.value = 'liked'
  dress(next.id)
}

// A texture can be strong in light and faint in dark.
let held = false
watch(() => colorMode.value, () => {
  const keep = held || guided.value || !current.value
  held = false
  if (keep) return
  // Drawn, but not wanted in this mode: another one takes its place.
  const drawnOut = verdicts.value[current.value!.id] === 'disliked'
  if (drawnOut && choice.value === 'liked') shuffle()
  else if (drawnOut && choice.value === 'random') surprise()
  else dress(current.value!.id)
})
function showAnswers(from: Device, texture: string) {
  const found = [colorMode.value, otherMode.value].flatMap(m => finalists(votes.value, from, m)).find(c => c.texture === texture)
  if (found) show(found)
  else choose(texture)
}

const groups = computed(() => groupVotes(votes.value))
const { copy, copied } = useClipboard({ legacy: true })
const canShare = 'share' in navigator
const asText = () => votesAsText(votes.value, location.origin)
// Closing the share sheet rejects, and that is fine.
const share = () => navigator.share({ text: asText() }).catch(() => {})

const imported = ref('')
function importVotes(list: string) {
  const added = decodeVotes(list)
  votes.value = mergeVotes(votes.value, added)
  imported.value = added.length
    ? `${added.length} added from ${[...new Set(added.map(v => v.device))].join(' and ')}.`
    : 'That link holds no list this page can read.'
  open.value = true
}

onMounted(() => {
  const { bg, lab, ...query } = route.query
  if (typeof lab === 'string') {
    importVotes(lab)
    // Or a reload would bring back votes removed since.
    navigateTo({ query: bg ? { ...query, bg } : query }, { replace: true })
  }
  // Textures get dropped along the way: so do the votes and the choice of one.
  const exists = (id: string) => textures.some(t => t.id === id)
  votes.value = votes.value.filter(v => exists(v.texture))
  if (!['none', 'random', 'liked'].includes(choice.value) && !exists(choice.value)) choice.value = 'random'
  if (typeof bg === 'string') choose(bg)
  else if (guided.value) ask()
  else if (choice.value === 'liked') shuffle()
  else if (choice.value === 'random') dress(drawn.value)
  restart()
})
watch(mode, () => canvas.value && fit(canvas.value))
watchEffect(() => document.documentElement.toggleAttribute('data-lab-glass', glass.value))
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
  <div>
    <canvas
      ref="canvas"
      aria-hidden="true"
      class="pointer-events-none fixed top-0 left-0 -z-10 h-lvh w-full print:hidden"
      :class="calm && wide ? 'mask-[linear-gradient(to_right,black,black_calc(50%-34rem),rgb(0_0_0/0.55)_calc(50%-19rem),rgb(0_0_0/0.55)_calc(50%+19rem),black_calc(50%+34rem),black)]' : ''"
    />

    <aside
      class="fixed right-2 bottom-2 z-50 max-w-[calc(100vw-1rem)] bg-default font-mono text-xs ring ring-accented shadow-lg print:hidden"
      :class="open ? 'w-88' : ''"
      aria-label="Background playground"
    >
      <!-- Judging works with the panel closed, so it doesn't hide what is judged. -->
      <div class="flex items-stretch divide-x divide-default">
        <button
          type="button"
          class="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 px-2 text-left text-highlighted"
          :aria-expanded="open"
          @click="open = !open"
        >
          <span
            v-if="guided"
            class="min-w-0 py-1"
            aria-live="polite"
          >
            <span class="block truncate">{{ current?.name }}</span>
            <span class="block truncate text-muted">{{ question }}</span>
          </span>
          <span
            v-else
            class="truncate"
          >{{ current?.name ?? 'no texture' }}<span
            v-if="choice === 'random' || choice === 'liked'"
            class="text-muted"
          > ({{ choice === 'liked' ? 'my likes' : 'random' }})</span></span>
          <UIcon
            :name="open ? 'i-lucide-chevron-down' : 'i-lucide-chevron-up'"
            class="size-4 shrink-0"
          />
        </button>
        <button
          type="button"
          class="grid min-h-10 w-10 shrink-0 cursor-pointer place-items-center disabled:cursor-default disabled:opacity-40"
          :class="verdict === false ? 'bg-inverted text-inverted' : 'hover:bg-elevated'"
          :disabled="guided ? !step : !combo"
          :aria-pressed="verdict === false"
          aria-label="Dislike"
          title="Dislike"
          @click="vote(false)"
        >
          <UIcon
            name="i-lucide-thumbs-down"
            class="size-4"
          />
        </button>
        <button
          type="button"
          class="grid min-h-10 w-10 shrink-0 cursor-pointer place-items-center disabled:cursor-default disabled:opacity-40"
          :class="verdict ? 'bg-primary text-inverted' : 'hover:bg-elevated'"
          :disabled="guided ? !step : !combo"
          :aria-pressed="verdict === true"
          aria-label="Like"
          title="Like"
          @click="vote(true)"
        >
          <UIcon
            name="i-lucide-thumbs-up"
            class="size-4"
          />
        </button>
        <template v-if="guided">
          <button
            type="button"
            class="grid min-h-10 w-10 shrink-0 cursor-pointer place-items-center hover:bg-elevated disabled:cursor-default disabled:opacity-40"
            :disabled="!step"
            aria-label="Rule this texture out"
            title="Rule this texture out"
            @click="answer('texture', false)"
          >
            <UIcon
              name="i-lucide-ban"
              class="size-4"
            />
          </button>
          <button
            type="button"
            class="grid min-h-10 w-10 shrink-0 cursor-pointer place-items-center hover:bg-elevated disabled:cursor-default disabled:opacity-40"
            :disabled="!latest"
            aria-label="Take back the last answer"
            title="Take back the last answer"
            @click="undo"
          >
            <UIcon
              name="i-lucide-undo-2"
              class="size-4"
            />
          </button>
        </template>
        <button
          v-else
          type="button"
          class="grid min-h-10 w-10 shrink-0 cursor-pointer place-items-center hover:bg-elevated"
          :aria-label="choice === 'liked' ? 'Another of my likes' : 'Another texture'"
          :title="choice === 'liked' ? 'Another of my likes' : 'Another texture'"
          @click="choice === 'liked' ? shuffle() : surprise()"
        >
          <UIcon
            :name="choice === 'liked' ? 'i-lucide-shuffle' : 'i-lucide-dices'"
            class="size-4"
          />
        </button>
      </div>
      <div
        v-if="open"
        class="max-h-[calc(100dvh-3rem)] space-y-2 overflow-y-auto border-t border-default p-2"
      >
        <button
          type="button"
          class="w-full cursor-pointer py-1.5 text-muted ring-1 ring-default hover:ring-primary/60"
          @click="guided ? guided = false : resume()"
        >
          {{ guided ? 'stop the questions, try freely' : `judge one by one (${left} left in ${colorMode.value})` }}
        </button>
        <p
          v-if="guided"
          class="text-muted"
        >
          <template v-if="step">
            {{ left }} {{ left === 1 ? 'texture' : 'textures' }} left in {{ colorMode.value }}, {{ leftInOther }} in {{ otherMode }}. {{ step.about === 'calm' ? 'Best judged on a blog post.' : '' }}
          </template>
          <template v-else-if="leftInOther">
            Done in {{ colorMode.value }}. Switch to {{ otherMode }} to judge {{ leftInOther }} more.
          </template>
          <template v-else>
            All done on this device: copy the list below.
          </template>
        </p>
        <div class="grid grid-cols-3 gap-1">
          <button
            v-for="t in [{ id: 'none', name: 'none (today)' }, ...textures]"
            :key="t.id"
            type="button"
            class="flex cursor-pointer items-center justify-between gap-1 px-1.5 py-1 text-left ring-1"
            :class="choice === t.id ? 'bg-primary text-inverted ring-primary' : 'ring-default hover:ring-primary/60'"
            :aria-pressed="choice === t.id"
            @click="choose(t.id)"
          >
            <span :class="verdicts[t.id] === 'disliked' && choice !== t.id ? 'text-dimmed line-through' : ''">{{ t.name }}</span>
            <UIcon
              v-if="verdicts[t.id] === 'liked'"
              name="i-lucide-thumbs-up"
              class="size-3 shrink-0"
              aria-label="liked"
            />
          </button>
          <button
            type="button"
            class="flex cursor-pointer items-center justify-center gap-1.5 py-1 ring-1"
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
            v-if="touch && !idle"
            class="flex cursor-pointer items-center gap-1.5"
          >
            <input
              v-model="wander"
              type="checkbox"
              class="accent-(--ui-primary)"
            >
            drifting touch
          </label>
          <label
            v-if="current?.light"
            class="flex cursor-pointer items-center gap-1.5"
          >
            <input
              v-model="light"
              type="checkbox"
              class="accent-(--ui-primary)"
            >
            light around the cursor
          </label>
          <label class="flex cursor-pointer items-center gap-1.5">
            <input
              v-model="motion"
              type="checkbox"
              class="accent-(--ui-primary)"
            >
            motion
          </label>
          <label
            v-if="wide"
            class="flex cursor-pointer items-center gap-1.5"
          >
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
        <section
          class="space-y-2 border-t border-default pt-2"
          aria-label="My list"
        >
          <p
            v-if="imported"
            role="status"
            class="text-primary"
          >
            {{ imported }}
          </p>
          <button
            type="button"
            class="flex w-full cursor-pointer items-center justify-center gap-1.5 py-1.5 ring-1 disabled:cursor-default disabled:opacity-50"
            :class="choice === 'liked' ? 'bg-elevated text-highlighted ring-primary' : 'ring-default hover:ring-primary/60'"
            :disabled="!pool.length"
            title="One of them on each visit"
            @click="shuffle"
          >
            <UIcon
              name="i-lucide-shuffle"
              class="size-4"
            />
            {{ pool.length ? `shuffle my likes (${pool.length} on ${device}, ${colorMode.value})` : `nothing liked on ${device} in ${colorMode.value}` }}
          </button>
          <p
            v-if="!votes.length"
            class="text-muted"
          >
            Every thumb up or down is saved here.
          </p>
          <template v-else>
            <div class="flex gap-1">
              <button
                type="button"
                class="flex flex-1 cursor-pointer items-center justify-center gap-1.5 py-1.5 ring-1 ring-default hover:ring-primary/60"
                @click="copy(asText())"
              >
                <UIcon
                  :name="copied ? 'i-lucide-check' : 'i-lucide-copy'"
                  class="size-4"
                />
                {{ copied ? 'copied' : 'copy list' }}
              </button>
              <button
                v-if="canShare"
                type="button"
                class="flex flex-1 cursor-pointer items-center justify-center gap-1.5 py-1.5 ring-1 ring-default hover:ring-primary/60"
                @click="share"
              >
                <UIcon
                  name="i-lucide-share"
                  class="size-4"
                />
                share list
              </button>
            </div>
            <div
              v-for="group in groups"
              :key="group.device"
            >
              <h2 class="font-mono text-muted">
                {{ group.device }}
              </h2>
              <ul class="divide-y divide-default">
                <li
                  v-for="a in group.answers"
                  :key="a.texture"
                  class="flex items-center"
                >
                  <button
                    type="button"
                    class="min-w-0 flex-1 cursor-pointer px-1 py-1.5 text-left"
                    title="Show it"
                    @click="showAnswers(group.device, a.texture)"
                  >
                    <span
                      class="block"
                      :class="a.out ? 'text-dimmed line-through' : 'text-highlighted'"
                    >{{ textureName(a.texture) }}</span>
                    <span
                      v-for="line in a.lines"
                      :key="line"
                      class="block text-muted"
                    >{{ line }}</span>
                  </button>
                  <button
                    type="button"
                    class="grid size-9 shrink-0 cursor-pointer place-items-center text-muted hover:text-highlighted"
                    :aria-label="`Forget the answers about ${textureName(a.texture)}`"
                    title="Forget, to be asked again"
                    @click="forgetAnswers(group.device, a.texture)"
                  >
                    <UIcon
                      name="i-lucide-x"
                      class="size-4"
                    />
                  </button>
                </li>
                <li
                  v-for="v in group.combos"
                  :key="voteKey(v)"
                  class="flex items-center"
                  :class="comboKey(v) === comboId ? 'bg-elevated' : ''"
                >
                  <button
                    type="button"
                    class="flex min-w-0 flex-1 cursor-pointer items-start gap-2 px-1 py-1.5 text-left"
                    title="Show it again"
                    @click="show(v)"
                  >
                    <UIcon
                      :name="v.liked ? 'i-lucide-thumbs-up' : 'i-lucide-thumbs-down'"
                      class="mt-0.5 size-3.5 shrink-0"
                      :class="v.liked ? 'text-primary' : 'text-dimmed'"
                      :aria-label="v.liked ? 'liked' : 'disliked'"
                    />
                    <span>
                      <span class="block text-highlighted">{{ textureName(v.texture) }}</span>
                      <span class="block text-muted">{{ describeCombo(v) }}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    class="grid size-9 shrink-0 cursor-pointer place-items-center text-muted hover:text-highlighted"
                    :aria-label="`Remove ${textureName(v.texture)} from the list`"
                    @click="forget(v)"
                  >
                    <UIcon
                      name="i-lucide-x"
                      class="size-4"
                    />
                  </button>
                </li>
              </ul>
            </div>
          </template>
        </section>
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

/* PROTOTYPE: let the texture through the cards and placeholders, but not
   through what is in an article. */
html[data-lab-glass] main .bg-default:not(article *) {
  background-color: color-mix(in oklab, var(--ui-bg) 45%, transparent);
}

html[data-lab-glass] main .bg-elevated:not(article *) {
  background-color: color-mix(in oklab, var(--ui-bg-elevated) 45%, transparent);
}
</style>
