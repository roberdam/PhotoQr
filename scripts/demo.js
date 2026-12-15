// Produce archivos reales a través de la misma interfaz que usa el teléfono.
import { browser } from './browser.js'
import { mkdir,readFile,writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const chrome = await browser()
const page = await chrome.newPage({acceptDownloads:true,viewport:{width:1366,height:768}})
const path = name => new URL('../ejemplos/' + name, import.meta.url)
await mkdir(path(''),{recursive:true})
async function ready() {
  await page.waitForFunction(() => !document.querySelector('#verify').disabled)
}
async function download(selector, name) {
  const [item] = await Promise.all([page.waitForEvent('download'),page.click('#'+selector)])
  const buffer = await readFile(await item.path())
  if(name) await writeFile(path(name),buffer)
  return buffer
}
try {
  await page.goto(process.argv[2] || 'http://127.0.0.1:4173/')
  await ready()
  await page.selectOption('#quality','fit')
  for (const key of ['mobile','dense']) {
    await ready()
    await page.selectOption('#profile',key)
    await ready()
    assert.equal(await page.textContent('#total'),'1 código')
    const prefix = key === 'mobile' ? 'movil' : 'maximo'
    const original = await download('downloadJxl',prefix+'.jxl')
    const code = await download('download',prefix+'.png')
    const info = await page.textContent('#details')
    await page.click('#expand')
    const screen = await page.locator('#qr').screenshot()
    await page.keyboard.press('Escape')
    await page.click('#scan')
    for (const buffer of [code,screen]) {
      await page.click('#reset')
      await page.setInputFiles('#photos',{name:'qr.png',mimeType:'image/png',buffer})
      await page.locator('#recovered').waitFor({state:'visible',timeout:7000})
      const result = await download('save')
      assert.deepEqual(result,original)
    }
    console.log(prefix,info,original.length,createHash('sha256').update(original).digest('hex'))
    await page.click('#generate')
  }
} finally { await chrome.close() }
