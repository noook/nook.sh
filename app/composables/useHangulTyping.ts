import { computed, onMounted, onUnmounted, ref } from 'vue'
import { BACKSPACE, KOREAN_ROWS, compose, type HangulKey } from '../utils/hangul'

const KEYS = new Map(KOREAN_ROWS.flat().map(key => [key.code, key]))

/** Typing state shared by the on-screen keys and the physical keyboard. */
export function useHangulTyping() {
  const strokes = ref<string[]>([])
  const composition = computed(() => compose(strokes.value))
  const blocks = computed(() => composition.value.blocks)
  /** The last syllable, unless a space follows it. */
  const current = computed(() => {
    const last = blocks.value.at(-1)
    return last && last.char !== ' ' ? last : undefined
  })
  /** Whether the next jamo can still change that syllable. */
  const composing = computed(() => composition.value.open.length > 0)

  // On screen, shift applies to the next jamo only. On a keyboard it is held.
  const stickyShift = ref(false)
  const heldShift = ref(false)
  const shifted = computed(() => stickyShift.value || heldShift.value)
  const held = ref<string>()

  const jamoOf = (key: HangulKey) => (shifted.value && key.shifted) || key.jamo

  function push(stroke: string) {
    strokes.value = [...strokes.value, stroke]
    stickyShift.value = false
  }

  // A demonstration types by itself until the visitor does anything, which
  // wipes it and starts from an empty block.
  let demo: ReturnType<typeof setTimeout>[] = []
  function takeOver() {
    if (!demo.length) return
    demo.forEach(clearTimeout)
    demo = []
    held.value = undefined
    strokes.value = []
  }
  /** Presses the keys one after the other, or shows the result at once if motion is unwanted. */
  function demonstrate(codes: string[]) {
    const keys = codes.map(code => KEYS.get(code)!)
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    demo = keys.flatMap((key, i) => {
      const at = still ? 0 : 600 + i * 700
      return [
        setTimeout(() => {
          push(key.jamo)
          if (!still) held.value = key.code
        }, at),
        setTimeout(() => held.value = undefined, still ? 0 : at + 450),
      ]
    })
  }

  const press = (key: HangulKey) => {
    takeOver()
    push(jamoOf(key))
  }
  const space = () => {
    takeOver()
    push(' ')
  }
  const remove = () => {
    takeOver()
    push(BACKSPACE)
  }
  const clear = () => {
    takeOver()
    strokes.value = []
  }
  const toggleShift = () => {
    takeOver()
    stickyShift.value = !stickyShift.value
  }

  function onKeydown(event: KeyboardEvent) {
    heldShift.value = event.shiftKey
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const target = event.target instanceof Element ? event.target : null
    if (target?.closest('input, textarea, select, [contenteditable], [role=dialog]')) return

    const key = KEYS.get(event.code)
    if (key) press(key)
    else if (event.code === 'Backspace') remove()
    // Space on a focused button or link keeps its usual meaning.
    else if (event.code === 'Space' && !target?.closest('button, a')) space()
    else return
    held.value = event.code
    event.preventDefault()
  }
  function onKeyup(event: KeyboardEvent) {
    heldShift.value = event.shiftKey
    held.value = undefined
  }
  function release() {
    heldShift.value = false
    held.value = undefined
  }

  onMounted(() => {
    window.addEventListener('keydown', onKeydown)
    window.addEventListener('keyup', onKeyup)
    window.addEventListener('blur', release)
  })
  onUnmounted(() => {
    demo.forEach(clearTimeout)
    window.removeEventListener('keydown', onKeydown)
    window.removeEventListener('keyup', onKeyup)
    window.removeEventListener('blur', release)
  })

  return { blocks, current, composing, shifted, held, jamoOf, press, space, remove, clear, toggleShift, demonstrate }
}
