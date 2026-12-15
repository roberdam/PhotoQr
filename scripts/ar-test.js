import {browser} from './browser.js'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const chrome=await browser()
const page=await chrome.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
page.setDefaultTimeout(12000)
page.on('pageerror',console.error)
try {
  await page.goto(process.argv[2]||new URL('../PhotoQr.html',import.meta.url).href)
  await page.click('#toRoom')
  await page.waitForSelector('#filmPhoto[data-ready=true]')
  const examples=['output/laser/Atardecer-7KiB','output/laser/Atardecer-original','ejemplos/maximo']
  await page.evaluate(async urls=>{
    const images=await Promise.all(urls.map(async url=>{
      const image=new Image()
      image.src=url
      await image.decode()
      return image
    }))
    const c=document.createElement('canvas')
    c.width=1440;c.height=2560
    const ctx=c.getContext('2d')
    window.draw=(index,x=0,angle=0)=>{
      ctx.fillStyle='#eee'
      ctx.fillRect(0,0,c.width,c.height)
      if(index<0) return
      ctx.save()
      ctx.translate(720+x,1280)
      ctx.rotate(angle)
      ctx.drawImage(images[index],-480,-480,960,960)
      ctx.restore()
    }
    draw(0)
    navigator.mediaDevices.getUserMedia=async()=>{const stream=c.captureStream(15); setInterval(()=>{if(stream.active) ctx.fillRect(0,0,1,1)},70); return stream}
  },await Promise.all(examples.map(async file=>'data:image/png;base64,'+await readFile(file+'.png','base64'))))
  await page.click('#viewAR')
  await page.waitForSelector('#arPhoto:visible')
  const box=()=>page.locator('#arPhoto').boundingBox()
  const initial=await box()
  console.log('initial',initial)
  assert.ok(Math.abs(initial.x+initial.width/2-195)<4)
  await page.evaluate(()=>draw(0,80))
  await page.waitForFunction(x=>document.querySelector('#arPhoto').getBoundingClientRect().x>x+18,initial.x)
  await page.waitForTimeout(400)
  assert.ok(Math.abs((await box()).width-300)<4)
  await page.screenshot({path:'tmp/ar.png'})
  for(const i of [1,2,0]) {
    await page.evaluate(()=>draw(-1))
    await page.waitForSelector('#arPhoto',{state:'hidden'})
    await page.evaluate(i=>draw(i,0,Math.PI/2),i)
    await page.waitForSelector('#arPhoto:visible')
    await page.waitForTimeout(400)
    console.log(examples[i],await box())
    assert.ok(await page.evaluate(()=>new DOMMatrix(document.querySelector('#arPhoto').style.transform).m12>0.35))
  }
  await page.click('#arOpen')
  await page.waitForFunction(()=>document.querySelector('#rollCount').textContent==='1')
  const [file]=await Promise.all([page.waitForEvent('download'),page.click('#saveJXL')])
  assert.deepEqual(await readFile(await file.path()),await readFile(examples[0]+'.jxl'))
  assert.ok(await page.evaluate(()=>!document.querySelector('#readVideo').srcObject))
  console.log('AR OK')
} catch(e) {
  console.log(await page.locator('#scanHint').textContent())
  await page.screenshot({path:'tmp/ar-error.png'})
  throw e
} finally {await chrome.close()}
