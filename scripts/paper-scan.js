// Simulaciones sintéticas sin hardware. Ejecutar con node scripts/paper-scan.js.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PNG } from 'pngjs'
import { Collector } from '../src/protocol.js'
import { readLaser } from '../src/laser.js'

function capture(png,ppm,tilt,distort,spread) {
  const side=png.width/8, size=Math.round(ppm*side)
  const width=Math.round(size*1.45), height=Math.round(size*1.4)
  const data=new Uint8ClampedArray(width*height*4)
  const a=Math.PI*tilt/180, r=Math.cos(a), s=Math.sin(a)
  let random=7
  for(let y=0;y<height;y++) for(let x=0;x<width;x++){
    const dx=(x-width/2)/size,dy=(y-height/2)/size
    const u=dx*r+dy*s,v=-dx*s+dy*r
    const k=(1+distort*(u*u+v*v))/(1+0.096*v+0.04*u)
    const fx=png.width*(.5+u*k),fy=png.height*(.5+v*k)
    let sum=0
    for(const j of [-1,0,1]) for(const i of [-1,0,1]) {
      const col=Math.floor(fx+i*4/ppm),row=Math.floor(fy+j*4/ppm)
      const white=col<0||row<0||col>=png.width||row>=png.height||png.data[4*(png.width*row+col)]>0
      sum+=white?1:0
    }
    random=(Math.imul(random,1664525)+1013904223)>>>0
    const light=.85+.15*dx-.10*dy
    const gray=(32+Math.max(0,sum/9-spread)*211)*light+(random/2**32-.5)*10
    const offset=4*(y*width+x)
    data[offset]=data[offset+1]=data[offset+2]=gray
    data[offset+3]=255
  }
  return {data,width,height}
}
for (const name of ['7KiB','original']) {
  const prefix='output/laser/Atardecer-'+name
  const bytes=await readFile(prefix+'.jxl')
  const png=PNG.sync.read(await readFile(prefix+'.png'))
  for (const [scale,angle,distort,spread] of [[4,12,0,0],[4,22,.014,.08],[5,76,-.016,.12],[3,161,.01,.05],[2.5,-12,0,.12]]) {
    const frame=readLaser(capture(png,scale,angle,distort,spread))
    if(frame) {
      const result=await new Collector().add(frame)
      assert.deepEqual(Buffer.from(result.bytes),bytes)
    }
    console.log(name,scale,angle,distort,spread,frame?'OK':'sin lectura')
  }
}
