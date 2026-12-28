// PROTOTYPE: the likes and dislikes given in the background playground, the
// questions that lead through them, and the text they travel in from one device
// to another. Thrown away with it.
import { textures } from './backgroundTextures'

export const strengths = [{ label: 'faint', value: 0.6 }, { label: 'normal', value: 1 }, { label: 'strong', value: 1.8 }]
export const scrolls = [{ label: 'pinned', value: 'pinned', rate: 0 }, { label: 'slow', value: 'slow', rate: 0.35 }, { label: 'with page', value: 'page', rate: 1 }]
export const devices = ['phone', 'tablet', 'desktop'] as const
export type Device = typeof devices[number]

/** the on/off settings */
export const switches = {
  motion: 'motion',
  glass: 'see-through cards',
  bolder: 'bolder',
  wander: 'drifting touch',
  calm: 'calmer behind text',
  // Last, so that links made before it still read right.
  light: 'light around the cursor',
}
export type Switch = keyof typeof switches
const switchIds = Object.keys(switches) as Switch[]

/** What Neil settled on, 28 December. `light` only where it differs from dark,
 * and `null` where the texture is not wanted in light. Where two strengths or
 * two scrolls were fine on the phone, the one the desktop has. */
interface Settled { scroll: string, strength: string, calm: boolean }
type Look = Settled & { light?: Partial<Settled> | null }
const faintInLight = { light: { strength: 'faint' } }
const settled: Record<string, { desktop: Look, phone: Look }> = {
  hanji: {
    desktop: { scroll: 'page', strength: 'normal', calm: false },
    phone: { scroll: 'page', strength: 'normal', calm: false },
  },
  changsal: {
    desktop: { scroll: 'page', strength: 'normal', calm: false },
    phone: { scroll: 'page', strength: 'normal', calm: false, light: null },
  },
  corners: {
    desktop: { scroll: 'page', strength: 'normal', calm: true },
    phone: { scroll: 'page', strength: 'faint', calm: false, light: null },
  },
  truchet: {
    desktop: { scroll: 'pinned', strength: 'normal', calm: true, light: { strength: 'strong' } },
    phone: { scroll: 'pinned', strength: 'normal', calm: false, ...faintInLight },
  },
  maze: {
    desktop: { scroll: 'page', strength: 'faint', calm: false, light: { strength: 'normal', calm: true } },
    phone: { scroll: 'page', strength: 'faint', calm: false },
  },
  sansu: {
    desktop: { scroll: 'pinned', strength: 'normal', calm: true },
    phone: { scroll: 'pinned', strength: 'normal', calm: false, ...faintInLight },
  },
  baduk: {
    desktop: { scroll: 'slow', strength: 'normal', calm: true, light: { strength: 'strong' } },
    phone: { scroll: 'slow', strength: 'normal', calm: false, ...faintInLight },
  },
  life: {
    desktop: { scroll: 'slow', strength: 'normal', calm: true },
    phone: { scroll: 'slow', strength: 'faint', calm: false },
  },
  river: {
    desktop: { scroll: 'slow', strength: 'normal', calm: true },
    phone: { scroll: 'slow', strength: 'normal', calm: false, ...faintInLight },
  },
  maehwa: {
    desktop: { scroll: 'slow', strength: 'normal', calm: true, light: { strength: 'strong' } },
    phone: { scroll: 'slow', strength: 'normal', calm: false, ...faintInLight },
  },
}
/** Nothing where it is not wanted. A tablet goes by the desktop. */
export function settledFor(device: Device, texture: string, mode: string): Settled | undefined {
  const { light, ...dark } = settled[texture]![device === 'phone' ? 'phone' : 'desktop']
  if (mode !== 'light') return dark
  return light === null ? undefined : { ...dark, ...light }
}

/** what a guided vote answers; a no to `texture` rules it out altogether */
const questions = ['scroll', 'strength', 'calm', 'texture'] as const
export type Question = typeof questions[number]

/** everything that makes the background look the way it does */
export interface Combo {
  device: Device
  texture: string
  strength: string
  scroll: string
  theme: string
  mode: string
  on: Switch[]
}

export interface Vote extends Combo {
  liked: boolean
  /** left out when the combination was judged as a whole */
  about?: Question
}

export const comboKey = (c: Combo) => [c.device, c.texture, c.strength, c.scroll, c.theme, c.mode, ...c.on].join('-')
export const voteKey = (v: Vote) => `${comboKey(v)}/${v.about ?? ''}`

