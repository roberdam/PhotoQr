import { unzipSync } from 'fflate'
import { Collector } from './protocol.js'
import { loadImage, resize, preview, display } from './image.js'
import { readQR, save } from './qr.js'
import { locale, onLanguageChange, t, uiError } from './i18n.js'

const $ = id => document.getElementById(id)

async function* images(file) {
  if (file.size > 64 * 1024 * 1024) throw uiError('El límite es 64 MiB por archivo de QR.', 'Each QR file must be 64 MiB or smaller.')
  if (!/\.zip$/i.test(file.name)) {
    yield file
    return
  }
  let expanded = 0
  function filter(entry) {
    if (!/\.png$/i.test(entry.name)) return false
    if (entry.compression !== 0 || entry.size !== entry.originalSize) {
      throw uiError('Usá el ZIP original de PhotoQr o cargá los PNG por separado.',
        'Use the original PhotoQr ZIP or load the PNG files separately.')
    }
    expanded += entry.originalSize
    if (entry.originalSize > 1024 * 1024 || expanded > 64 * 1024 * 1024) {
      throw uiError('El archivo ZIP supera el tamaño admitido.', 'The ZIP file exceeds the size limit.')
    }
    return true
  }
  let entries
  try {
    entries = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter })
  } catch (error) {
    if (error.es) throw error
    throw uiError('No se pudo abrir el ZIP. Usá el archivo original de PhotoQr o cargá los PNG por separado.',
      'Could not open the ZIP. Use the original PhotoQr file or load the PNG files separately.')
  }
  for (const data of Object.values(entries)) yield new Blob([data], { type: 'image/png' })
}

