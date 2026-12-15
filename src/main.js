import {
  createIcons, createElement, Upload, Download, Image, QrCode, Maximize, CircleHelp, MonitorDown,
  FileImage, ChevronDown, Info, SkipBack, SkipForward, Play, Pause, ScanLine, ScanEye, ScanQrCode,
  Camera, RotateCcw, CircleCheck, LockKeyhole, Printer, X, Images, Volume2, Settings2, ImagePlus, SwitchCamera, Grid3x3, GalleryHorizontalEnd, FolderOpen, SlidersHorizontal, Sun
} from 'lucide'
import { startStudio } from './instant.js'
import './instant.css'
import { zipSync } from 'fflate'
import { HEADER, packetize, Collector } from './protocol.js'
import { readSource, convert, display } from './image.js'
import { drawQR, readQR, png, profiles, save } from './qr.js'
import { showPaper } from './paper-view.js'
import { receiver } from './receiver.js'
import { locale, onLanguageChange, t, translateError, uiError } from './i18n.js'
import { initLanguage } from './language.js'

initLanguage()
createIcons({icons: {
  Upload, Download, Image, QrCode, Maximize, CircleHelp, MonitorDown, FileImage, ChevronDown,
  Info, SkipBack, SkipForward, Play, Printer, ScanLine, ScanEye, ScanQrCode, Camera, RotateCcw,
  CircleCheck, LockKeyhole, X, Images, Volume2, Settings2, ImagePlus, SwitchCamera, Grid3x3, GalleryHorizontalEnd, FolderOpen, SlidersHorizontal, Sun
}})
const $ = id => document.getElementById(id)
const pretty = n => n.toLocaleString(locale(), { maximumFractionDigits: 1 })
const describe = (size, pixels) => (pixels ? pixels.width + ' × ' + pixels.height + ' px  ·  ' : '') +
  (size < 1024 ? size + ' B' : pretty(size / 1024) + ' KiB')
const nameOf = source => source.example ? t('Atardecer', 'Sunset') : source.name
let notice, updateTaskText
function message(value) {
  notice = value
  $('notice').textContent = typeof value === 'function' ? value() : value ? translateError(value) : ''
  $('notice').hidden = !value
}

let sending = true, current, part = 0, timer, busy = false, batch = 0
const BATCH = 250
const reader = receiver({ message, describe, runTask })
function describeMode() {
  const paper = current?.profile.paper
  $('title').textContent = !sending ? t('Código a imagen', 'Code to image')
    : paper ? t('Imagen a papel', 'Image to paper') : t('Imagen a QR', 'Image to QR')
  document.title = 'PhotoQr · ' + $('title').textContent
  $('lead').textContent = !sending
    ? t('Usá la cámara o cargá una foto para recuperar el JPEG XL.', 'Use the camera or load a photo to recover the JPEG XL file.')
    : paper
      ? t('Guardá un JPEG XL en un solo símbolo para imprimir al 100 %.', 'Store a JPEG XL file in a single symbol and print it at 100% scale.')
      : t('Convertí una imagen en códigos QR para recuperarla como JPEG XL.', 'Turn an image into QR codes and recover it as a JPEG XL file.')
}
function mode(isSender) {
  if (sending === isSender) return
  message('')
  sending = isSender
  $('sheet').classList.toggle('active', Boolean(sending && current?.profile.paper))
  stop()
  reader.stop()
  describeMode()
  $('send').hidden = !sending
  $('receive').hidden = sending
  $('generate').setAttribute('aria-pressed', sending)
  $('scan').setAttribute('aria-pressed', !sending)
}
$('generate').onclick = () => mode(true)
$('scan').onclick = () => mode(false)

