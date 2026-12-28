// How each background texture is shown: how it scrolls, how strong it is, and
// whether it gets fainter behind the text.

export type Device = 'phone' | 'tablet' | 'desktop'

export const strengths = [{ label: 'faint', value: 0.6 }, { label: 'normal', value: 1 }, { label: 'strong', value: 1.8 }]
export const scrolls = [{ label: 'pinned', value: 'pinned', rate: 0 }, { label: 'slow', value: 'slow', rate: 0.35 }, { label: 'with page', value: 'page', rate: 1 }]

/** What Neil settled on, 28 December. `light` only where it differs from dark,
 * and `null` where the texture is not wanted in light. Where two strengths or
 * two scrolls were fine on the phone, the one the desktop has. */
export interface Settled {
  scroll: string
  strength: string
  calm: boolean
  /** brightens around the cursor */
  lit?: boolean
}
type Look = Settled & { light?: Partial<Settled> | null }
const faintInLight = { light: { strength: 'faint' } }
const settled: Record<string, { desktop: Look, phone: Look }> = {
  hanji: {
    desktop: { scroll: 'page', strength: 'normal', calm: false },
    phone: { scroll: 'page', strength: 'normal', calm: false, ...faintInLight },
  },
  changsal: {
    desktop: { scroll: 'page', strength: 'normal', calm: false },
    phone: { scroll: 'page', strength: 'normal', calm: false, light: null },
  },
  corners: {
    desktop: { scroll: 'page', strength: 'normal', calm: true, lit: true },
    phone: { scroll: 'page', strength: 'normal', calm: true, lit: true, light: null },
  },
  truchet: {
    desktop: { scroll: 'pinned', strength: 'normal', calm: true, light: { strength: 'strong' } },
    phone: { scroll: 'pinned', strength: 'normal', calm: true, ...faintInLight },
  },
  maze: {
    desktop: { scroll: 'page', strength: 'faint', calm: false, light: { strength: 'normal', calm: true } },
    phone: { scroll: 'page', strength: 'faint', calm: false, light: { calm: true } },
  },
  sansu: {
    desktop: { scroll: 'pinned', strength: 'normal', calm: true },
    phone: { scroll: 'pinned', strength: 'normal', calm: true, ...faintInLight },
  },
  baduk: {
    desktop: { scroll: 'slow', strength: 'normal', calm: true, light: { strength: 'strong' } },
    phone: { scroll: 'slow', strength: 'normal', calm: true, ...faintInLight },
  },
  life: {
    desktop: { scroll: 'slow', strength: 'normal', calm: true, lit: true },
    phone: { scroll: 'slow', strength: 'normal', calm: true, lit: true, ...faintInLight },
  },
  river: {
    desktop: { scroll: 'slow', strength: 'normal', calm: true },
    phone: { scroll: 'slow', strength: 'normal', calm: true, ...faintInLight },
  },
  maehwa: {
    desktop: { scroll: 'slow', strength: 'normal', calm: true, light: { strength: 'strong' } },
    phone: { scroll: 'slow', strength: 'normal', calm: true, ...faintInLight },
  },
}
/** Nothing where it is not wanted. A tablet goes by the desktop. */
export function settledFor(device: Device, texture: string, mode: string): Settled | undefined {
  const { light, ...dark } = settled[texture]![device === 'phone' ? 'phone' : 'desktop']
  if (mode !== 'light') return dark
  return light === null ? undefined : { ...dark, ...light }
}

/** The textures wanted on this kind of device, in this colour mode. */
export const settledTextures = (device: Device, mode: string) => Object.keys(settled).filter(id => settledFor(device, id, mode))
