// La URL determina el idioma inicial, incluso sin conexión. No se guarda en el dispositivo.
export function languageFrom(search) {
  return new URLSearchParams(search).get('lang')?.toLowerCase() === 'en' ? 'en' : 'es'
}
let current = languageFrom(globalThis.location?.search)
const listeners = new Set()

export const lang = () => current
export const locale = () => current === 'en' ? 'en-US' : 'es-PY'
export const t = (es, en) => current === 'en' ? en : es

export function onLanguageChange(callback) {
  listeners.add(callback)
  return () => listeners.delete(callback)
}

export function setLanguage(next) {
  if (next === current || !['es', 'en'].includes(next)) return
  current = next
  for (const callback of listeners) callback(current)
}

// Conservar ambos textos permite cambiar de idioma mientras un aviso sigue visible.
export function uiError(es, en) {
  return Object.assign(new Error(es), { es, en })
}

export function translateError(error) {
  if (error?.es && error.en) return t(error.es, error.en)
  return error?.message ?? String(error ?? '')
}
