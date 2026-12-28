import type { ThemePreset } from './utils/theme'

// The themes offered by the footer swatches. `black` as primary means
// black in light mode and white in dark mode.
const presets: ThemePreset[] = [
  { name: 'nook', primary: 'indigo', neutral: 'slate' },
  { name: 'ink', primary: 'black', neutral: 'neutral' },
  { name: 'hanji', primary: 'orange', neutral: 'stone' },
  { name: 'celadon', primary: 'teal', neutral: 'zinc' },
]

// The line to change for another default. One with black as primary also
// needs `blackAsPrimary: true` below.
const fallback = presets.find(p => p.name === 'nook')!

export default defineAppConfig({
  theme: {
    radius: 0.125,
    blackAsPrimary: false,
    presets,
    preset: fallback.name,
  },
  ui: {
    colors: {
      primary: fallback.primary === 'black' ? 'zinc' : fallback.primary,
      neutral: fallback.neutral,
    },
    card: {
      variants: { variant: { outline: { root: 'bg-sheet' } } },
    },
    prose: {
      // Prose links draw their hover underline as a border-bottom, and the
      // default `rounded-xs` curls its ends. Square ends, like the logo.
      a: {
        // `nook-link` gets a resting underline in ink, see main.css.
        base: 'rounded-none nook-link',
      },
      // Inline `code` in @nuxt/ui's default theme uses a real 1px border,
      // which adds to the element's box height (20px text-sm line-height +
      // 4px py-0.5 padding + 2px border = 26px) and makes any prose line
      // containing inline code taller than a plain-text line (24px, from
      // Tailwind's text-base/leading-normal). That mismatch is what causes
      // the visible line-height jump between paragraphs with and without
      // inline code on blog posts.
      // Swapping the border for an inset ring (box-shadow) keeps the same
      // visual outline without adding to layout height: 20px + 4px = 24px,
      // exactly matching the surrounding paragraph's line-height.
      code: {
        variants: {
          color: {
            neutral: 'border-0 ring ring-inset ring-muted text-highlighted bg-muted',
          },
        },
      },
    },
  },
  socials: [
    {
      label: 'GitHub',
      icon: 'mdi:github',
      url: 'https://github.com/noook',
    },
    {
      label: 'Bluesky',
      icon: 'carbon:logo-bluesky',
      url: 'https://bsky.app/profile/nook.sh',
    },
    {
      label: 'Instagram',
      icon: 'mdi:instagram',
      url: 'https://www.instagram.com/neil_rcht/',
    },
    {
      label: 'LinkedIn',
      icon: 'mdi:linkedin',
      url: 'https://www.linkedin.com/in/neilrichter/',
    },
    {
      label: 'Twitter / X',
      icon: 'mdi:twitter',
      url: 'https://twitter.com/_nooooook',
    },
    {
      label: 'Spotify',
      icon: 'mdi:spotify',
      url: 'https://open.spotify.com/user/frumyk',
    },
  ],
})
