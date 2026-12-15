import { uiError } from './i18n.js'
// JXQ1, enteros big-endian. Cada QR transporta un único segmento en modo byte.
// [0..3] firma, [4..7] bytes del JXL, [8..9] capacidad útil, [10..11] índice
// desde cero, [12..43] SHA-256 del JXL, [44..47] CRC-32, [48..] datos.
export const HEADER = 48
export const MAX_BYTES = 8 * 1024 * 1024
const MAX_CAPACITY = 2953
// Los únicos dos tamaños no QR se reservan para las matrices de papel.
export const PAPER_SIZES = [7168, 14336]
const MAGIC = 0x4a585131 // JXQ1
const CONTAINER = [0, 0, 0, 12, 0x4a, 0x58, 0x4c, 32, 13, 10, 0x87, 10]

// Reconoce la firma. La validación de la imagen corresponde al códec JPEG XL.
export function isJxl(bytes) {
  return bytes instanceof Uint8Array && (
    (bytes[0] === 0xff && bytes[1] === 0x0a) ||
    CONTAINER.every((value, i) => bytes[i] === value)
  )
}

const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let i = 0; i < 8; i++) {
    value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0)
  }
  return value
})

// CRC-32/ISO-HDLC sobre la cabecera sin CRC y los datos del fragmento.
function checksum(frame) {
  let crc = 0xffffffff
  for (let i = 0; i < frame.length; i++) {
    if (i === 44) i = HEADER
    crc = (crc >>> 8) ^ crcTable[(crc ^ frame[i]) & 255]
  }
  return ~crc >>> 0
}

function hex(bytes) {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

async function digest(bytes) {
  if (!globalThis.crypto?.subtle) {
    throw uiError('Abrí la aplicación por HTTPS o en localhost para verificar SHA-256.', 'Open the app over HTTPS or on localhost to verify the SHA-256 hash.')
  }
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
}

function partCount(size, chunk) {
  if (size < 2 || size > MAX_BYTES) {
    throw uiError('Tamaño de archivo inválido. El límite es 8 MiB.', 'Invalid file size. The limit is 8 MiB.')
  }
  if (!Number.isInteger(chunk) || chunk < 1 || (chunk > MAX_CAPACITY - HEADER && !PAPER_SIZES.includes(chunk))) {
    throw uiError('Capacidad de QR inválida.', 'Invalid QR code capacity.')
  }
  const total = Math.ceil(size / chunk)
  if (PAPER_SIZES.includes(chunk) && total > 1) throw uiError('El archivo supera la capacidad de un símbolo de papel.', 'The file is too large for a single printed code.')
  if (total > 65535) throw uiError('El archivo requiere más de 65.535 códigos QR.', 'This file requires more than 65,535 QR codes.')
  return total
}

export async function packetize(bytes, capacity) {
  if (!isJxl(bytes)) throw uiError('Falta la firma JPEG XL.', 'Missing JPEG XL signature.')
  if (!Number.isInteger(capacity)) throw uiError('Capacidad de QR inválida.', 'Invalid QR code capacity.')
  const chunk = capacity - HEADER
  const total = partCount(bytes.length, chunk)
  const source = new Uint8Array(bytes)
  const sha = await digest(source)
  const frames = []
  for (let index = 0; index < total; index++) {
    const payload = source.subarray(index * chunk, (index + 1) * chunk)
    const frame = new Uint8Array(HEADER + payload.length)
    const view = new DataView(frame.buffer)
    view.setUint32(0, MAGIC)
    view.setUint32(4, source.length)
    view.setUint16(8, chunk)
    view.setUint16(10, index)
    frame.set(sha, 12)
    frame.set(payload, HEADER)
    view.setUint32(44, checksum(frame))
    frames.push(frame)
  }
  return { frames, hash: hex(sha) }
}

function parse(frame) {
  if (!(frame instanceof Uint8Array) || frame.length <= HEADER || frame.length > PAPER_SIZES[1] + HEADER ||
    (frame.length > MAX_CAPACITY && !PAPER_SIZES.includes(new DataView(frame.buffer, frame.byteOffset).getUint16(8)))) {
    throw uiError('Tamaño de QR inválido para JXQ1.', 'Invalid QR code size for JXQ1.')
  }
  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength)
  if (view.getUint32(0) !== MAGIC) throw uiError('Este QR no usa el formato JXQ1.', 'This QR code does not use the JXQ1 format.')
  if (view.getUint32(44) !== checksum(frame)) {
    throw uiError('QR dañado. Volvé a escanearlo.', 'Damaged QR code. Scan it again.')
  }
  const size = view.getUint32(4)
  const chunk = view.getUint16(8)
  const index = view.getUint16(10)
  const total = partCount(size, chunk)
  const payload = frame.subarray(HEADER)
  if (index >= total || payload.length !== Math.min(chunk, size - index * chunk)) {
    throw uiError('Índice o longitud de fragmento inválidos.', 'Invalid chunk number or length.')
  }
  return { size, chunk, index, total, hash: hex(frame.subarray(12, 44)), payload }
}

export class Collector {
  #session

  async add(frame) {
    const { size, chunk, index, total, hash, payload } = parse(frame)
    const session = this.#session ??= {
      hash, chunk, count: 0, received: new Uint8Array(total), data: new Uint8Array(size)
    }
    if (hash !== session.hash || chunk !== session.chunk || size !== session.data.length) {
      throw uiError('El QR pertenece a otra secuencia. Reiniciá para cambiar de serie.', 'This QR code belongs to a different sequence. Reset to switch sequences.')
    }
    const offset = index * chunk
    if (session.received[index]) {
      if (!payload.every((b, i) => b === session.data[offset + i])) {
        throw uiError('El QR contradice un fragmento ya recibido.', 'This QR code conflicts with a chunk already received.')
      }
      return { duplicate: true, index, count: session.count, total, size, hash }
    }
    session.data.set(payload, offset)
    session.received[index] = 1
    session.count++
    const result = { duplicate: false, index, count: session.count, total, size, hash }
    if (session.count === total) {
      try {
        if (hex(await digest(session.data)) !== hash) {
          throw uiError('Falló la verificación SHA-256. Volvé a leer la secuencia.', 'SHA-256 verification failed. Scan the sequence again.')
        }
        if (!isJxl(session.data)) throw uiError('El archivo recuperado no tiene firma JPEG XL.', 'The recovered file has no JPEG XL signature.')
        result.bytes = session.data.slice()
      } catch (error) {
        this.#session = undefined
        throw error
      }
    }
    return result
  }
}