export const textureName = (id: string) => textures.find(t => t.id === id)?.name ?? id
const scrollName = (value: string) => scrolls.find(s => s.value === value)?.label ?? value

// --- Guided votes. Lists are newest first, so `find` gives the latest answer.

/** Scroll and the calmer middle are settled once, strength in dark and in light. */
export function sameAnswer(a: Vote, b: Vote) {
  if (!a.about || a.about !== b.about || a.device !== b.device || a.texture !== b.texture) return false
  if (a.about === 'scroll') return a.scroll === b.scroll
  if (a.about === 'strength') return a.strength === b.strength && a.mode === b.mode
  return true
}

const answersTo = (votes: Vote[], device: Device, texture: string, about: Question) =>
  votes.filter(v => v.device === device && v.texture === texture && v.about === about)

const likedScroll = (votes: Vote[], device: Device, texture: string) =>
  answersTo(votes, device, texture, 'scroll').find(v => v.liked)?.scroll

/** Undefined until asked. A no to it switched on is a yes to it switched off. */
function wantsCalm(votes: Vote[], device: Device, texture: string) {
  const answer = answersTo(votes, device, texture, 'calm')[0]
  return answer && answer.liked === answer.on.includes('calm')
}

export const isOut = (votes: Vote[], device: Device, texture: string) => answersTo(votes, device, texture, 'texture').length > 0

export interface Setting {
  device: Device
  mode: string
  /** the scroll settings this browser can do */
  scrolls: string[]
  /** whether there is room around the text for "calmer" to mean anything */
  calm: boolean
}

export interface Step {
  about: Question
  texture: string
  scroll: string
  strength: string
  calm: boolean
  at: number
  of: number
}

/** The next thing to ask about a texture, if anything is left. */
function openQuestion(votes: Vote[], setting: Setting, id: string): Step | undefined {
  const { device, mode } = setting
  if (isOut(votes, device, id)) return
  const step = { texture: id, scroll: 'pinned', strength: 'normal', calm: false }

  if (!textures.find(t => t.id === id)?.screen) {
    const asked = answersTo(votes, device, id, 'scroll')
    const next = setting.scrolls.find(s => !asked.some(v => v.scroll === s))
    if (next) return { ...step, about: 'scroll', scroll: next, at: asked.length + 1, of: setting.scrolls.length }
    const liked = likedScroll(votes, device, id)
    // No way of scrolling suits it: nothing else to ask.
    if (!liked) return
    step.scroll = liked
  }

  const asked = answersTo(votes, device, id, 'strength').filter(v => v.mode === mode)
  const next = ['normal', 'strong', 'faint'].find(s => !asked.some(v => v.strength === s))
  if (next) return { ...step, about: 'strength', strength: next, calm: wantsCalm(votes, device, id) ?? false, at: asked.length + 1, of: 3 }

  const strength = asked.find(v => v.liked)?.strength
  if (setting.calm && strength && wantsCalm(votes, device, id) === undefined) {
    return { ...step, about: 'calm', strength, calm: true, at: 1, of: 1 }
  }
}

/** Stays on the texture `from` while it has questions left, then goes round. */
export function nextStep(votes: Vote[], setting: Setting, from: string) {
  const start = Math.max(0, textures.findIndex(t => t.id === from))
  for (const t of [...textures.slice(start), ...textures.slice(0, start)]) {
    const step = openQuestion(votes, setting, t.id)
    if (step) return step
  }
}

export const texturesLeft = (votes: Vote[], setting: Setting) => textures.filter(t => openQuestion(votes, setting, t.id)).length

/** What was liked: as a whole, or put together from the answers. A mode in which
 * a texture was never judged goes by the other one. */
export function finalists(votes: Vote[], device: Device, mode: string): Combo[] {
  const looks = votes.filter(v => v.device === device && (!v.about || v.about === 'strength') && !isOut(votes, device, v.texture))
  const found = looks
    .filter(v => v.liked && (v.mode === mode || !looks.some(o => o.texture === v.texture && o.mode === mode)))
    .map(({ about, liked: _, ...combo }) => {
      if (!about) return combo
      const calm = wantsCalm(votes, device, combo.texture)
      return {
        ...combo,
        scroll: likedScroll(votes, device, combo.texture) ?? combo.scroll,
        on: switchIds.filter(s => s === 'calm' ? calm : combo.on.includes(s)),
      }
    })
  return [...new Map(found.map(c => [comboKey(c), c])).values()]
}

// --- Words

