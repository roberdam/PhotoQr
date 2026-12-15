import { convert, loadImage, preview, resize } from './image.js'
import { Collector, HEADER, isJxl, packetize } from './protocol.js'
import { drawQR, png, profiles, readQR } from './qr.js'
import { uiError } from './i18n.js'

const capacity = key => profiles[key].capacity - HEADER
const multiple = () => uiError(
  'Este QR es parte de una secuencia. Abrí Herramientas para leer todas las partes.',
  'This QR code is part of a sequence. Open Tools to read all the parts.'
)

// Alternativa para navegadores sin CanvasRenderingContext2D.filter.
// El orden de las operaciones es el mismo que el de los filtros del visor.
function applyFilm(ctx, side, filter) {
  const image = ctx.getImageData(0, 0, side, side)
  const pixels = image.data
  for (const [, op, value, unit] of filter.matchAll(/([a-z]+)\(([\d.]+)(%?)\)/g)) {
    const a = Number(value) / (unit ? 100 : 1)
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2]
      if (op === 'sepia') {
        pixels[i] = r * (1 - a) + a * (.393 * r + .769 * g + .189 * b)
        pixels[i + 1] = g * (1 - a) + a * (.349 * r + .686 * g + .168 * b)
        pixels[i + 2] = b * (1 - a) + a * (.272 * r + .534 * g + .131 * b)
      } else if (op === 'saturate' || op === 'grayscale') {
        const amount = op === 'grayscale' ? a : 1 - a
        const gray = .2126 * r + .7152 * g + .0722 * b
        for (let c = i; c < i + 3; c++) pixels[c] += (gray - pixels[c]) * amount
      } else if (op === 'contrast' || op === 'brightness') {
        const offset = op === 'contrast' ? 127.5 * (1 - a) : 0
        for (let c = i; c < i + 3; c++) pixels[c] = pixels[c] * a + offset
      }
    }
  }
  ctx.putImageData(image, 0, 0)
}

// El recorte se toma antes del primer await para congelar el fotograma del disparo.
// Las guías del visor y el borde de la copia nunca forman parte de la imagen.
function capture(source, key, { mirror = false, filter = 'none', zoom = 1 }) {
  const w = source.videoWidth ?? source.naturalWidth ?? source.width
  const h = source.videoHeight ?? source.naturalHeight ?? source.height
  if (!w || !h || source.readyState < 2) throw uiError(
    'Esperá a que la imagen esté visible y volvé a disparar.',
    'Wait for the image to appear, then press the shutter again.'
  )
  const crop = Math.min(w, h) / Math.max(1, Number(zoom) || 1)
  const side = Math.max(1, Math.min(Math.round(crop), key === 'dense' ? 512 : 640))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = side
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  if (mirror) ctx.setTransform(-1, 0, 0, 1, side, 0)
  if ('filter' in ctx) ctx.filter = filter
  ctx.drawImage(source, (w - crop) / 2, (h - crop) / 2, crop, crop, 0, 0, side, side)
  if (filter !== 'none' && !('filter' in ctx)) applyFilm(ctx, side, filter)
  return canvas
}

async function render(frame, key) {
  const code = document.createElement('canvas')
  code.getContext('2d', { willReadFrequently: true })
  if (key === 'dense') {
    // El generador estándar usa 6 px por celda. Alineamos los 3 perfiles a 8 px por celda.
    const source = document.createElement('canvas')
    await drawQR(source, frame, profiles.dense)
    code.width = code.height = (17 + profiles.dense.version * 4 + 8) * 8
    const ctx = code.getContext('2d')
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(source, 0, 0, code.width, code.height)
  } else {
    await drawQR(code, frame, profiles[key])
  }
  return code
}

