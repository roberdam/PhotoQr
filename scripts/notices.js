import { readFileSync, writeFileSync } from 'node:fs'

const file = path => new URL('../' + path, import.meta.url)
const read = path => readFileSync(file(path), 'utf8').replace(/\r\n/g, '\n').trimEnd()

// Incluye las dependencias que se envían al navegador, sin las de compilación.
// Revisar legal/wasm.txt al cambiar las versiones de los paquetes con códecs.
const packages = [
  ['@jsquash/jxl', 'LICENSE', 'jSquash · Jamie Sinclair\nSquoosh · Copyright 2020 Google Inc. All Rights Reserved.'],
  ['zxing-wasm', 'LICENSE', 'Lector de códigos QR · QR code reader'],
  ['qrcode', 'license', [
    'QRCode for JavaScript',
    'Copyright (c) 2009 Kazuhiko Arase',
    'Copyright (c) 2011 Ryan Day',
    'QR Code es una marca registrada de DENSO WAVE INCORPORATED.',
    'QR Code is a registered trademark of DENSO WAVE INCORPORATED.',
  ].join('\n')],
  ['dijkstrajs', 'LICENSE.md'],
  ['fflate', 'LICENSE'],
  ['lucide', 'LICENSE'],
  ['@fontsource-variable/dm-sans', 'LICENSE'],
  ['@fontsource-variable/manrope', 'LICENSE'],
  ['@fontsource-variable/caveat', 'LICENSE'],
  ['@fontsource/ibm-plex-mono', 'LICENSE'],
]

const sections = packages.map(([name, licenseFile, credit]) => {
  const dir = 'node_modules/' + name + '/'
  const { version, license } = JSON.parse(read(dir + 'package.json'))
  return [
    name + ' ' + version + ' · ' + license,
    'https://www.npmjs.com/package/' + name + '/v/' + version,
    credit,
    '\n' + read(dir + licenseFile),
  ].filter(Boolean).join('\n')
})

sections.push(read('legal/wasm.txt'))
const title = 'Créditos y licencias de terceros · Third-party credits and licenses'
const separator = '\n\n' + '─'.repeat(64) + '\n\n'
writeFileSync(file('public/NOTICE.txt'), [title, ...sections].join(separator) + '\n', 'utf8')