export function describeCombo(c: Combo) {
  return [
    c.strength,
    scrollName(c.scroll),
    c.on.includes('motion') ? undefined : 'still',
    ...c.on.map(s => switches[s]),
    `${c.theme} ${c.mode}`,
  ].filter(Boolean).join(', ')
}

const marked = (answers: Vote[], name: (v: Vote) => string) => answers.map(v => `${name(v)} ${v.liked ? '✓' : '✗'}`).reverse().join(', ')

function answerLines(votes: Vote[], device: Device, texture: string) {
  if (isOut(votes, device, texture)) return ['ruled out']
  const scroll = answersTo(votes, device, texture, 'scroll')
  const strength = answersTo(votes, device, texture, 'strength')
  const calm = wantsCalm(votes, device, texture)
  const latest = strength[0] ?? scroll[0]
  if (!latest) return []
  const others = latest.on.filter(s => s !== 'calm').map(s => switches[s])
  return [
    scroll.length && `scroll: ${marked(scroll, v => scrollName(v.scroll))}`,
    ...['dark', 'light'].map((mode) => {
      const inMode = strength.filter(v => v.mode === mode)
      return inMode.length && `${mode}: ${marked(inMode, v => v.strength)}`
    }),
    calm !== undefined && `calmer behind text: ${calm ? 'yes' : 'no'}`,
    `seen with: ${[...others, `${latest.theme} theme`].join(', ')}`,
  ].filter(line => typeof line === 'string')
}

/** Per device: what was answered about each texture, then whole combinations. */
export function groupVotes(votes: Vote[]) {
  return devices
    .map(device => ({
      device,
      answers: textures
        .map(t => ({ texture: t.id, out: isOut(votes, device, t.id), lines: answerLines(votes, device, t.id) }))
        .filter(a => a.lines.length),
      combos: votes.filter(v => v.device === device && !v.about).sort((a, b) => Number(b.liked) - Number(a.liked)),
    }))
    .filter(g => g.answers.length || g.combos.length)
}

export function votesAsText(votes: Vote[], origin: string) {
  return [
    'nook.sh backgrounds',
    ...groupVotes(votes).flatMap(({ device, answers, combos }) => [
      `## On ${device}`,
      ...answers.map(a => [textureName(a.texture), ...a.lines.map(line => `- ${line}`)].join('\n')),
      ...(combos.length ? [['Whole combinations', ...combos.map(v => `- ${v.liked ? '✓' : '✗'} ${textureName(v.texture)} (${describeCombo(v)})`)].join('\n')] : []),
    ]),
    `Open on another device to add this list to its own:\n${origin}/?lab=${encodeVotes(votes)}`,
  ].join('\n\n')
}

// --- In a link. A digit per field, or a full list would make it too long.

const modes = ['light', 'dark']
const digits = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ_~'

export const encodeVotes = (votes: Vote[]) => votes.map(v => [
  Number(v.liked),
  devices.indexOf(v.device),
  strengths.findIndex(s => s.label === v.strength),
  scrolls.findIndex(s => s.value === v.scroll),
  modes.indexOf(v.mode),
  v.about ? questions.indexOf(v.about) + 1 : 0,
  digits[switchIds.reduce((bits, s, i) => bits + (v.on.includes(s) ? 2 ** i : 0), 0)],
  v.texture,
  '-',
  v.theme,
].join('')).join('.')

/** Leaves out what it can't read: a cut link, a texture that is gone. */
export function decodeVotes(text: string): Vote[] {
  return text.split('.').flatMap((part) => {
    const [, liked, d, st, sc, m, q, bits, texture, theme] = /^([01])(\d)(\d)(\d)(\d)(\d)([\w~])([a-z]+)-(\w+)$/.exec(part) ?? []
    const device = devices[Number(d)]
    const strength = strengths[Number(st)]?.label
    const scroll = scrolls[Number(sc)]?.value
    const mode = modes[Number(m)]
    if (!device || !strength || !scroll || !mode || !theme || !textures.some(t => t.id === texture)) return []
    const about = questions[Number(q) - 1]
    const on = switchIds.filter((_, i) => digits.indexOf(bits!) & 2 ** i)
    return [{ liked: liked === '1', device, texture: texture!, strength, scroll, theme, mode, on, ...(about && { about }) }]
  })
}

/** `added` wins where both judge the same thing on the same device. */
export function mergeVotes(votes: Vote[], added: Vote[]) {
  const kept = votes.filter(v => !added.some(a => voteKey(a) === voteKey(v) || sameAnswer(a, v)))
  return [...added, ...kept]
}
