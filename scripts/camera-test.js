// Con el build servido, ejecutá node scripts/camera-test.js [URL].
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import QRCode from 'qrcode'
import { packetize } from '../src/protocol.js'
import { browser } from './browser.js'

const laser = process.argv[3]
const original = await readFile(new URL(laser ? '../output/laser/Atardecer-'+laser+'.jxl' : '../test/fixture.jxl', import.meta.url))
const { frames, hash } = await packetize(original, 666)
assert.ok(frames.length > 1, 'La prueba necesita varios QR.')
const images = laser ? ['data:image/png;base64,'+await readFile(new URL('../output/laser/Atardecer-'+laser+'.png',import.meta.url),'base64')] : await Promise.all(frames.reverse().map(data =>
  QRCode.toDataURL([{ mode: 'byte', data }], {
    version: 20, errorCorrectionLevel: 'M', scale: 6, margin: 4
  })
))

const chrome = await browser()
try {
  const page = await chrome.newPage({ acceptDownloads: true })
  page.on('pageerror', error => console.error(error))
  await page.goto(process.argv[2] || 'http://127.0.0.1:4173/')

  // Solo reemplazamos el origen de video. El elemento <video>, el lector de
  // píxeles, el ensamblador y la descarga son los de la aplicación.
  await page.evaluate(async urls => {
    const sequence = await Promise.all(urls.map(async url => {
      const image = new Image()
      image.src = url
      await image.decode()
      return image
    }))
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas')
      canvas.width = urls.length===1 ? 2160 : 1280
      canvas.height = urls.length===1 ? 1920 : 720
      const ctx = canvas.getContext('2d')
      const stream = canvas.captureStream(12)
      const start = performance.now()
      function paint() {
        const index = Math.floor((performance.now() - start) / 700) % sequence.length
        const qr = sequence[index]
        ctx.fillStyle = '#eee'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        const side=urls.length===1?qr.width/2:qr.width
        ctx.drawImage(qr, (canvas.width - side) / 2, (canvas.height - side) / 2, side, side)
      }
      paint()
      const timer = setInterval(() => {
        if (stream.active) paint()
        else clearInterval(timer)
      }, 80)
      return stream
    }
  }, images)

  await page.click('#scan')
  await page.click('#camera')
  try {
    await page.locator('#success').waitFor({ state: 'visible', timeout: 30000 })
  } catch (error) {
    console.error(await page.locator('#notice, #scanNote, #received, #percent').allTextContents())
    throw error
  }
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#save')
  ])
  assert.match(download.suggestedFilename(), /\.jxl$/i)
  assert.deepEqual(await readFile(await download.path()), original)
  console.log(`Cámara simulada OK · ${laser || frames.length+' QR V20-M'} · ${original.length} bytes · SHA-256 ${hash}`)
} finally {
  await chrome.close()
}