export async function scan(pixels, pose) {
  const frames = await readQR(pixels, Boolean(pose), pose)
  if (!frames.length) throw uiError(
    'No pude leer el código. Enfocá de frente las cuatro esquinas con buena luz.',
    'Couldn’t read the code. Face it straight on and keep all four corners in view in good light.'
  )
  if (frames.length > 1) throw uiError(
    'Encuadrá un solo código. Para una secuencia, abrí Herramientas.',
    'Frame one code at a time. To read a sequence, open Tools.'
  )
  const frame = frames[0]
  if (frame.length <= HEADER || new DataView(frame.buffer, frame.byteOffset).getUint32(0) !== 0x4a585131) {
    throw uiError('Este código no contiene una foto de PhotoQr.', 'This code doesn’t contain a PhotoQr photo.')
  }
  const { bytes, hash } = await new Collector().add(frame)
  if (!bytes) throw multiple()
  const chunk = new DataView(frame.buffer, frame.byteOffset).getUint16(8)
  const key = chunk === capacity('laser7') ? 'laser7' : chunk === capacity('laser14') ? 'laser14' : 'dense'
  return { bytes, hash, key, frame }
}

function result({ bytes, hash, key }, pixels, code) {
  if (!pixels) throw uiError('No pude revelar la imagen JPEG XL. Probá con otro archivo.', 'Couldn’t develop the JPEG XL image. Try another file.')
  const mm = Number((code.width * 25.4 / 600).toFixed(2))
  return { bytes, pixels, hash, key, code, mm }
}

async function printAndVerify({ bytes, pixels }, key, onStage = () => {}) {
  onStage('printing')
  const { frames, hash } = await packetize(bytes, profiles[key].capacity)
  if (frames.length !== 1) throw multiple()
  const code = await render(frames[0], key)
  onStage('verifying')
  const proof = await scan(code.getContext('2d').getImageData(0, 0, code.width, code.height))
  if (proof.hash !== hash || proof.key !== key) throw uiError(
    'No pude verificar la foto impresa. Volvé a disparar.',
    'Couldn’t verify the print. Press the shutter again.'
  )
  // Los píxeles son la decodificación del JXL cuyo SHA-256 acabamos de comprobar.
  return result(proof, pixels, code)
}

export async function expose(source, key, options = {}) {
  if (!['laser7', 'laser14', 'dense'].includes(key)) throw uiError('Elegí un formato de impresión.', 'Choose a print format.')
  const shot = capture(source, key, options)
  options.onStage?.('encoding')
  // convert() trabaja con el tamaño natural de una imagen. El PNG intermedio es local y sin pérdida.
  const image = await loadImage(await png(shot))
  const photo = await convert({ image }, 'fit', capacity(key))
  return printAndVerify(photo, key, options.onStage)
}

export async function develop(pixels) {
  const proof = await scan(pixels)
  const image = await preview(proof.bytes)
  return result(proof, image, await render(proof.frame, proof.key))
}

export async function developFile(file, originalFormat) {
  if (!file?.size || file.size > 32 * 1024 * 1024) throw uiError('Elegí una imagen de hasta 32 MiB.', 'Choose an image up to 32 MiB.')
  if (isJxl(new Uint8Array(await file.slice(0, 12).arrayBuffer()))) {
    if (file.size > capacity('laser14')) throw uiError(
      'El JPEG XL supera 14 KiB. Abrí Herramientas para crear una secuencia.',
      'The JPEG XL file exceeds 14 KiB. Open Tools to create a sequence.'
    )
    const key = originalFormat || (file.size <= capacity('laser7') ? 'laser7' : 'laser14')
    const bytes = new Uint8Array(await file.arrayBuffer())
    const pixels = await preview(bytes)
    if (!pixels) throw uiError('El archivo JPEG XL no se pudo decodificar.', 'Couldn’t decode the JPEG XL file.')
    return printAndVerify({ bytes, pixels }, key)
  }
  // Conservar el encuadre completo y la orientación de la foto, incluidas las cuatro dianas.
  return develop(resize(await loadImage(file), 3600))
}