function playerLabel() {
  const label = timer ? t('Pausar', 'Pause') : t('Reproducir', 'Play')
  $('play').dataset.playing = Boolean(timer)
  $('play').title = label
  $('play').setAttribute('aria-label', label)
}
function stop() {
  clearInterval(timer)
  timer = null
  $('play').replaceChildren(createElement(Play))
  playerLabel()
}
function play() {
  if (timer) return stop()
  if (busy || !current || current.frames.length <= 1) return
  $('play').replaceChildren(createElement(Pause))
  timer = setInterval(() => render(part + 1), Number($('speed').value))
  playerLabel()
}
function render(index) {
  const { frames, profile } = current
  part = (index + frames.length) % frames.length
  $('counter').textContent = (part + 1) + ' / ' + frames.length
  $('position').max = frames.length
  $('position').value = part + 1
  $('position').style.setProperty('--ratio', 100 * part / Math.max(1, frames.length - 1) + '%')
  return drawQR($('qr'), frames[part], profile)
}
$('play').onclick = play
$('next').onclick = () => { stop(); render(part + 1) }
$('previous').onclick = () => { stop(); render(part - 1) }
$('position').oninput = e => { stop(); render(Number(e.target.value) - 1) }
$('speed').onchange = () => { if (timer) { stop(); play() } }
document.addEventListener('visibilitychange', () => { if (document.hidden) stop() })
$('expand').onclick = () => {
  $('large').append($('stage'))
  $('large').showModal()
}
$('large').onclose = () => $('output').insertBefore($('stage'), $('output').querySelector('.actions'))
$('help').onclick = () => { stop(); $('about').showModal() }
document.querySelectorAll('.close').forEach(b => b.onclick = () => b.closest('dialog').close())
document.addEventListener('keydown', event => {
  if (document.body.classList.contains('studio-open') || !sending || busy || !current || event.target.matches('input,select') || $('about').open || $('task').open) return
  if (event.key === 'ArrowLeft') $('previous').click()
  if (event.key === 'ArrowRight') $('next').click()
})
function lock(value) {
  busy = value
  $('output').classList.toggle('busy', value)
  $('working').hidden = !value
  $('upload').disabled = value
  for (const id of ['quality','profile','downloadJxl','expand','next','play','previous','position','download','verify','printAction']) {
    $(id).disabled = value || !current
  }
  if (current?.source.bytes) $('quality').disabled = true
}