export function receiver({ message, describe, runTask }) {
  let stream, timer, session, cameraId = 0
  const video = $('video')
  const cameraCanvas = document.createElement('canvas')
  function cameraLabel() {
    $('cameraText').textContent = stream ? t('Detener cámara', 'Stop camera') : t('Abrir cámara', 'Open camera')
  }
  function describeScan() {
    const { result, indices, previewSize } = session
    const { count = 0, total, index } = result || {}
    const percent = total ? Math.floor(100 * count / total) : 0
    $('percent').textContent = percent + t(' %', '%')
    if (!result) {
      $('received').textContent = t('Códigos leídos', 'Codes scanned')
      $('liveCount').textContent = t('Buscando código…', 'Looking for a code…')
      $('resultNote').textContent = t('Esperando el primer código QR', 'Waiting for the first QR code')
      $('scanNote').textContent = t('El orden de lectura no importa. Los repetidos se ignoran.',
        'Scan in any order. Duplicates are ignored.')
      return
    }
    $('received').textContent = count.toLocaleString(locale()) + t(' de ', ' of ') + total.toLocaleString(locale()) +
      (total === 1 ? t(' código', ' code') : t(' códigos', ' codes'))
    $('liveCount').textContent = count + ' / ' + total + ' QR'
    if (result.bytes) {
      $('receivedDetails').textContent = describe(result.size, previewSize)
      $('resultNote').textContent = previewSize === undefined
        ? t('Decodificando JPEG XL…', 'Decoding JPEG XL…')
        : t('Archivo recuperado sin vista previa disponible.', 'File recovered. No preview available.')
      return
    }
    $('resultNote').textContent = t('Recibiendo imagen…', 'Receiving image…')
    let note = t('Último QR leído · ', 'Last QR code scanned · ') + (index + 1)
    if (total - count <= 8) {
      const missing = []
      for (let i=0; i<total; i++) if (!indices.has(i)) missing.push(i+1)
      note = (missing.length === 1 ? t('Falta el QR ', 'Missing QR code ') : t('Faltan los QR ', 'Missing QR codes ')) +
        missing.join(', ') + '.'
    }
    $('scanNote').textContent = note
  }
  onLanguageChange(() => { cameraLabel(); describeScan() })
  function stop() {
    cameraId++
    clearTimeout(timer)
    stream?.getTracks().forEach(track => track.stop())
    stream = null
    video.srcObject = null
    video.hidden = true
    cameraCanvas.width = 0
    $('liveCount').hidden = true
    $('cameraHint').hidden = Boolean(session?.bytes)
    $('doneHint').hidden = !session?.bytes
    cameraLabel()
    $('camera').disabled = Boolean(session?.bytes)
  }
  function reset() {
    session = { collector: new Collector(), indices: new Set() }
    stop()
    message('')
    display($('recovered'), null)
    $('placeholder').hidden = false
    $('scanNote').hidden = false
    $('success').hidden = true
    $('save').disabled = true
    $('import').disabled = false
    $('progress').value = 0
    describeScan()
  }
  async function complete(state, result) {
    state.bytes = result.bytes
    state.result = result
    stop()
    $('import').disabled = true
    $('save').disabled = false
    $('scanNote').hidden = true
    $('success').hidden = false
    $('success').title = 'SHA-256 ' + result.hash
    describeScan()
    const pixels = await preview(result.bytes)
    if (session !== state) return
    state.previewSize = pixels ? { width: pixels.width, height: pixels.height } : null
    $('placeholder').hidden = Boolean(pixels)
    describeScan()
    display($('recovered'), pixels)
  }
  async function add(state, bytes) {
    if (state !== session || state.bytes) return
    const result = await state.collector.add(bytes)
    if (state !== session || result.duplicate) return
    message('')
    state.indices.add(result.index)
    $('progress').value = result.count / result.total
    if (result.bytes) return complete(state,result)
    state.result = result
    describeScan()
  }
  async function tick(id) {
    if (cameraId !== id || !stream) return
    try {
      if (video.readyState >= 2) {
        const frames = await readQR(resize(video, 3240, cameraCanvas), true)
        if (id !== cameraId) return
        if (frames[0]) {
          await add(session, frames[0])
          if (session.bytes && !$('receive').hidden) $('result').scrollIntoView({ block: 'nearest' })
        }
      }
    } catch (error) {
      if (id === cameraId) message(error)
    }
    if (id === cameraId) timer = setTimeout(() => tick(id), 105)
  }
  async function camera() {
    if (stream) return stop()
    if (!navigator.mediaDevices?.getUserMedia) {
      return message(() => t('La cámara requiere HTTPS o localhost y permiso del navegador. También podés cargar los QR.',
        'The camera needs HTTPS or localhost and browser permission. You can also load QR codes from files.'))
    }
    const id = ++cameraId
    message('')
    $('camera').disabled = true
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } }, audio:false
      })
      if (cameraId !== id) { media.getTracks().forEach(t => t.stop()); return }
      stream = media
      video.srcObject = stream
      video.hidden = false
      $('liveCount').hidden = false
      $('cameraHint').hidden = true
      await video.play()
      if (cameraId !== id) return
      cameraLabel()
      $('camera').disabled = false
      tick(id)
    } catch {
      if (cameraId !== id) return
      stop()
      message(() => t('No se pudo abrir la cámara. Revisá los permisos o cargá las imágenes de los QR.',
        'Could not open the camera. Check your permissions or load images of the QR codes.'))
    }
  }
  async function importFiles(files) {
    if (!files.length || session.bytes) return
    stop()
    const state = session
    await runTask(() => t('Leyendo archivos', 'Reading files'), async update => {
      let i = 0, found = 0, lastError
      for (const file of files) {
        for await (const image of images(file)) {
          await update(i, files.length, () => t('Leídos · ', 'Scanned · ') + state.indices.size.toLocaleString(locale()))
          try {
            const pixels = resize(await loadImage(image), 3600)
            const frames = await readQR(pixels)
            if (!frames.length) throw uiError('No pude leer el código. Para papel, acercate y fotografiá de frente las cuatro esquinas con buena luz.',
              'Could not read the code. For printed codes, move closer and take a well-lit photo straight on, with all four corners visible.')
            for (const frame of frames) {
              await add(state,frame)
              found++
              if (state.bytes) return
            }
          } catch (error) {
            lastError = error
          }
        }
        i++
      }
      if (lastError) message(lastError)
      else if (!found) message(() => t('El ZIP no contiene QR en formato PNG.', 'The ZIP contains no PNG images of QR codes.'))
    })
  }
  $('camera').onclick = camera
  $('reset').onclick = $('again').onclick = reset
  $('import').onclick = () => $('photos').click()
  $('photos').onchange = event => {
    const files = [...event.target.files]
    event.target.value = ''
    importFiles(files)
  }
  $('save').onclick = () => save(session.bytes, t('imagen-', 'image-') + session.result.hash.slice(0,10) + '.jxl', 'image/jxl')
  addEventListener('pagehide', stop)
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop() })
  reset()
  return { stop, importFiles, async show(result) {
    reset()
    $('progress').value = 1
    await complete(session, result)
  } }
}
