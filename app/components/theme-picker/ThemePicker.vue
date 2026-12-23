<script setup lang="ts">
import { THEME_STORAGE_KEY, type ThemePreset } from '~/utils/theme'

const appConfig = useAppConfig()
// The stored choice is only known in the browser: mark it after hydration.
const mounted = useMounted()
const current = computed(() => mounted.value ? appConfig.theme.preset : undefined)

function select(preset: ThemePreset) {
  appConfig.theme.preset = preset.name
  appConfig.theme.blackAsPrimary = preset.primary === 'black'
  appConfig.ui.colors.primary = preset.primary === 'black' ? 'zinc' : preset.primary
  appConfig.ui.colors.neutral = preset.neutral
  window.localStorage.setItem(THEME_STORAGE_KEY, preset.name)
}

// Nuxt UI takes the name `neutral` for its own token, Tailwind's gray of
// that name is `old-neutral` here.
const shade = (color: string, step: number) => `var(--color-${color === 'neutral' ? 'old-neutral' : color}-${step})`

function swatch(preset: ThemePreset) {
  const black = preset.primary === 'black'
  return {
    '--light': black ? 'black' : shade(preset.primary, 500),
    '--dark': black ? 'white' : shade(preset.primary, 400),
    '--side': shade(preset.neutral, 300),
    '--side-dark': shade(preset.neutral, 700),
  }
}
</script>

<template>
  <div
    role="group"
    aria-label="Theme"
    class="flex items-center"
  >
    <button
      v-for="preset in appConfig.theme.presets"
      :key="preset.name"
      type="button"
      :aria-label="preset.name"
      :title="preset.name"
      :aria-pressed="current === preset.name"
      class="group grid size-9 cursor-pointer place-items-center"
      @click="select(preset)"
    >
      <span
        class="size-5 bg-[linear-gradient(135deg,var(--light)_62%,var(--side)_62%)] outline-offset-2 outline-(--ui-text-highlighted) group-hover:outline group-aria-pressed:outline-2 group-aria-pressed:outline-solid dark:bg-[linear-gradient(135deg,var(--dark)_62%,var(--side-dark)_62%)]"
        :style="swatch(preset)"
      />
    </button>
    <span class="ml-1.5 min-w-14 text-highlighted">{{ current }}</span>
  </div>
</template>
