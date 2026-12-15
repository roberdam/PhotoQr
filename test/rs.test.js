import assert from 'node:assert/strict'
import test from 'node:test'
import ReferenceEncoder from 'qrcode/lib/core/reed-solomon-encoder.js'
import { rsEncode, rsDecode } from '../src/rs.js'

// Secuencia reproducible para datos, posiciones e intensidad de los errores.
function random(seed) {
  return limit => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor(seed * limit / 0x100000000)
  }
}

test('RS(255,191) coincide con la paridad QR y conserva el prefijo de datos', () => {
  const ref = new ReferenceEncoder(64)
  const next = random(12345)
  const examples = [
    new Uint8Array(191), new Uint8Array(191).fill(255),
    Uint8Array.from({ length: 191 }, (_, i) => i),
    ...Array.from({ length: 20 }, () => Uint8Array.from({ length: 191 }, () => next(256)))
  ]
  for (const data of examples) {
    const original = data.slice()
    const block = rsEncode(data)
    assert.deepEqual(data, original)
    assert.equal(block.length, 255)
    assert.deepEqual(block.slice(0,191), data)
    assert.deepEqual(block.slice(191), ref.encode(data))
    assert.deepEqual(rsDecode(block), { data, corrected: 0 })
  }
})

test('corrige entre 1 y 32 errores de ubicación desconocida, sin modificar el bloque', () => {
  const next = random(65)
  for (let count = 1; count <= 32; count++) {
    for (let run = 0; run < 8; run++) {
      const data = Uint8Array.from({ length: 191 }, () => next(256))
      const block = rsEncode(data)
      const damaged = new Set()
      while (damaged.size < count) damaged.add(next(255))
      for (const index of damaged) block[index] ^= 1 + next(255)
      const original = block.slice()
      assert.deepEqual(rsDecode(block), { data, corrected: count })
      assert.deepEqual(block, original)
    }
  }
})

test('corrige ráfagas en bordes de datos o paridad incluso cuando el primer síndrome es cero', () => {
  const data = new Uint8Array(191)
  for (const first of [0, 159, 175, 191, 223, 248]) {
    const block = rsEncode(data)
    for (let i = 0; i < 32; i++) block[(first + i) % 255] ^= 255
    assert.deepEqual(rsDecode(block), { data, corrected: 32 })
  }
})

test('rechaza estas tramas con corrupción excesiva y entradas de longitud o tipo incorrecto', () => {
  for (const count of [33, 34, 40, 64, 100]) {
    const block = new Uint8Array(255)
    block.fill(0x37, 0, count)
    assert.throws(() => rsDecode(block), /corregir/)
  }
  assert.throws(() => rsEncode(new Uint8Array(192)), /191 bytes/)
  assert.throws(() => rsEncode(Array(191)), /191 bytes/)
  assert.throws(() => rsDecode(new Uint8Array(254)), /255 bytes/)
  assert.throws(() => rsDecode(Array(255)), /255 bytes/)
})
