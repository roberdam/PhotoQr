import { uiError } from './i18n.js'
// PhotoQr Papel 1. Un símbolo binario con cuatro localizadores y una malla de registro.
// Las posiciones usan el borde izquierdo/superior como origen, con centros en x+0,5.
import { HEADER, PAPER_SIZES } from './protocol.js'
import { rsEncode, rsDecode } from './rs.js'
import { samplePaper } from './optics.js'

const specs = PAPER_SIZES.map((payload, i) => ({
  payload, side: i ? 432 : 320, intervals: i ? 7 : 5, blocks: i ? 76 : 38
}))
const layouts = new Map()
function layout(spec) {
  const { side, intervals, blocks } = spec
  if (layouts.has(side)) return layouts.get(side)
  const cells = new Uint8Array(side * side)
  const reserved = new Uint8Array(cells.length)
  for (let j = 0; j <= intervals; j++) for (let i = 0; i <= intervals; i++) {
    const corner = !(i % intervals || j % intervals)
    const w = corner ? 12 : 8
    const h = corner ? 12 : 6
    for (let y = -h; y < h; y++) for (let x = -w; x < w; x++) {
      const index = (20 + j * 56 + y) * side + 20 + i * 56 + x
      reserved[index] = 1
      if (corner) {
        const radius = Math.hypot(x + .5, y + .5)
        cells[index] = radius < 2 || (radius >= 4 && radius < 6) || (radius >= 8 && radius < 10)
      } else {
        const d = Math.max(Math.abs(x + .5), Math.abs(y + .5))
        cells[index] = d < 2 || (d >= 4 && d < 5)
      }
    }
  }
  // Cada octeto ocupa un rectángulo 4 × 2. El siguiente viene de otro bloque.
  const offsets = []
  for (let y = 8; y < side - 8; y += 2) for (let x = 8; x < side - 8; x += 4) {
    const k = y * side + x
    if (!reserved[k]) offsets.push(k)
  }
  if (offsets.length < blocks * 255) throw uiError('La matriz no tiene suficientes celdas.', 'There are not enough cells in the grid.')
  let seed = 0x5b2389ad
  const mask = Uint8Array.from(offsets, () => {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return seed & 255
  })
  const result = { cells, offsets, mask }
  layouts.set(side, result)
  return result
}

export function laserMatrix(frame) {
  const payload = new DataView(frame.buffer, frame.byteOffset).getUint16(8)
  const spec = specs.find(s => s.payload === payload)
  if (!spec || frame.length > payload + HEADER) throw uiError('Capacidad de impresión inválida.', 'Invalid print capacity.')
  const { side, blocks } = spec
  const { cells: base, offsets, mask } = layout(spec)
  const cells = base.slice()
  const raw = new Uint8Array(blocks * 191)
  raw.set(frame)
  const code = new Uint8Array(offsets.length)
  for (let i = 0; i < blocks; i++) {
    const word = rsEncode(raw.subarray(i * 191, i * 191 + 191))
    for (let j = 0; j < 255; j++) code[i + j * blocks] = word[j]
  }
  for (let i = 0; i < offsets.length; i++) {
    const value = code[i] ^ mask[i]
    for (let b = 0; b < 8; b++) {
      cells[offsets[i] + (b < 4 ? 0 : side) + b % 4] = (value >> (7-b)) & 1
    }
  }
  return { side, cells }
}

function recover(grid, spec, rotation) {
  const { side, blocks, payload } = spec
  const { offsets, mask } = layout(spec)
  const word = new Uint8Array(255)
  const data = new Uint8Array(blocks * 191)
  for (let i = 0; i < blocks; i++) {
    for (let j = 0; j < 255; j++) {
      const p = i + j * blocks
      let v = 0
      for (let b = 0; b < 8; b++) {
        let pos = offsets[p] + (b < 4 ? 0 : side) + b % 4
        if (rotation & 1) pos = (pos % side) * side + side - 1 - Math.floor(pos / side)
        if (rotation & 2) pos = side * side - 1 - pos
        v = 2 * v + grid[pos]
      }
      word[j] = v ^ mask[p]
    }
    const decoded = rsDecode(word)
    data.set(decoded.data, i * 191)
    if (i === 0) {
      const h = new DataView(data.buffer)
      if (h.getUint32(0) !== 0x4a585131 || h.getUint16(8) !== payload) return null
    }
  }
  const header = new DataView(data.buffer)
  const remaining = header.getUint32(4) - payload * header.getUint16(10)
  if (remaining < 1) return null
  return data.slice(0, HEADER + Math.min(payload, remaining))
}

export function readLaser(pixels, pose) {
  for (const { spec, grid, corners } of samplePaper(pixels, specs)) {
    for (let rotation = 0; rotation < 4; rotation++) {
      try {
        const frame = recover(grid, spec, rotation)
        if (frame) {
          if (pose) {
            pose.side = spec.side
            pose.corners = corners.map((_,i)=>corners[(i+rotation)%4])
          }
          return frame
        }
      } catch {
        // Una orientación incorrecta da síndromes sin solución.
      }
    }
  }
  return null
}

// Tiras horizontales negras sin antialias. El original tiene 8 píxeles por celda.
export function drawLaser(canvas, frame) {
  const { side, cells } = laserMatrix(frame)
  canvas.width = canvas.height = side * 8
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.fillStyle = 'black'
  for (let y = 0; y < side; y++) {
    let start = 0
    for (let x = 0; x <= side; x++) {
      if (x === side || !cells[y*side+x]) {
        if (x > start) ctx.fillRect(start * 8, y * 8, (x-start) * 8, 8)
        start = x+1
      }
    }
  }
}
