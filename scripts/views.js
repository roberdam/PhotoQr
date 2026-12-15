// Regenerar las capturas de la PWA servida en el puerto de vista previa.
import { browser } from './browser.js'
import { mkdir } from 'node:fs/promises'
const url = process.argv[2] || 'http://127.0.0.1:4173/'
const chrome = await browser()
const dir = 'output/vistas/'
await mkdir(dir,{recursive:true})
try {
  const page = await chrome.newPage({ viewport:{width:1366,height:840}, reducedMotion:'reduce' })
  page.setDefaultTimeout(15000)
  async function view(name) {
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(Array.from(document.images, img=>img.decode()))
    })
    await page.waitForTimeout(350)
    await page.screenshot({path:dir+name+'.png',fullPage:true})
  }
  for (const code of ['es','en']) {
    const suffix = code==='en'?'-en':''
    await page.setViewportSize({width:1366,height:840})
    await page.goto(url+(code==='en'?'?lang=en':''))
    await page.waitForSelector('#camShutter:enabled')
    await view('camara'+suffix)
    await page.setViewportSize({width:390,height:844})
    await view('camara-movil'+suffix)
    await page.click('#toRoom')
    await page.waitForSelector('#filmPhoto[data-ready=true]')
    await view('revelado-movil'+suffix)
    await page.setViewportSize({width:1366,height:840})
    await view('revelado'+suffix)
  }
} finally { await chrome.close() }