function downloadLabel() {
  const { frames } = current
  const batches = Math.ceil(frames.length / BATCH)
  $('downloadLabel').textContent = frames.length === 1 ? t('Descargar PNG', 'Download PNG') :
    batches > 1 ? 'ZIP ' + (batch + 1) + t(' de ', ' of ') + batches : t('Descargar ZIP', 'Download ZIP')
}
function describeOutput() {
  if (!current) {
    $('pictureNote').textContent = t('Elegí una imagen para comenzar.', 'Choose an image to get started.')
    $('details').textContent = t('Sin archivo', 'No file')
    return
  }
  const { source, profile, bytes, pixels, frames } = current
  $('filename').textContent = nameOf(source) + '.jxl'
  $('details').textContent = describe(bytes.length, pixels)
  $('pictureNote').textContent = t('JPEG XL sin vista previa · Se conservan los bytes originales.', 'JPEG XL preview unavailable · Original bytes preserved.')
  if (!profile.paper) {
    const capacity = pretty(profile.capacity - HEADER)
    const level = profile.level === 'M' ? t('media', 'medium') : t('baja', 'low')
    $('capacity').textContent = t(
      'Hasta ' + capacity + ' bytes por QR con corrección ' + level + '.',
      'Up to ' + capacity + ' bytes per QR code with ' + level + ' error correction.'
    )
    $('total').textContent = pretty(frames.length) + (frames.length > 1 ? t(' códigos', ' codes') : t(' código', ' code'))
    $('qrtitle').textContent = frames.length > 1 ? t('Secuencia QR', 'QR sequence') : t('Código QR', 'QR code')
  }
  showPaper(profile, bytes)
  downloadLabel()
}
async function generate(file, example = false) {
  if (busy || (!file && !current)) return
  lock(true)
  stop()
  message('')
  try {
    const source = file ? await readSource(file, example) : current.source
    let key = $('profile').value
    if (key === 'laser7' && source.bytes?.length > 7168 && source.bytes.length <= 14336) {
      key = 'laser14'
      message(() => t('El JXL original supera 7 KiB. Se seleccionó Láser de 14 KiB para conservarlo íntegro.',
        'The original JXL file exceeds 7 KiB. PhotoQr selected the 14 KiB laser format to keep the file intact.'))
    }
    const preset = profiles[key]
    const mode = source.bytes ? 'raw' : preset.paper && (file || key !== current?.key) ? 'fit'
      : $('quality').value === 'raw' ? '640' : $('quality').value
    const useful = preset.capacity - HEADER
    const { bytes, pixels } = !file && current.mode === mode && mode !== 'fit'
      ? current : await convert(source, mode, useful)
    if (preset.paper && bytes.length > useful) {
      throw source.bytes
        ? uiError('El JXL supera 14 KiB. Para conservarlo sin cambios elegí una secuencia QR y volvé a cargarlo.',
          'The JXL file exceeds 14 KiB. To keep it intact, select a QR sequence and load the file again.')
        : uiError('La imagen supera el espacio disponible. Elegí «Ajustar a 1 código» u otro perfil.',
          'The image is too large. Choose “Fit to 1 code” or a different profile.')
    }
    const { frames, hash } = await packetize(bytes, preset.capacity)
    // Un símbolo aislado usa la versión mínima que conserva el nivel de corrección.
    const profile = frames.length === 1 ? { ...preset, version: undefined } : preset
    current = { source, mode, key, profile, bytes, pixels, frames, hash }
    batch = 0
    await render(0)
    $('profile').value = key
    $('quality').value = mode
    $('example').hidden = !source.example
    $('pictureNote').hidden = Boolean(pixels)
    display($('preview'), pixels)
    $('total').hidden = false
    $('player').hidden = $('position').hidden = frames.length === 1
    $('one').hidden = frames.length > 1 || Boolean(profile.paper)
    describeOutput()
    if (sending && !document.body.classList.contains('studio-open')) describeMode()
    if (frames.length > BATCH) message(() => t(
      'Esta imagen requiere ' + pretty(frames.length) + ' códigos. Podés descargarlos en lotes de 250 o elegir un perfil más denso.',
      'This image needs ' + pretty(frames.length) + ' codes. Download them in batches of 250 or choose a denser profile.'
    ))
  } catch (e) {
    message(e)
    if (current) {
      $('profile').value = current.key
      $('quality').value = current.mode
    } else describeOutput()
  } finally { lock(false) }
}

$('upload').onclick = () => $('file').click()
$('file').onchange = e => {
  const file = e.target.files[0]
  e.target.value = ''
  if (file) generate(file)
}
$('quality').onchange = $('profile').onchange = () => generate()
$('downloadJxl').onclick = () => save(current.bytes, nameOf(current.source) + '.jxl', 'image/jxl')
for (const zone of [$('source'), $('reader')]) {
  zone.ondragover = e => { e.preventDefault(); zone.classList.add('drop') }
  zone.ondragleave = e => { if (!zone.contains(e.relatedTarget)) zone.classList.remove('drop') }
  zone.ondrop = e => {
    e.preventDefault()
    zone.classList.remove('drop')
    const files = [...e.dataTransfer.files]
    if (!files.length) return
    if (sending) generate(files[0])
    else reader.importFiles(files)
  }
}

