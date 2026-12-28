// PROTOTYPE: the likes and dislikes given in the background playground, and the
// text they travel in from one device to another. Thrown away with it.
import { textures } from './backgroundTextures'

export const strengths = [{ label: 'faint', value: 0.6 }, { label: 'normal', value: 1 }, { label: 'strong', value: 1.8 }]
export const scrolls = [{ label: 'pinned', value: 'pinned', rate: 0 }, { label: 'slow', value: 'slow', rate: 0.35 }, { label: 'with page', value: 'page', rate: 1 }]
export const devices = ['phone', 'tablet', 'desktop'] as const

/** the on/off settings, in the order they are written */
export const switches = {
  motion: 'motion',
  glass: 'see-through cards',
  bolder: 'bolder',
  wander: 'drifting light',
  calm: 'calmer behind text',
}
export type Switch = keyof typeof switches

/** everything that makes the background look the way it does */
export interface Combo {
  device: typeof devices[number]
  texture: string
  strength: string
  scroll: string
  theme: string
  mode: string
  on: Switch[]
}

export interface Vote extends Combo {
  liked: boolean
}

// No part contains a dash or a dot, so a list fits in a link as it is.
export const comboKey = (c: Combo) => [c.device, c.texture, c.strength, c.scroll, c.theme, c.mode, ...c.on].join('-')

export const encodeVotes = (votes: Vote[]) => votes.map(v => `${v.liked ? 'yes' : 'no'}-${comboKey(v)}`).join('.')

/** Leaves out what it can't read: a cut link, a texture that is gone. */
export function decodeVotes(text: string): Vote[] {
  return text.split('.').flatMap((part) => {
    const [liked, device, texture, strength, scroll, theme, mode, ...on] = part.split('-')
    const known = (liked === 'yes' || liked === 'no')
      && devices.some(d => d === device)
      && textures.some(t => t.id === texture)
      && strengths.some(s => s.label === strength)
      && scrolls.some(s => s.value === scroll)
      && theme && (mode === 'light' || mode === 'dark')
    if (!known) return []
    return [{
      liked: liked === 'yes',
      device: device as Combo['device'],
      texture: texture!,
      strength: strength!,
      scroll: scroll!,
      theme,
      mode,
      on: (Object.keys(switches) as Switch[]).filter(s => on.includes(s)),
    }]
  })
}

/** `added` wins where both judge the same combination on the same device. */
export function mergeVotes(votes: Vote[], added: Vote[]) {
  const merged = new Map([...votes, ...added].map(v => [comboKey(v), v]))
  return [...merged.values()]
}

export const textureName = (id: string) => textures.find(t => t.id === id)?.name ?? id

export function describeCombo(c: Combo) {
  return [
    c.strength,
    scrolls.find(s => s.value === c.scroll)?.label,
    c.on.includes('motion') ? undefined : 'still',
    ...c.on.map(s => switches[s]),
    `${c.theme} ${c.mode}`,
  ].filter(Boolean).join(', ')
}

/** Per device, likes first. */
export function groupVotes(votes: Vote[]) {
  return devices
    .map(device => ({
      device,
      votes: votes.filter(v => v.device === device).sort((a, b) => Number(b.liked) - Number(a.liked)),
    }))
    .filter(g => g.votes.length)
}

export function votesAsText(votes: Vote[], origin: string) {
  const groups = groupVotes(votes).map(({ device, votes }) => [
    `On ${device}:`,
    ...votes.map(v => `${v.liked ? 'LIKE' : 'DISLIKE'} ${textureName(v.texture)} (${describeCombo(v)})`),
  ].join('\n'))
  return [
    'nook.sh backgrounds',
    ...groups,
    `Open on another device to add this list to its own:\n${origin}/?lab=${encodeVotes(votes)}`,
  ].join('\n\n')
}
