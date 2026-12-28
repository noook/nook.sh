import colors from 'tailwindcss/colors'

/** What every page has in its head. The error page replaces app.vue, so both call it. */
export function useSiteHead() {
  const colorMode = useColorMode()
  const appConfig = useAppConfig()

  const color = computed(() => {
    if (colorMode.value === 'dark') return colors[appConfig.ui.colors.neutral as 'slate' | 'gray' | 'zinc' | 'neutral' | 'stone'][900]
    // `--paper` in main.css
    return appConfig.theme.preset === 'ink' ? '#f4f4f4' : '#f7f4ed'
  })
  const radius = computed(() => `:root { --ui-radius: ${appConfig.theme.radius}rem; }`)
  const blackAsPrimary = computed(() => appConfig.theme.blackAsPrimary ? `:root { --ui-primary: black; } .dark { --ui-primary: white; }` : ':root {}')

  useHead({
    meta: [
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      // No `key`: with one, the browser adds a second tag next to the server's.
      { name: 'theme-color', content: color },
    ],
    link: [
      // { rel: 'icon', type: 'image/svg+xml', href: '/icon.svg' },
    ],
    style: [
      { innerHTML: radius, id: 'nuxt-ui-radius', tagPriority: -2 },
      { innerHTML: blackAsPrimary, id: 'nuxt-ui-black-as-primary', tagPriority: -2 },
    ],
    htmlAttrs: {
      lang: 'en',
    },
  })

  // Site-wide OG/Twitter defaults - individual pages only need to set
  // ogTitle/ogDescription when they differ from the page <title>/description
  // (useSeoMeta falls back to title/description automatically otherwise).
  // og:site_name is what Discord/Slack/etc show above the link title -
  // without it the card looks anonymous/unbranded. Twitter card type must
  // be set explicitly too, it's not inferred from og:image alone.
  useSeoMeta({
    ogSiteName: 'Neil Richter',
    twitterCard: 'summary_large_image',
  })
}
