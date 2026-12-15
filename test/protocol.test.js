import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { crc32 } from 'node:zlib'
import { Collector, HEADER, MAX_BYTES, isJxl, packetize } from '../src/protocol.js'

// Datos sintéticos con firma válida para aislar el transporte del códec.
function sample(size) {
  const bytes = Uint8Array.from({ length: size }, (_, i) => (i * 17) % 256)
  bytes.set([0xff, 0x0a])
  return bytes
}

const container = Uint8Array.of(0, 0, 0, 12, 74, 88, 76, 32, 13, 10, 135, 10)
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const crc = frame => crc32(frame.subarray(48), crc32(frame.subarray(0, 44)))

// Simula un emisor que genera una cabecera inconsistente con CRC correcto.
function change(frame, edit) {
  const copy = Buffer.from(frame)
  edit(copy)
  copy.writeUInt32BE(crc(copy), 44)
  return copy
}

test('reconoce las firmas cruda y de contenedor completas', async () => {
  assert.ok(isJxl(sample(2)))
  assert.ok(isJxl(container))
  assert.ok(!isJxl(container.subarray(0, 11)))
  assert.ok(!isJxl(Uint8Array.of(0xff)))
  assert.ok(!isJxl(null))
  await assert.rejects(packetize(Uint8Array.of(0xff, 0xd8), 666), /firma/)
  const { frames } = await packetize(container, 666)
  assert.deepEqual((await new Collector().add(frames[0])).bytes, container)
})

test('JXQ1 usa 48 bytes big-endian, SHA-256 y CRC-32 interoperables', async () => {
  const bytes = sample(619)
  const { frames, hash } = await packetize(bytes, 666)
  assert.equal(HEADER, 48)
  assert.equal(hash, sha(bytes))
  assert.deepEqual(frames.map(f => f.length), [666, 49])
  for (const [index, frame] of frames.entries()) {
    const buf = Buffer.from(frame)
    assert.equal(buf.toString('ascii', 0, 4), 'JXQ1')
    assert.equal(buf.readUInt32BE(4), 619)
    assert.equal(buf.readUInt16BE(8), 618)
    assert.equal(buf.readUInt16BE(10), index)
    assert.equal(buf.toString('hex', 12, 44), hash)
    assert.equal(buf.readUInt32BE(44), crc(frame))
    assert.deepEqual(frame.subarray(48), bytes.subarray(index * 618, (index + 1) * 618))
  }
})

test('ensambla en cualquier orden, ignora duplicados y respeta vistas desplazadas', async () => {
  const bytes = sample(618 * 3)
  const { frames, hash } = await packetize(bytes, 666)
  const c = new Collector()
  const view = new Uint8Array(700).subarray(12, 678)
  view.set(frames[2])
  const meta = { total: 3, size: bytes.length, hash }
  assert.deepEqual(await c.add(view), { ...meta, index: 2, duplicate: false, count: 1 })
  view.fill(0)
  assert.deepEqual(await c.add(frames[2]), { ...meta, index: 2, duplicate: true, count: 1 })
  assert.deepEqual(await c.add(frames[0]), { ...meta, index: 0, duplicate: false, count: 2 })
  assert.deepEqual(await c.add(frames[1]), { ...meta, index: 1, duplicate: false, count: 3, bytes })
  assert.deepEqual(await c.add(frames[0]), { ...meta, index: 0, duplicate: true, count: 3 })
})

test('admite un único QR al límite V40-L y protege la entrada durante el cálculo del hash', async () => {
  const input = sample(2905)
  const pending = packetize(input, 2953)
  input.fill(0)
  const { frames } = await pending
  assert.equal(frames.length, 1)
  assert.equal(frames[0].length, 2953)
  assert.deepEqual((await new Collector().add(frames[0])).bytes, sample(2905))
})

test('rechaza mezclas, cambios de perfil y duplicados contradictorios sin perder avance', async () => {
  const bytes = sample(700)
  const { frames } = await packetize(bytes, 666)
  const other = bytes.slice()
  other[689] ^= 1
  const c = new Collector()
  await c.add(frames[0])
  await assert.rejects(c.add((await packetize(other, 666)).frames[1]), /otra secuencia/)
  await assert.rejects(c.add((await packetize(bytes, 412)).frames[1]), /otra secuencia/)
  await assert.rejects(c.add(change(frames[0], b => b[50] ^= 1)), /contradice/)
  assert.deepEqual((await c.add(frames[1])).bytes, bytes)
})

test('rechaza corrupción de cabecera, CRC y datos antes de aceptar un QR', async () => {
  const { frames } = await packetize(sample(700), 666)
  const c = new Collector()
  for (const i of [0, 4, 8, 10, 12, 43, 44, 47, 48, 665]) {
    const broken = frames[0].slice()
    broken[i] ^= 1
    await assert.rejects(c.add(broken), /JXQ1|dañado/)
  }
  assert.equal((await c.add(frames[1])).count, 1)
})

test('rechaza entradas, capacidades y números de partes fuera de rango', async () => {
  for (const capacity of [48, 2954, 555.5, '666', NaN, undefined]) {
    await assert.rejects(packetize(sample(20), capacity), /Capacidad/)
  }
  assert.equal(MAX_BYTES, 8388608)
  const tooBig = new Uint8Array(MAX_BYTES + 1)
  tooBig.set([0xff, 10])
  await assert.rejects(packetize(tooBig, 2953), /8 MiB/)
  await assert.rejects(packetize(sample(65536), 49), /65.535/)
  const c = new Collector()
  for (const bad of [null, [], new Uint8Array(48), new Uint8Array(2954)]) {
    await assert.rejects(c.add(bad), /Tamaño/)
  }
})

test('valida campos y longitudes aun con CRC correcto', async () => {
  const { frames } = await packetize(sample(700), 666)
  const c = new Collector()
  for (const edit of [
    b => b.writeUInt32BE(MAX_BYTES + 1, 4),
    b => b.writeUInt32BE(1, 4),
    b => b.writeUInt16BE(0, 8),
    b => b.writeUInt16BE(2906, 8),
    b => b.writeUInt16BE(2, 10),
    b => b.writeUInt16BE(1, 10),
    b => { b.writeUInt32BE(65536, 4); b.writeUInt16BE(1, 8) }
  ]) {
    await assert.rejects(c.add(change(frames[0], edit)), /inválid|65.535/)
  }
  await assert.rejects(c.add(change(frames[0].subarray(0, 665), () => {})), /longitud/)
  assert.equal((await c.add(frames[0])).count, 1)
})

test('verifica SHA-256 y firma JPEG XL al finalizar, permite reintentar', async () => {
  const bytes = sample(800)
  const { frames } = await packetize(bytes, 666)
  const c = new Collector()
  await c.add(frames[1])
  await assert.rejects(c.add(change(frames[0], b => b[55] ^= 1)), /SHA-256/)
  const single = (await packetize(bytes, 2953)).frames[0]
  const fake = change(single, b => {
    b[48] = 0
    b.write(sha(b.subarray(48)), 12, 'hex')
  })
  await assert.rejects(c.add(fake), /firma JPEG XL/)
  assert.deepEqual((await c.add(single)).bytes, bytes)
})
