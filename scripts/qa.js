import { spawnSync } from 'node:child_process'

const run = (script,...args) => {
  const proc = spawnSync(process.execPath,['scripts/' + script + '.js',...args], {stdio:'inherit'})
  if (proc.status !== 0) process.exit(proc.status ?? 1)
}
const url = process.argv[2] || 'http://127.0.0.1:4173/'
run('smoke',url+'?tools=1')
run('camera-test',url+'?tools=1')
run('demo',url+'?tools=1')
run('smoke',new URL('../PhotoQr.html', import.meta.url).href+'?tools=1')
run('print-test',url)
run('camera-test',url+'?tools=1','7KiB')
run('camera-test',url+'?tools=1','original')
run('print-test',new URL('../PhotoQr.html', import.meta.url).href)
run('instant-test',url)
run('instant-test',new URL('../PhotoQr.html', import.meta.url).href)
run('studio-test',url)
run('language-test',url)
run('language-test',new URL('../PhotoQr.html', import.meta.url).href)
