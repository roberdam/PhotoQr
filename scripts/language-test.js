// Interfaz bilingüe, navegación sin red y conservación de tomas, bytes y secuencias.
import { browser } from './browser.js'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const base = process.argv[2] || 'http://127.0.0.1:4173/'
const web = base.startsWith('http')
const out = join(tmpdir(),'photoqr-tests')
await mkdir(out, {recursive:true})
const chrome = await browser()
const context = await chrome.newContext({
  viewport:{width:390,height:844}, reducedMotion:'reduce', acceptDownloads:true, locale:'en-US'
})
const page = await context.newPage()
page.setDefaultTimeout(20000)
page.setDefaultNavigationTimeout(90000)
const errors = []
if (!web) {
  // The portable file must work alone, even on first launch.
  await context.setOffline(true)
  page.on('request', request => {
    const url = new URL(request.url())
    if (!['blob:', 'data:'].includes(url.protocol) && url.pathname !== new URL(base).pathname) {
      errors.push('Unexpected external dependency: ' + url.pathname)
    }
  })
}
page.on('pageerror', error => {errors.push(error.message); console.error(error.message)})
const value = async selector => (await page.textContent(selector)).trim()
const click = selector => page.click(selector)
const ready = selector => page.waitForSelector(selector)
const screenshot = name => page.screenshot({path:join(out,'lang-'+name+'.png'),fullPage:true})
async function checkLanguage(code) {
  assert.equal(await page.getAttribute('html','lang'),code)
  assert.equal(await value('#studioLanguage'),code==='es'?'EN':'ES')
  assert.equal(await value('#toolsLanguage'),code==='es'?'EN':'ES')
  assert.equal(await value('#toCamera'),code==='es'?'Cámara':'Camera')
  assert.equal(await value('#toRoom'),code==='es'?'Revelado':'Develop')
  assert.equal(await value('.engraving b'),'PhotoQr')
  assert.equal(await value('.studio-brand strong'),'PhotoQr')
  assert.match(await page.title(),/^PhotoQr/)
  if (web) {
    const href=await page.getAttribute('link[rel=manifest]','href')
    assert.equal(href,code==='es'?'./manifest.webmanifest':'./manifest-en.webmanifest')
    assert.equal(new URL(page.url()).searchParams.get('lang')==='en',code==='en')
  }
}
async function save(selector) {
  const [download]=await Promise.all([page.waitForEvent('download'),click(selector)])
  return {name:download.suggestedFilename(),data:await readFile(await download.path())}
}
async function checkWidths() {
  for (const width of [320,375,820,995,1366,390]) {
    await page.setViewportSize({width,height:844})
    const problems = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll('.desk-head, .desk-head button, .desk-switch, .top-inner, .top-links button, .io-strip .keycap, .room-controls button')]
      return nodes.filter(node => {
        const box = node.getBoundingClientRect()
        return box.width && (box.left < -1 || box.right > innerWidth+1 || node.scrollWidth > node.clientWidth+2)
      }).map(n=>n.id||n.className)
    })
    assert.deepEqual(problems,[], 'Desborde a '+width+' px en '+problems)
  }
}
async function checkEnglish() {
  const problems = await page.evaluate(()=>{
    const labels = []
    const walker = document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
    while(walker.nextNode()) {
      const s=walker.currentNode
      if(!s.parentElement.closest('script,style,svg')) labels.push(s.data)
    }
    for (const node of document.querySelectorAll('[aria-label],[title],[alt]')) {
      labels.push(node.ariaLabel, node.title, node.alt)
    }
    return labels.filter(s=>s && /[áéíúñ¿¡]|\b(?:cargar|archivo|lector|ejemplo|guardar|datos|foto|cuadrícula|revelado|cámara|láser|imprimir|imagen|Atardecer|el código|seleccionar|hasta|copias|recibidos|volver|impreso|codificando|revelando)\b/i.test(s))
  })
  assert.deepEqual(problems,[])
}
await page.addInitScript(()=>{
  if(navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => {throw new DOMException('Denied','NotAllowedError')}
})
try {
  await page.goto(base+'?lang=en&demo=1#start', {waitUntil:'domcontentloaded'})
  await ready('#camShutter:enabled')
  if (web) {
    const manifest=await page.evaluate(async()=> (await fetch(document.querySelector('link[rel=manifest]').href)).json())
    assert.equal(manifest.name,'PhotoQr')
    assert.equal(manifest.start_url,'./?lang=en')
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated',null,{timeout:120000})
    await context.setOffline(true)
    await page.reload()
    await ready('#camShutter:enabled')
  } else {
    assert.match(await value('#about'),/portable edition/)
    assert.equal(await page.getAttribute('#about a','download'),'Licenses.txt')
  }
  await page.evaluate(()=>document.fonts.ready)
  await checkLanguage('en')
  await checkEnglish()
  await checkWidths()
  await screenshot('camera')
  assert.equal(await value('.cm-wide'),'108.37 mm')
  await click('#filmTone')
  assert.equal(await value('#toneName'),'WARM')
  await click('#liveBtn')
  await ready('#studioNote')
  assert.match(await value('#studioNote'),/permission/)
  await click('#studioLanguage')
  await checkLanguage('es')
  assert.equal(await value('#toneName'),'CÁLIDO')
  assert.match(await value('#studioNote'),/permiso/)
  assert.equal(await value('.cm-wide'),'108,37 mm')
  if (web) assert.equal(page.url(),base+'?demo=1#start')
  await click('#studioLanguage')
  await checkLanguage('en')
  await page.setInputFiles('#incoming','public/golden.jpg')
  await page.waitForFunction(()=>document.querySelector('#captureKind').textContent==='FILE')
  await click('#camShutter')
  await ready('#printDialog[open]')
  await checkEnglish()
  assert.match(await value('#codeInfo'),/Laser.*108\.37 mm/)
  assert.match(await value('#printLabel'),/600 dpi/)
  assert.match(await value('#instSheet'),/Print at 100%/)
  const code=await save('#saveCode')
  assert.match(code.name,/^PhotoQr-.*-code\.png$/)
  await click('#developShot')
  await ready('#filmPhoto[data-ready=true]')
  const first=await save('#saveJXL')
  assert.match(first.name,/^PhotoQr-.*\.jxl$/)
  await checkEnglish()
  await checkWidths()
  assert.equal(await value('#roomStatus'),'PHOTO VERIFIED')
  await click('#studioLanguage')
  assert.equal(await value('#roomStatus'),'FOTO VERIFICADA')
  assert.equal(await value('#rollCount'),'1')
  assert.deepEqual((await save('#saveJXL')).data,first.data)
  await click('#studioLanguage')
  await page.setInputFiles('#readPaper',{name:code.name,mimeType:'image/png',buffer:code.data})
  await page.waitForFunction(()=>document.querySelector('#rollCount').textContent==='2')
  await ready('#filmPhoto[data-ready=true]')
  assert.deepEqual((await save('#saveJXL')).data,first.data)
  await screenshot('develop')
  await click('#settingsBtn')
  assert.match(await value('#prefs'),/Settings/)
  await click('#advanced')
  await ready('#verify:enabled')
  await checkEnglish()
  await checkWidths()
  await screenshot('tools')
  assert.equal(await value('#filename'),'Sunset.jxl')
  await click('#play')
  assert.equal(await page.getAttribute('#play','title'),'Pause')
  await click('#toolsLanguage')
  await checkLanguage('es')
  assert.equal(await page.getAttribute('#play','title'),'Pausar')
  assert.equal(await value('#filename'),'Atardecer.jxl')
  await click('#play')
  await click('#toolsLanguage')
  await click('#verify')
  await ready('#recovered:visible')
  await checkEnglish()
  const result=await save('#save')
  await click('#toolsLanguage')
  assert.deepEqual((await save('#save')).data,result.data)
  await click('#goInstant')
  assert.equal(await value('#rollCount'),'2')
  for(const suffix of ['', '?lang=es', '?lang=invalid']) {
    await page.goto(base+suffix)
    await ready('#camShutter:enabled')
    await checkLanguage('es')
  }
  await page.goto(base+'?lang=en&papel=7')
  await ready('#verify:enabled')
  await checkLanguage('en')
  assert.match(await value('#measure'),/108\.37.*600 dpi/)
  await checkEnglish()
  await click('#toolsLanguage')
  assert.match(await value('#measure'),/108,37.*600 ppp/)
  if(web) assert.equal(new URL(page.url()).searchParams.get('papel'),'7')
  await page.goto(base+'?tools=1&lang=en')
  await ready('#verify:enabled')
  await checkLanguage('en')
  await page.setInputFiles('#file',{name:'empty.jpg',mimeType:'image/jpeg',buffer:Buffer.alloc(0)})
  await ready('#notice')
  assert.match(await value('#notice'),/non-empty/)
  await click('#toolsLanguage')
  assert.match(await value('#notice'),/no vacío/)
  assert.deepEqual(errors,[])
  console.log('PhotoQr ES/EN OK · '+base+' · cámara, carrete, permisos, impresión, archivo, QR, JPEG XL, secuencia y errores')
} catch(error) {
  await screenshot('error')
  console.error(page.url(), (await page.locator('body').innerText()).slice(0,900))
  throw error
} finally {await chrome.close()}
