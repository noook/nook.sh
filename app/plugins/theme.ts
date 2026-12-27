import { THEME_STORAGE_KEY } from '~/utils/theme'

export default defineNuxtPlugin({
  enforce: 'post',
  setup() {
    const appConfig = useAppConfig()

    // Lets CSS tell the themes apart.
    useHead({ htmlAttrs: { 'data-theme': () => appConfig.theme.preset } })

    if (import.meta.client) {
      // A preset that was removed since the last visit matches nothing,
      // which leaves the default in place.
      const stored = localStorage.getItem(THEME_STORAGE_KEY)
      const preset = appConfig.theme.presets.find(p => p.name === stored)
      if (preset) {
        appConfig.theme.preset = preset.name
        appConfig.theme.blackAsPrimary = preset.primary === 'black'
        appConfig.ui.colors.primary = preset.primary === 'black' ? 'zinc' : preset.primary
        appConfig.ui.colors.neutral = preset.neutral
      }
    }

    if (import.meta.server) {
      // Same thing before the first paint, on the server-rendered styles.
      // At the start of <body>, so the styles in <head> already exist.
      useHead({
        script: [{
          innerHTML: `
            (function () {
              var presets = ${JSON.stringify(appConfig.theme.presets)};
              var stored = localStorage.getItem('${THEME_STORAGE_KEY}');
              var preset = presets.find(function (p) { return p.name === stored });
              if (!preset) return;
              document.documentElement.dataset.theme = preset.name;
              var colors = document.querySelector('style#nuxt-ui-colors');
              var swap = function (css, type, from, to) {
                return css.replace(
                  new RegExp('(--ui-color-' + type + '-\\\\d{2,3}:\\\\s*var\\\\(--color-)' + from + '(-\\\\d{2,3}.*?\\\\))', 'g'),
                  '$1' + (to === 'neutral' ? 'old-neutral' : to) + '$2'
                );
              };
              var primary = preset.primary === 'black' ? 'zinc' : preset.primary;
              colors.innerHTML = swap(swap(colors.innerHTML, 'primary', '${appConfig.ui.colors.primary}', primary), 'neutral', '${appConfig.ui.colors.neutral}', preset.neutral);
              document.querySelector('style#nuxt-ui-black-as-primary').innerHTML = preset.primary === 'black' ? ':root { --ui-primary: black; } .dark { --ui-primary: white; }' : '';
            })();
          `.replace(/\s+/g, ' '),
          type: 'text/javascript',
          tagPosition: 'bodyOpen',
        }],
      })
    }
  },
})
