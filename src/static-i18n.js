import { onLanguageChange, t } from './i18n.js'

// El HTML inicial contiene el español y las traducciones en atributos data-en*.
// Cambiamos solo el nodo de texto directo para conservar iconos, botones y contadores.
export function initStaticI18n() {
  const entries = []
  for (const element of document.querySelectorAll('[data-en]')) {
    const node = Array.from(element.childNodes).find(n => n.nodeType === Node.TEXT_NODE && n.data.trim())
    if (!node) continue
    const es = node.data
    const en = es.replace(es.trim(), () => element.dataset.en)
    entries.push({ node, es, en })
  }

  for (const name of ['aria-label', 'title', 'alt', 'content', 'download']) {
    const key = 'data-en-' + (name === 'aria-label' ? 'label' : name)
    for (const element of document.querySelectorAll('[' + key + ']')) {
      const node = element.getAttributeNode(name)
      if (node) entries.push({ node, es: node.value, en: element.getAttribute(key) })
    }
  }

  function render() {
    for (const { node, es, en } of entries) {
      // Los textos que cambian durante una toma o lectura se traducen en su propia vista.
      if (node.nodeValue !== es && node.nodeValue !== en) continue
      const next = t(es, en)
      if (node.nodeValue !== next) node.nodeValue = next
    }
  }
  render()
  onLanguageChange(render)
}
