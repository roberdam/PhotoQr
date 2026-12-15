import { uiError } from './i18n.js'
import { HEADER, PAPER_SIZES } from './protocol.js'
import { drawLaser, readLaser } from './laser.js'
import QRCode from 'qrcode'
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader'
import wasm from 'zxing-wasm/reader/zxing_reader.wasm?url'

export const profiles = {
  mobile: { version: 20, level: 'M', capacity: 666 },
  medium: { version: 30, level: 'M', capacity: 1370 },
  dense:  { version: 40, level: 'L', capacity: 2953 },
  laser7: { paper: 320, capacity: PAPER_SIZES[0] + HEADER },
  laser14: { paper: 432, capacity: PAPER_SIZES[1] + HEADER }
}

prepareZXingModule({ overrides: { locateFile: () => wasm } })

export async function drawQR(canvas, frame, profile) {
  if (profile.paper) return drawLaser(canvas, frame)
  const { version, level } = profile
  const options = { errorCorrectionLevel: level, version, margin: 4, scale: 6 }
  await QRCode.toCanvas(canvas, [{ data: frame, mode: 'byte' }], options)
  // qrcode fija dimensiones en línea. Solo el mapa de píxeles necesita el tamaño de exportación.
  canvas.style.width = canvas.style.height = ''
}

export async function readQR(pixels, camera = false, pose) {
  const paper = readLaser(pixels,pose)
  if (paper) return [paper]
  const results = await readBarcodes(pixels, {
    formats: ['QRCode'], maxNumberOfSymbols: camera ? 1 : 16, tryInvert: !camera
  })
  const valid = results.filter(result => result.isValid)
  if (pose && valid.length===1) {
    const {topLeft,topRight,bottomRight,bottomLeft}=valid[0].position
    pose.corners=[topLeft,topRight,bottomRight,bottomLeft]
  }
  return valid.map(result => result.bytes)
}

export async function png(canvas) {
  return new Promise((resolve,reject) => canvas.toBlob(blob => {
    if (blob) resolve(blob)
    else reject(uiError('No se pudo exportar el PNG.', 'Could not export the PNG.'))
  }, 'image/png'))
}

export function save(data, name, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
