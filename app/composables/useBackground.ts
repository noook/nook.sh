import { scrolls, settledFor, strengths, type Device } from '~/utils/backgroundLooks'
import { textures } from '~/utils/backgroundTextures'

/** What the background looks like. SiteBackground draws it, and the devtools
 * change it on previews and in dev. Only for the browser. */
export const useBackground = createGlobalState(() => {
  const texture = ref<string>()
  const scroll = ref('pinned')
  const strength = ref(1)
  const calm = ref(false)
  const motion = ref(true)
  /** a phone shows little around the text, so the texture is drawn stronger */
  const bolder = ref(true)
  /** with no cursor to follow, a texture follows a point that drifts */
  const wander = ref(true)
  /** the texture shows through the cards */
  const glass = ref(false)
  const light = ref(false)

  const reducedMotion = usePreferredReducedMotion()
  const narrow = useMediaQuery('(max-width: 639px)')
  const wide = useMediaQuery('(min-width: 1024px)')
  const touch = useMediaQuery('(pointer: coarse)')
  // By the screen, not the window: turning a phone doesn't make it a tablet.
  const device: Device = !touch.value ? 'desktop' : Math.min(screen.width, screen.height) < 640 ? 'phone' : 'tablet'

  const current = computed(() => textures.find(t => t.id === texture.value))
  /** nothing about it changes when the pointer moves */
  const idle = computed(() => !current.value || current.value.inert || (current.value.light === 'all' && !light.value))

  const canSlide = CSS.supports('animation-timeline', 'scroll()')
  /** the scroll setting, as this texture and this browser can do it */
  const mode = computed(() => current.value?.screen || (scroll.value === 'slow' && !canSlide) ? 'pinned' : scroll.value)

  /** Shows a texture the way it was settled. */
  function dress(id: string, colorMode: string) {
    const look = settledFor(device, id, colorMode) ?? settledFor(device, id, 'dark')!
    strength.value = strengths.find(s => s.label === look.strength)!.value
    if (!textures.find(t => t.id === id)?.screen) scroll.value = look.scroll
    calm.value = look.calm
  }

  /** how far down the drawing the pointer is, per pixel scrolled */
  const rate = () => scrolls.find(s => s.value === mode.value)?.rate ?? 0

  return { texture, scroll, strength, calm, motion, bolder, wander, glass, light, reducedMotion, narrow, wide, touch, device, current, idle, canSlide, mode, rate, dress }
})
