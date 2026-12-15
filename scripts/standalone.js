// La versión portátil comparte el mismo build. Solo cambia cómo se cargan los recursos.
import { readFile, writeFile, readdir, unlink, rmdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const assets = await readdir('dist/assets')
const read = file => readFile('dist/' + file, 'utf8')
const uri = async (file, type) => 'data:' + type + ';base64,' +
    (await readFile('dist/' + file)).toString('base64')
const asset = pattern => {
  const matches = assets.filter(name => pattern.test(name))
  assert.equal(matches.length, 1, 'Se esperaba un único recurso ' + pattern)
  return matches[0]
}

let html = await read('index.html')
let js = await read('assets/' + asset(/^index-.*\.js$/))
let css = await read('assets/' + asset(/^index-.*\.css$/))
const workerName = asset(/^jxl\.worker-.*\.js$/)
let worker = await read('assets/' + workerName)
for (const name of assets) {
  if (name.endsWith('.woff2')) css = css.replaceAll('./' + name, await uri('assets/'+name,'font/woff2'))
  if (name.endsWith('.wasm')) {
    const data = await uri('assets/' + name,'application/wasm')
    if (name.startsWith('jxl_')) worker = worker.replaceAll(name, data)
    else js = js.replaceAll(name, data)
  }
}
const workerLiteral = new RegExp('[\x22\x27\x60](?:\\\\./)?' + workerName.replaceAll('.', '\\.') + '[\x22\x27\x60]')
assert.match(js,workerLiteral)
// Un worker clásico de tipo blob conserva el acceso en páginas abiertas por file://.
worker = worker.replaceAll('import.meta.url','self.location.href')
js = js.replace(workerLiteral, 'portableWorkerURL').replace(/type:[`"']module[`"']/, 'type:"classic"')
  .replaceAll('./lago.svg', await uri('lago.svg', 'image/svg+xml'))
js = 'const portableWorkerURL=URL.createObjectURL(new Blob([' + JSON.stringify(worker) +
  '],{type:"text/javascript"}));\n' + js
const notices = await uri('NOTICE.txt','text/plain;charset=UTF-8')
html = html
  .replaceAll('./icon.svg', await uri('icon.svg','image/svg+xml'))
  .replaceAll('href="./NOTICE.txt"', 'download="Licencias.txt" href="' + notices + '"')
  .replace(/<link rel="stylesheet".*?>/, () => '<style>' + css + '</style>')
  .replace(/<script type="module".*?><\/script>/, () =>
    '<script type="module">' + js.replaceAll('</script', '<\\/script') + '</script>')
for (const name of ['golden.jpg','walnut.jpg','instant-demo.jpg']) {
  html = html.replaceAll('./'+name,await uri(name,'image/jpeg'))
}
assert.ok(!html.includes('./assets/'))
// La edición web solo conserva los recursos de instalación junto al HTML.
await writeFile('dist/index.html',html)
for (const name of assets) await unlink('dist/assets/'+name)
await rmdir('dist/assets')
for (const name of ['NOTICE.txt','lago.svg','golden.jpg','walnut.jpg','instant-demo.jpg','icon.svg']) {
  await unlink('dist/'+name)
}
html = html.replace(/^ *<link rel="(manifest|apple-touch-icon)".*?>\n/gm,'')
  .replace(/<p data-en="[^"]*">Para instalarla,.*?<\/p>/, '<p data-en="This portable edition works locally. To install the PWA on your phone, open the web version over HTTPS.">Versión portátil para uso local. Para instalar la PWA en un teléfono, abrí su versión web por HTTPS.</p>')
  .replace('id="offline" hidden', 'id="offline"')
assert.ok(html.includes('This portable edition works locally.'))
await writeFile('PhotoQr.html', html)
