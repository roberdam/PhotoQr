import assert from 'node:assert/strict'
import test from 'node:test'
import { laserMatrix, readLaser } from '../src/laser.js'
import { packetize, Collector } from '../src/protocol.js'

// Se prueba la capacidad de transporte con datos de alta entropía y firma
// JPEG XL. No son imágenes comprimidas ni requieren el códec.
function payload(length) {
  let seed = 20261214
  const bytes = Uint8Array.from({ length }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed >>> 24
  })
  bytes.set([0xff, 0x0a])
  return bytes
}

// Desenfoque binomial 3 × 3, σ ≈ 0,71 píxeles, aplicado a la luminancia.
function blur(gray, width, height) {
  const out = gray.slice()
  for (let y = 1; y < height - 1; y++) {
    for (let i = y * width + 1; i < (y + 1) * width - 1; i++) {
      out[i] = (gray[i - width - 1] + 2 * gray[i - width] + gray[i - width + 1] +
        2 * gray[i - 1] + 4 * gray[i] + 2 * gray[i + 1] +
        gray[i + width - 1] + 2 * gray[i + width] + gray[i + width + 1] + 8) >> 4
    }
  }
  return out
}

// Renderizador independiente de la PWA. El escenario de papel proyecta el
// símbolo sobre un trapecio cuya base superior es el 94 % de la inferior.
// El fondo extra y la iluminación dispareja evitan asumir un recorte exacto.
function capture({ cells, side }, scenario) {
  const size = side * 4
  const paper = scenario === 'papel'
  const left = paper ? 82 : 0, top = paper ? 48 : 0
  const width = size + 2 * left, height = size + 2 * top
  let gray = new Uint8Array(width * height)
  for (let y = 0; y < height; y++) {
    const v = (y + .5 - top) / size
    const scale = paper ? .94 + .06 * v : 1
    const sy = Math.floor(side * v / scale)
    for (let x = 0; x < width; x++) {
      const u = (x + .5 - left) / size
      const sx = Math.floor(side * (.5 + (u - .5) / scale))
      let ink = false
      if (sx >= 0 && sy >= 0 && sx < side && sy < side) {
        ink = scenario === 'giro'
          ? cells[(side - 1 - sx) * side + sy]
          : cells[sy * side + sx]
        if (scenario === 'mancha' &&
            Math.abs(sx - Math.floor(side * .42)) <= 3 &&
            Math.abs(sy - Math.floor(side * .61)) <= 3) ink = true
      }
      const light = .8 + .2 * x / width
      gray[y * width + x] = paper ? (ink ? 40 : 247) * light : ink ? 0 : 255
    }
  }
  if (paper) gray = blur(gray, width, height)
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < gray.length; i++) {
    data[4 * i] = data[4 * i + 1] = data[4 * i + 2] = gray[i]
    data[4 * i + 3] = 255
  }
  return { data, width, height }
}

for (const [size, capacity, side] of [[7168, 7216, 320], [14336, 14384, 432]]) {
  for (const [scenario, description] of [
    ['limpio', 'a cuatro píxeles por celda'],
    ['giro', 'con un giro de 90°'],
    ['papel', 'con perspectiva, luz irregular y desenfoque simulados'],
    ['mancha', 'con una mancha negra de 7 × 7 celdas'],
  ]) {
    test('un símbolo láser recupera ' + size + ' bytes ' + description, async () => {
      const original = payload(size)
      const { frames, hash } = await packetize(original, capacity)
      assert.equal(frames.length, 1)
      assert.equal(frames[0].length, capacity)
      const matrix = laserMatrix(frames[0])
      assert.equal(matrix.side, side)
      assert.ok(matrix.cells instanceof Uint8Array)
      assert.equal(matrix.cells.length, side ** 2)
      assert.ok(matrix.cells.every(c => c === 0 || c === 1))
      for (let i = 0; i < side; i++) {
        const row = matrix.cells.subarray(i * side, (i + 1) * side)
        if (i < 8 || i >= side - 8) assert.ok(!row.some(Boolean))
        else assert.ok(!row.slice(0, 8).some(Boolean) && !row.slice(-8).some(Boolean))
      }
      const frame = readLaser(capture(matrix, scenario))
      assert.ok(frame instanceof Uint8Array, 'No se reconoció el símbolo')
      assert.deepEqual(frame, frames[0])
      const result = await new Collector().add(frame)
      assert.equal(result.count, 1)
      assert.equal(result.total, 1)
      assert.equal(result.hash, hash)
      assert.deepEqual(result.bytes, original)
    })
  }
}

test('el lector láser descarta una página en blanco', () => {
  const width = 1280, height = 1280
  const data = new Uint8ClampedArray(width * height * 4).fill(255)
  assert.equal(readLaser({ data, width, height }), null)
})

test('rechaza desbordes sin fragmentar el símbolo de papel', async () => {
  for (const size of [7168,14336]) {
    await assert.rejects(packetize(payload(size+1),size+48), /supera la capacidad/)
  }
})
