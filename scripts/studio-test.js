// Navegación, cámara denegada, captura de archivo, impresión, carrete y lectura sin red.
import assert from 'node:assert/strict'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { browser } from './browser.js'
import { PNG } from 'pngjs'
import { spawnSync } from 'node:child_process'
import { readLaser } from '../src/laser.js'
import { Collector } from '../src/protocol.js'
const out=join(tmpdir(),'photoqr-tests')
await mkdir(out,{recursive:true})
const browserInstance=await browser()
const context=await browserInstance.newContext({viewport:{width:1366,height:768},acceptDownloads:true})
const page=await context.newPage()
page.setDefaultTimeout(12000)
const errors=[]
page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
const url=process.argv[2] || 'http://127.0.0.1:4173/'
const wait=selector=>page.waitForSelector(selector,{state:'visible'})
const click=selector=>page.click('#'+selector)
async function save(id) {
  const [file]=await Promise.all([page.waitForEvent('download'),click(id)])
  return readFile(await file.path())
}
async function shot(name) {
  await page.waitForTimeout(300)
  await page.screenshot({path:join(out,'studio-'+name+'.png'),fullPage:true})
}
await page.addInitScript(()=>{
  navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('denied','NotAllowedError')}
})
try {
  await page.goto(url)
  if (url.startsWith('http')) await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
  await context.setOffline(true)
  await page.reload()
  await wait('#camShutter:enabled')
  await page.evaluate(()=>document.fonts.ready)
  await shot('camera')
  await click('liveBtn')
  await wait('#studioNote')
  assert.match(await page.textContent('#studioNote'),/permiso/)
  await click('frameGrid')
  await click('filmTone')
  await click('filmTone')
  await click('speaker')
  await page.setInputFiles('#incoming','public/golden.jpg')
  await page.waitForFunction(()=>document.querySelector('#captureKind').textContent==='ARCHIVO')
  await click('camShutter')
  await wait('#printDialog[open]')
  await click('zoomButton')
  await wait('#zoomCode[open]')
  await click('zoomClose')
  await page.evaluate(()=>{window.print=()=>{}})
  await click('paperPrint')
  const pdf=join(out,'studio.pdf')
  await page.pdf({path:pdf,preferCSSPageSize:true,printBackground:true})
  const stem=join(out,'studio-sheet')
  const result=spawnSync(process.env.PDFTOPPM||'pdftoppm',['-singlefile','-scale-to','3400','-png',pdf,stem])
  let sheetBytes
  if(result.error?.code!=='ENOENT'){
    assert.equal(result.status,0)
    const sheet=PNG.sync.read(await readFile(stem+'.png'))
    const frame=readLaser(sheet)
    assert.ok(frame)
    sheetBytes=(await new Collector().add(frame)).bytes
  }
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')))
  await wait('#printDialog[open]')
  const code=await save('saveCode')
  await click('developShot')
  await wait('#filmPhoto[data-ready="true"]')
  const print=PNG.sync.read(await save('savePrint'))
  assert.equal(print.width,1200)
  assert.equal(print.height,1416)
  const bytes=await save('saveJXL')
  if(sheetBytes) assert.deepEqual(bytes,Buffer.from(sheetBytes))
  const [red,green,blue]=print.data.subarray((900*print.width+600)*4,(900*print.width+600)*4+3)
  assert.ok(Math.abs(red-blue)<=6 && Math.abs(green-red)<=6)
  await click('rollBtn')
  await page.click('#rollItems button')
  await wait('#printDialog[open]')
  assert.deepEqual(await save('saveCode'),code)
  await page.keyboard.press('Escape')
  await page.setViewportSize({width:390,height:844})
  await click('toCamera')
  await shot('phone')
  await click('toRoom')
  await wait('#filmPhoto[data-ready="true"]')
  await shot('room')
  await page.evaluate(async url=>{
    const image=new Image()
    image.src=url
    await image.decode()
    navigator.mediaDevices.getUserMedia=async()=>{
      const c=document.createElement('canvas')
      c.width=1920;c.height=1600
      const stream=c.captureStream(12),ctx=c.getContext('2d')
      const loop=setInterval(()=>{
        if(!stream.active){clearInterval(loop);return}
        ctx.fillStyle='white'
        ctx.fillRect(0,0,c.width,c.height)
        ctx.drawImage(image,320,160,1280,1280)
      },100)
      return stream
    }
  },'data:image/png;base64,'+code.toString('base64'))
  await click('scanPaper')
  await page.waitForSelector('#readDialog',{state:'hidden'})
  await wait('#filmPhoto[data-ready="true"]')
  assert.deepEqual(await save('saveJXL'),bytes)
  await click('settingsBtn')
  await click('advanced')
  await wait('#verify:enabled')
  await click('goInstant')
  await wait('#camShutter:enabled')
  assert.deepEqual(errors,[])
  console.log('Pruebas sin conexión OK · permisos, tono, foto, impresión, carrete, guardado, escaneo por video y herramientas')
} catch(e) {
  await shot('error')
  console.error((await page.locator('body').innerText()).slice(-900))
  throw e
} finally {await browserInstance.close()}
