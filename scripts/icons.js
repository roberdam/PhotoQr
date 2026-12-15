import { browser } from './browser.js'
import { readFile,writeFile } from 'node:fs/promises'
const chrome = await browser()
try {
  const page = await chrome.newPage()
  for (const [filename, n, out] of [
    ['icon', 512, 'public/icon-512.png'],
    ['icon', 192, 'public/icon-192.png'],
    ['icon', 180, 'public/apple-touch-icon.png'],
  ]) {
    const svg = await readFile('public/'+filename+'.svg','base64')
    const png = await page.evaluate(async ({svg,n})=>{
      const image = new Image()
      image.src = 'data:image/svg+xml;base64,'+svg
      await image.decode()
      const c = document.createElement('canvas')
      c.width=n
      c.height=n*image.naturalHeight/image.naturalWidth
      c.getContext('2d').drawImage(image,0,0,n,c.height)
      return c.toDataURL().split(',')[1]
    },{svg,n})
    await writeFile(out,Buffer.from(png,'base64'))
  }
} finally { await chrome.close() }
