// node scripts/instant-test.js [URL] · Solo el origen del video es simulado.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { browser } from './browser.js'
import { isJxl } from '../src/protocol.js'

const url = process.argv[2] || 'http://127.0.0.1:4173/'
const out = join(tmpdir(), 'photoqr-tests')
await mkdir(out, { recursive: true })
const chrome = await browser()
const errors = []
const profiles = {
  laser7: { limit: 7168, side: 2560 },
  laser14: { limit: 14336, side: 3456 },
  dense: { limit: 2905, side: 1480 }
}
const sha = data => createHash('sha256').update(data).digest('hex')
const options = {
  acceptDownloads: true, reducedMotion: 'reduce',
  viewport: { width: 1440, height: 960 }
}

async function openCamera() {
  const page = await chrome.newPage(options)
  page.setDefaultTimeout(30000)
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message) })
  await page.addInitScript(() => {
    // Un fotograma rectangular y asimétrico fuerza un recorte diferente al ejemplo.
    const media = navigator.mediaDevices || {}
    if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: media })
    media.getUserMedia = async () => {
      const video = document.createElement('canvas')
      video.width = 1280
      video.height = 720
      const ctx = video.getContext('2d')
      const stream = video.captureStream(12)
      const paint = () => {
        const sky = ctx.createLinearGradient(400, 0, 650, 720)
        sky.addColorStop(0, '#053d66')
        sky.addColorStop(1, '#1bc4ac')
        ctx.fillStyle = sky
        ctx.fillRect(0, 0, 1280, 720)
        ctx.fillStyle = '#f4d859'
        ctx.beginPath()
        ctx.arc(725, 215, 118, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#d04a2a'
        ctx.beginPath()
        ctx.moveTo(200, 720)
        ctx.lineTo(440, 230)
        ctx.lineTo(1100, 720)
        ctx.fill()
      }
      paint()
      const timer = setInterval(() => {
        if (!stream.active) clearInterval(timer)
        else paint()
      }, 80)
      return stream
    }
  })
  await page.goto(url)
  await page.locator('#camShutter:enabled').waitFor({ state: 'visible' })
  await page.evaluate(() => document.fonts.ready)
  return page
}

async function shot(page, name) {
  await page.waitForTimeout(220)
  await page.screenshot({ path: join(out, 'instant-' + name + '.png'), fullPage: true })
}

async function download(page, id) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#' + id)
  ])
  return readFile(await download.path())
}

async function developed(page) {
  await page.locator('#darkroom').waitFor({ state: 'visible' })
  await page.locator('#filmPhoto[data-ready="true"]').waitFor({ state: 'visible' })
  const photo = await download(page, 'saveJXL')
  assert.ok(isJxl(photo), 'La descarga no tiene firma JPEG XL.')
  return photo
}

async function shutter(page, key, screenshots = false) {
  assert.equal(await page.inputValue('#filmSize'), key)
  await page.click('#camShutter')
  await page.locator('#printDialog[open]').waitFor({ state: 'visible' })
  if (screenshots) await shot(page, 'print')
  const code = await download(page, 'saveCode')
  assert.equal(code.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'El código debe ser PNG.')
  for (const offset of [16, 20]) assert.equal(code.readUInt32BE(offset), profiles[key].side)
  await page.click('#developShot')
  const photo = await developed(page)
  if (screenshots) await shot(page, 'room')
  assert.ok(photo.length <= profiles[key].limit)
  console.log(key, photo.length + ' B · SHA-256', sha(photo))
  return { code, photo }
}

async function readBack(code, expected) {
  // Contexto limpio para impedir que el resultado provenga de la foto anterior.
  const page = await openCamera()
  try {
    await page.setInputFiles('#readPaper', { name: 'copia.png', mimeType: 'image/png', buffer: code })
    const restored = await developed(page)
    assert.equal(sha(restored), sha(expected))
    assert.deepEqual(restored, expected)
  } catch (e) {
    await shot(page, 'error-import')
    throw e
  } finally { await page.close() }
}

let page
try {
  page = await openCamera()
  await shot(page, 'camera')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot(page, 'mobile')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    'El visor desborda horizontalmente a 390 px.')
  await page.setViewportSize(options.viewport)
  const demo = await shutter(page, 'laser7', true)
  await readBack(demo.code, demo.photo)
  console.log('Revelado en una sesión nueva con los mismos bytes del ejemplo.')

  for (const key of ['laser7', 'laser14', 'dense']) {
    await page.click('#toCamera')
    await page.locator('#camShutter').waitFor({ state: 'visible' })
    await page.selectOption('#filmSize', key, { force: true })
    if (!await page.evaluate(() => document.querySelector('#camVideo').srcObject?.active)) {
      await page.click('#liveBtn')
    }
    await page.waitForFunction(() => {
      const v = document.querySelector('#camVideo')
      return v.srcObject?.active && v.readyState >= 2 && v.videoWidth === 1280 && v.videoHeight === 720
    })
    const live = await shutter(page, key)
    assert.notEqual(sha(live.photo), sha(demo.photo), 'La captura siguió usando la imagen de ejemplo.')
    assert.notEqual(sha(live.code), sha(demo.code))
    await readBack(live.code, live.photo)
  }
  assert.deepEqual(errors, [])
  console.log('Cámara simulada, descarga y revelado desde PNG correctos en los tres perfiles.', out)
} catch (e) {
  if (page) {
    await shot(page, 'error')
    console.error((await page.locator('body').innerText()).slice(-950))
  }
  throw e
} finally { await chrome.close() }
