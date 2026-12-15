import { browser } from './browser.js'
import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unzipSync } from 'fflate'

const url = process.argv[2] || 'http://127.0.0.1:4173/'
const out = join(tmpdir(), 'photoqr-tests')
await mkdir(out, { recursive: true })
console.log(out)
const chrome = await browser()
const ctx = await chrome.newContext({viewport:{width:1440,height:960}, acceptDownloads:true})
const page = await ctx.newPage()
const errors = []
page.on('pageerror', e => { console.error(e); errors.push(e.message) })
page.on('console', msg => { if (['error','warning'].includes(msg.type())) console.error(msg.text().slice(0,450)) })
page.on('response', r => { if(r.status() >= 400) console.error('HTTP',r.status(),r.url()) })
page.setDefaultTimeout(10000)
async function shot(name) {
  await page.screenshot({path: join(out,name+'.png'), fullPage:true})
}
const visible = id => page.locator('#'+id).waitFor({state:'visible'})
const ready = () => page.waitForFunction(() => !document.getElementById('verify').disabled &&
  !document.getElementById('output').classList.contains('busy'))
async function download(id) {
  const [dl] = await Promise.all([page.waitForEvent('download'),page.click('#'+id)])
  const buffer = await readFile(await dl.path())
  return {name:dl.suggestedFilename(),buffer}
}
async function recovered(target) {
  await visible('success')
  await visible('recovered')
  assert.deepEqual((await download('save')).buffer,target)
}
try {
  await page.goto(url)
  await ready()
  await page.evaluate(() => document.fonts.ready)
  if (url.startsWith('http')) await page.evaluate(() => navigator.serviceWorker.ready.then(()=>true))
  await shot('desktop')
  console.log('Ejemplo',await page.textContent('#details'), await page.textContent('#total'))
  const example = (await download('downloadJxl')).buffer
  await writeFile(join(out,'ejemplo.jxl'), example)
  assert.ok(example[0] === 255 && example[1] === 10 || example[4] === 74)
  await page.click('#next')
  assert.match(await page.textContent('#counter'),/^2 /)
  await page.click('#expand')
  await page.click('#play')
  await page.waitForFunction(() => document.getElementById('counter').textContent.startsWith('3 '))
  await page.click('#play')
  await page.keyboard.press('Escape')
  await page.click('#verify')
  await recovered(example)
  await shot('result')
  console.log('Lectura óptica interna y reproducción OK')
  await page.click('#generate')
  const fixture = await readFile(new URL('../test/fixture.jxl',import.meta.url))
  await page.setInputFiles('#file',{name:'original.jxl',mimeType:'image/jxl',buffer:fixture})
  await ready()
  assert.equal(await page.textContent('#total'),'7 códigos')
  assert.deepEqual((await download('downloadJxl')).buffer,fixture)
  const zip = await download('download')
  const files = Object.entries(unzipSync(zip.buffer)).reverse().map(([name,contents]) => ({
    name,buffer:Buffer.from(contents), mimeType:'image/png'
  }))
  assert.equal(files.length,7)
  await page.click('#scan')
  await page.click('#reset')
  await page.setInputFiles('#photos',[files[0],files[0],...files.slice(1,6)])
  await page.waitForSelector('#task',{state:'hidden'})
  assert.equal(await page.textContent('#received'),'6 de 7 códigos')
  await page.setInputFiles('#photos',files[6])
  await recovered(fixture)
  await page.click('#reset')
  await page.setInputFiles('#photos',{...zip,mimeType:'application/zip'})
  await recovered(fixture)
  console.log('JXL original, 7 PNG repetidos y desordenados y ZIP OK')
  await page.click('#generate')
  for (const [profile,count] of [['medium',4],['dense',2]]) {
    await page.selectOption('#profile',profile)
    await ready()
    assert.equal(await page.textContent('#total'),count+' códigos')
    await page.click('#verify')
    await recovered(fixture)
    await page.click('#generate')
  }
  await page.setInputFiles('#file','public/icon-192.png')
  await ready()
  await page.selectOption('#quality','fit')
  await ready()
  assert.equal(await page.textContent('#total'),'1 código')
  const single = await download('download')
  assert.match(single.name,/png$/)
  const small = await download('downloadJxl')
  assert.ok(small.buffer.length<=2905)
  await page.click('#scan')
  await page.click('#reset')
  await page.setInputFiles('#photos',{ ...single, mimeType:'image/png' })
  await recovered(small.buffer)
  console.log('Perfiles V30-M/V40-L y PNG → un QR → JPEG XL OK')
  await ctx.setOffline(true)
  await page.reload()
  await ready()
  await page.setViewportSize({width:390,height:844})
  await shot('mobile')
  for (const width of [320,360,390,768,900,1024,1366]) {
    await page.setViewportSize({width,height:850})
    assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth), 'Desborde a '+width)
  }
  await page.selectOption('#quality','fit')
  await ready()
  assert.equal(await page.textContent('#total'),'1 código')
  assert.ok((await download('downloadJxl')).buffer.length<=618)
  await page.click('#verify')
  await visible('success')
  await visible('recovered')
  assert.deepEqual(errors,[])
  console.log('Recarga, codificación, lectura y verificación sin red OK')
} catch(e) {
  await shot('error')
  console.error(await page.locator('#notice,#filename,#total,#scanNote,#received').allTextContents())
  throw e
} finally { await chrome.close() }
