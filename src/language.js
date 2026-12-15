import { lang, t, setLanguage, onLanguageChange, languageFrom } from './i18n.js'
import { initStaticI18n } from './static-i18n.js'

function switchLanguage() {
  const next = t('en', 'es')
  const url = new URL(location.href)
  if (next === 'es') url.searchParams.delete('lang')
  else url.searchParams.set('lang', next)
  // Algunos navegadores no permiten cambiar la consulta de un archivo local.
  try {
    history.replaceState(history.state, '', url)
  } catch (error) {
    if (error.name !== 'SecurityError') throw error
  }
  setLanguage(next)
}

export function initLanguage() {
  const buttons = document.querySelectorAll('.language-toggle')
  const manifest = document.querySelector('link[rel=manifest]')
  function update() {
    document.documentElement.lang = lang()
    for (const button of buttons) {
      button.textContent = t('EN', 'ES')
      button.title = t('Cambiar a inglés', 'Switch to Spanish')
      button.setAttribute('aria-label', button.title)
    }
    if (manifest) manifest.href = t('./manifest.webmanifest', './manifest-en.webmanifest')
  }
  for (const button of buttons) button.addEventListener('click', switchLanguage)
  window.addEventListener('popstate', () => setLanguage(languageFrom(location.search)))
  update()
  onLanguageChange(update)
  initStaticI18n()
}
