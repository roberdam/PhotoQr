import { browser } from './browser.js'
import { readFile, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
const chrome = await browser()
const out=join(tmpdir(),'photoqr-tests')
await mkdir(out,{recursive:true})
const url = process.argv[2] || 'http://127.0.0.1:4173/'
const page=await chrome.newPage({acceptDownloads:true,viewport:{width:1350,height:890}})
const errors=[]
page.on('pageerror',err=>{errors.push(err.message);console.error(err)})
page.setDefaultTimeout(15000)
const ready=()=>page.waitForFunction(()=>!document.querySelector('#verify').disabled && document.querySelector('#total').textContent==='1 símbolo')
async function save(id) {
  const [file]=await Promise.all([page.waitForEvent('download'),page.click('#'+id)])
  return readFile(await file.path())
}
async function checkRead(expected) {
  await page.waitForSelector('#recovered:visible')
  assert.deepEqual(await save('save'),expected)
  await page.click('#reset')
}
try {
  for (const [key,kib] of [['7KiB',7],['original',14]]) {
    await page.goto(url+'?papel='+kib)
    await ready()
    await page.evaluate(()=>document.fonts.ready)
    await page.screenshot({path:join(out,'laser-'+key+'.png'),fullPage:true})
    const file=await save('downloadJxl')
    const source=await readFile('output/laser/Atardecer-'+key+'.jxl')
    console.log(key,'App',file.length,'B, PDF',source.length,'B, igual',file.equals(source))
    assert.ok(file.length<=kib*1024)
    const qr=await save('download')
    const pdf=join(out,'laser-'+key+'.pdf')
    await page.pdf({path:pdf,preferCSSPageSize:true,printBackground:true})
    await page.click('#verify')
    await checkRead(file)
    const inputs=[{name:'laser.png',mimeType:'image/png',buffer:qr}]
    const poppler=process.env.PDFTOPPM||'pdftoppm'
    for (const [name,sourcePath] of [['app',pdf],['ejemplo',resolve('output/pdf/Atardecer-'+key+'.pdf')],['sample',resolve('output/pdf/Sunset-'+key+'.pdf')]]) {
      const stem=join(out,'render-'+name+'-'+key)
      const result=spawnSync(poppler,['-singlefile','-scale-to','3400','-png',sourcePath,stem])
      if(result.error?.code==='ENOENT') continue
      assert.equal(result.status,0)
      inputs.push(stem+'.png')
    }
    for(const [i,input] of inputs.entries()) {
      await page.setInputFiles('#photos',input)
      await checkRead(i>=2?source:file)
      console.log(key, ['PNG de la app','PDF de la app','PDF imprimible ES','PDF imprimible EN'][i], 'OK')
    }
  }
  await page.click('#generate')
  await page.setInputFiles('#file','output/laser/Atardecer-original.jxl')
  await ready()
  await page.selectOption('#profile','laser7')
  await ready()
  assert.equal(await page.inputValue('#profile'),'laser14')
  assert.deepEqual(await save('downloadJxl'), await readFile('output/laser/Atardecer-original.jxl'))
  await page.setViewportSize({width:390,height:844})
  await page.screenshot({path:join(out,'laser-mobile.png'),fullPage:true})
  assert.deepEqual(errors,[])
} catch(e) {
  console.error(await page.locator('#notice,#received,#scanNote,#capacity').allTextContents())
  throw e
} finally { await chrome.close() }
