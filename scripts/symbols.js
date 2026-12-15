import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { PNG } from 'pngjs'
import { packetize, HEADER } from '../src/protocol.js'
import { laserMatrix } from '../src/laser.js'
import { defaultOptions } from '@jsquash/jxl/meta.js'
import createEncoder from '@jsquash/jxl/codec/enc/jxl_enc.js'
import createDecoder from '@jsquash/jxl/codec/dec/jxl_dec.js'

const target = new URL('../output/laser/',import.meta.url)
await mkdir(target, { recursive: true })
const path = name => new URL('Atardecer-'+name, target)
const original = new Uint8Array(await readFile(path('original.jxl')))
const wasm = file => readFile(new URL('../node_modules/@jsquash/jxl/codec/'+file, import.meta.url))
const encoder = await createEncoder({wasmBinary:await wasm('enc/jxl_enc.wasm')})
const decoder = await createDecoder({wasmBinary:await wasm('dec/jxl_dec.wasm')})
const { data, width, height } = decoder.decode(original.buffer)
let small
for (let quality=70;quality>=1;quality-=1) {
  const file = encoder.encode(data, width, height, {...defaultOptions, effort: 7, quality})
  if (quality%10===0) console.log(quality, file.length)
  if (file.length<=7168) {
    console.log('Calidad', quality, file.length)
    small=file.slice()
    break
  }
}
if (!small) throw new Error('No cabe conservando las dimensiones')
await writeFile(path('7KiB.jxl'),small)
for (const [key, bytes, capacity] of [['original',original,14336],['7KiB',small,7168]]) {
  const { frames, hash } = await packetize(bytes,capacity+HEADER)
  if (frames.length !== 1) throw new Error('Se requiere un único símbolo')
  const { side, cells } = laserMatrix(frames[0])
  const png = new PNG({width:side*8,height:side*8})
  for(let y=0;y<side*8;y++) for(let x=0;x<side*8;x++){
    const k=(y*side*8+x)*4
    const value=cells[(y>>3)*side+(x>>3)]?0:255
    png.data[k]=png.data[k+1]=png.data[k+2]=value
    png.data[k+3]=255
  }
  await writeFile(path(key+'.png'),PNG.sync.write(png,{colorType:0}))
  console.log(key,side,bytes.length,hash)
}
