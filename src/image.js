import { t, uiError } from './i18n.js'
import { isJxl, MAX_BYTES } from './protocol.js'

// Cada trabajo usa un worker descartable para poder interrumpir el códec y liberar su memoria.
function codec() {
  const worker = new Worker(new URL('./jxl.worker.js', import.meta.url), { type: 'module' })
  return {
    run(message) {
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(uiError('El códec tardó demasiado. Probá con una imagen más pequeña.', 'The codec timed out. Try a smaller image.')), 30000)
        worker.onerror = () => {
          clearTimeout(timeout)
          reject(uiError('No se pudo iniciar el códec JPEG XL.', 'Could not start the JPEG XL codec.'))
        }
        worker.onmessage = ({ data }) => {
          clearTimeout(timeout)
          if (data.error) reject(message.pixels
            ? uiError('No se pudo codificar la imagen en JPEG XL.', 'Could not encode the image as JPEG XL.')
            : uiError('No se pudo mostrar la vista previa JPEG XL.', 'Could not display the JPEG XL preview.'))
          else resolve(data)
        }
        worker.postMessage(message)
      })
    },
    close() { worker.terminate() }
  }
}

export async function preview(bytes) {
  const job = codec()
  try { return await job.run({bytes}) }
  catch { return null }
  finally { job.close() }
}

export async function loadImage(file) {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    if (image.naturalWidth * image.naturalHeight > 50000000) throw new Error()
    return image
  } catch {
    throw uiError('Usá una imagen PNG, JPG o WebP de hasta 50 megapíxeles, o un archivo .jxl.', 'Use a PNG, JPG or WebP image up to 50 megapixels, or a .jxl file.')
  } finally { URL.revokeObjectURL(url) }
}

export function resize(image, maxSide, canvas = document.createElement('canvas')) {
  const width = image.naturalWidth || image.videoWidth
  const height = image.naturalHeight || image.videoHeight
  const scale = Math.min(1, maxSide / Math.max(width, height))
  const w = Math.max(1, Math.round(width * scale))
  const h = Math.max(1, Math.round(height * scale))
  if (canvas.width !== w) canvas.width = w
  if (canvas.height !== h) canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}

export function display(canvas, pixels) {
  canvas.hidden = !pixels
  if (!pixels) { canvas.width = 0; return }
  canvas.width = pixels.width
  canvas.height = pixels.height
  canvas.getContext('2d').putImageData(pixels, 0, 0)
}

export async function readSource(file, example = false) {
  if (!file.size || file.size > 32*1024*1024) throw uiError('Elegí un archivo no vacío de hasta 32 MiB.', 'Choose a non-empty file up to 32 MiB.')
  const raw = isJxl(new Uint8Array(await file.slice(0, 12).arrayBuffer()))
  const name = file.name.replace(/\.[^.]+$/, '').slice(0, 80) || t('imagen', 'image')
  if (raw) {
    if (file.size > MAX_BYTES) throw uiError('El límite para un JPEG XL es 8 MiB.', 'The size limit for a JPEG XL file is 8 MiB.')
    const bytes = new Uint8Array(await file.arrayBuffer())
    return { name, bytes, pixels: await preview(bytes) }
  }
  if (!example && !/^(image\/(jpeg|png|webp))$/.test(file.type) && !/\.(png|jpe?g|webp)$/i.test(file.name)) {
    throw uiError('Elegí un archivo JPEG XL, PNG, JPG o WebP.', 'Choose a JPEG XL, PNG, JPG or WebP file.')
  }
  return { name, image: await loadImage(file), example }
}

// En papel se conserva primero el encuadre de 640 px y se mide el JXL real.
// Para el ejemplo se parte de la misma versión equilibrada del MVP original.
async function fitForPaper(source, budget, job) {
  let side = 640
  let pixels = resize(source.image, side)
  let bytes = await job.run({ pixels, quality:70 })
  if (bytes.length <= budget) return { bytes, pixels: await job.run({ bytes }) }
  if (source.example) pixels = await job.run({ bytes })
  for (;;) {
    const trial = await job.run({ pixels, quality:16, effort:7 })
    if (trial.length <= budget) {
      let low = 16, high = 69
      bytes = trial
      while (low < high) {
        const quality = Math.ceil((low+high)/2)
        const candidate = await job.run({ pixels, quality, effort:7 })
        if (candidate.length <= budget) {
          low = quality
          bytes = candidate
        } else high = quality-1
      }
      return { bytes, pixels: await job.run({ bytes }) }
    }
    if (side <= 1) throw uiError('No se pudo ajustar la imagen al papel.', 'Could not fit the image in the print format.')
    side = Math.max(1,Math.floor(side * .93 * Math.sqrt(budget / trial.length)))
    pixels = resize(source.image, side)
  }
}

export async function convert(source, mode, budget) {
  if (source.bytes) return source
  const fit = mode === 'fit'
  let side = Math.min(fit ? 512 : Number(mode), Math.max(source.image.naturalWidth, source.image.naturalHeight))
  let quality = mode === '1280' ? 82 : mode === '320' ? 55 : fit ? 52 : 70
  const job = codec()
  try {
    if (fit && budget >= 7168) return await fitForPaper(source, budget, job)
    for (;;) {
      const pixels = resize(source.image, side)
      const bytes = await job.run({ pixels, quality })
      if (!fit || bytes.length <= budget) {
        const decoded = await job.run({ bytes })
        return { bytes, pixels: decoded }
      }
      if (side <= 1) throw uiError('No se pudo ajustar a un QR. Probá con el perfil de máxima capacidad.', 'Could not fit the image in one QR code. Try the Maximum profile.')
      // La tasa de compresión depende de la escena. Verificamos cada intento con bytes reales.
      side = Math.max(1, Math.floor(side * Math.min(.89, .96 * Math.sqrt(budget / bytes.length))))
      quality = Math.max(35, quality - 3)
    }
  } finally { job.close() }
}
