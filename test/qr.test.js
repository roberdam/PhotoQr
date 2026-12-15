import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { PNG } from 'pngjs'
import QRCode from 'qrcode'
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader'
import { Collector, packetize } from '../src/protocol.js'

// Paisaje sintético de 128 × 96 creado con pngjs y cjxl -d 0.
const original = new Uint8Array(readFileSync(new URL('fixture.jxl', import.meta.url)))
const wasm = new URL(import.meta.resolve('zxing-wasm/reader/zxing_reader.wasm'))
prepareZXingModule({ overrides: { wasmBinary: readFileSync(wasm) } })

async function render(frame, version, errorCorrectionLevel) {
  const png = await QRCode.toBuffer([{ mode: 'byte', data: frame }], {
    version, errorCorrectionLevel, margin: 4, scale: 5
  })
  const { width, height, data } = PNG.sync.read(png)
  assert.equal(width, (17 + 4 * version + 8) * 5)
  assert.equal(height, width)
  return { width, height, data: new Uint8ClampedArray(data) }
}

// Proyección en perspectiva con la parte superior un 8 % más angosta.
// El negro y el blanco se acercan a gris para reducir el contraste.
function tilt({ width, height, data }) {
  const pixels = new Uint8ClampedArray(data.length).fill(255)
  for (let y = 0; y < height; y++) {
    const scale = 0.92 + 0.08 * y / height
    const sy = Math.floor(y / scale)
    for (let x = 0; x < width; x++) {
      const sx = Math.floor((x - width / 2) / scale + width / 2)
      const intensity = sx < 0 || sx >= width ? 255 : data[4 * (sy * width + sx)]
      const offset = 4 * (y * width + x)
      pixels.fill(40 + 0.7 * intensity, offset, offset + 3)
    }
  }
  return { width, height, data: pixels }
}

async function scan(image, version, level) {
  const results = await readBarcodes(image, { formats: ['QRCode'], tryHarder: true })
  assert.equal(results.length, 1)
  const qr = results[0]
  assert.ok(qr.isValid)
  const metadata = JSON.parse(qr.extra)
  assert.equal(Number(metadata.Version), version)
  assert.equal(metadata.ECLevel, level)
  return qr.bytes
}

for (const [version, level, capacity, count] of [
  [20, 'M', 666, 7],
  [30, 'M', 1370, 4],
  [40, 'L', 2953, 2]
]) {
  test(`V${version}-${level} recupera el JXL desde PNG en orden inverso y con un QR repetido`, async () => {
    const { frames } = await packetize(original, capacity)
    assert.equal(frames.length, count)
    assert.equal(frames[0].length, capacity)
    const collector = new Collector()
    for (let i = count - 1; i >= 0; i--) {
      const image = await render(frames[i], version, level)
      const bytes = await scan(image, version, level)
      assert.deepEqual(bytes, frames[i])
      const result = await collector.add(bytes)
      assert.equal(result.index, i)
      assert.equal(result.count, count - i)
      assert.deepEqual(result.bytes, i === 0 ? original : undefined)
      if (i === count - 1) {
        const repeated = await collector.add(await scan(image, version, level))
        assert.ok(repeated.duplicate)
        assert.equal(repeated.count, 1)
      }
    }
  })

  test(`V${version}-${level} lee ${capacity} bytes con perspectiva y contraste reducido`, async () => {
    const { frames } = await packetize(original, capacity)
    const image = await render(frames[0], version, level)
    assert.deepEqual(await scan(tilt(image), version, level), frames[0])
  })
}
