import { locale, t } from './i18n.js'
import { HEADER } from './protocol.js'

const $ = id => document.getElementById(id)
const number = n => n.toLocaleString(locale(), { maximumFractionDigits: 2 })

export function showPaper(profile, bytes) {
  const active = Boolean(profile.paper)
  $('stage').classList.toggle('paper',active)
  $('sheet').classList.toggle('active', active && !$('send').hidden && !document.body.classList.contains('studio-open'))
  $('paperTools').hidden = !active
  $('quality').querySelector('option[value="fit"]').textContent = active
    ? t('Ajustar a 1 código', 'Fit to 1 code') : t('Ajustar a 1 QR', 'Fit to 1 QR')
  if (!active) return
  const mm = profile.paper*8*25.4/600
  $('measure').textContent = number(mm) + t(' mm de lado · 600 ppp', ' mm square · 600 dpi')
  $('capacity').textContent = number(bytes.length) + t(' de ', ' of ') + number(profile.capacity-HEADER) +
    t(' bytes · Formato propio de PhotoQr', ' bytes · Custom PhotoQr format')
  $('qrtitle').textContent = t('Impresión láser', 'Laser printing')
  $('total').textContent = t('1 símbolo', '1 symbol')
  $('printInfo').textContent = 'JPEG XL · ' + number(bytes.length) + ' bytes · ' + $('measure').textContent
  $('printCanvas').style.width = mm + 'mm'
}

addEventListener('beforeprint', () => {
  if (!$('sheet').classList.contains('active')) return
  const canvas = $('printCanvas')
  const original = $('qr')
  canvas.width = canvas.height = original.width
  canvas.getContext('2d').drawImage(original,0,0)
})
$('printAction').onclick = () => window.print()