async function runTask(title, job) {
  stop()
  message('')
  const dialog = $('task')
  let progress = () => t('Preparando…', 'Preparing…')
  updateTaskText = () => {
    $('taskName').textContent = title()
    $('taskCount').textContent = progress()
  }
  updateTaskText()
  $('taskProgress').value = 0
  dialog.showModal()
  let cancelled = false
  const cancel = () => { cancelled = true }
  $('cancel').onclick = cancel
  dialog.oncancel = e => { e.preventDefault(); cancel() }
  try {
    await job(async (done, total, text) => {
      $('taskProgress').value = done / total
      progress = text || (() => pretty(done) + t(' de ', ' of ') + pretty(total))
      $('taskCount').textContent = progress()
      await new Promise(resolve => setTimeout(resolve, 0))
      if (cancelled) throw new DOMException(t('Cancelado', 'Cancelled'), 'AbortError')
    })
  } catch (e) {
    if (e.name !== 'AbortError') message(e)
  } finally {
    dialog.close()
    updateTaskText = null
  }
}
$('download').onclick = async () => {
  const { frames, source, profile } = current
  if (frames.length === 1) return save(await png($('qr')), nameOf(source) + (profile.paper ? '-laser.png' : '-qr.png'))
  await runTask(() => t('Preparando ZIP', 'Preparing ZIP'), async update => {
    const files = Object.create(null)
    const canvas = document.createElement('canvas')
    const start = batch * BATCH, end = Math.min(start + BATCH, frames.length)
    for (let i = start; i < end; i++) {
      await update(i - start, end - start)
      await drawQR(canvas, frames[i], profile)
      const name = 'qr-' + String(i + 1).padStart(5, '0') + '.png'
      files[name] = new Uint8Array(await (await png(canvas)).arrayBuffer())
    }
    await update(end - start, end - start)
    const suffix = frames.length > BATCH ? '-' + (batch + 1) : ''
    save(zipSync(files, { level: 0 }), nameOf(source) + '-qr' + suffix + '.zip', 'application/zip')
    batch = (batch + 1) % Math.ceil(frames.length / BATCH)
    downloadLabel()
  })
}
$('verify').onclick = () => runTask(() => t('Comprobando lectura', 'Testing scan'), async update => {
  const { frames, profile, hash } = current
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const collector = new Collector()
  let result
  for (let i = 0; i < frames.length; i++) {
    await update(i, frames.length)
    await drawQR(canvas, frames[i], profile)
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const [frame] = await readQR(pixels)
    if (!frame) throw uiError('No se pudo leer el QR ' + (i+1) + '.', 'Could not read QR code ' + (i+1) + '.')
    result = await collector.add(frame)
  }
  if (!result?.bytes || result.hash !== hash) throw uiError('No se pudo verificar el archivo.', 'Could not verify the file.')
  await update(frames.length, frames.length)
  mode(false)
  await reader.show(result)
  $('result').scrollIntoView({ block:'nearest' })
})

function offlineReady() {
  $('offline').hidden = false
  $('cacheNote').textContent = t('Lista para usar sin conexión. Las fotos se procesan en este dispositivo.',
    'Ready to use offline. Photos are processed on this device.')
}
if (import.meta.env.PROD && location.protocol !== 'file:' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(() => { offlineReady(); onLanguageChange(offlineReady) })
    .catch(() => { $('offline').hidden = true })
}
addEventListener('beforeinstallprompt', event => {
  event.preventDefault()
  $('install').hidden = $('installApp').hidden = false
  $('install').onclick = $('installApp').onclick = async () => {
    $('install').hidden = $('installApp').hidden = true
    await event.prompt()
  }
})
const selectedPaper = new URLSearchParams(location.search).get('papel')
if (['7','14'].includes(selectedPaper)) $('profile').value = 'laser' + selectedPaper
let loadedTools = false
onLanguageChange(() => {
  if (!document.body.classList.contains('studio-open')) describeMode()
  if (current || (loadedTools && !busy)) describeOutput()
  playerLabel()
  if (notice) message(notice)
  updateTaskText?.()
})
startStudio({
  home() { stop();reader.stop() },
  tools() {
    describeMode()
    $('sheet').classList.toggle('active', Boolean(sending && current?.profile.paper))
    if (loadedTools) return
    loadedTools = true
    lock(true)
    fetch('./lago.svg').then(r => r.blob())
      .then(blob => {
        lock(false)
        return generate(new File([blob], 'Atardecer.svg', { type:'image/svg+xml' }), true)
      })
      .catch(() => {
        lock(false)
        describeOutput()
        message(() => t('No se pudo abrir el ejemplo. Cargá una imagen.', 'Could not open the sample. Please load an image.'))
      })
  }
})
