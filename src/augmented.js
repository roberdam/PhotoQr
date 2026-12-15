import { scan } from './instant-film.js'
import { preview, display } from './image.js'
import { laserMatrix } from './laser.js'
import { homography, projector, trackPaper } from './optics.js'

function place(canvas, pose, frame) {
  let points=pose.corners
  if(pose.side) {
    // Los centros de las dianas están 20 módulos hacia adentro.
    const s=pose.side, project=projector(points,s-40)
    points=[project(0,0),project(s,0),project(s,s),project(0,s)]
  }
  const box=canvas.parentElement
  const sx=box.clientWidth/frame.width, sy=box.clientHeight/frame.height
  const {ax,ay,bx,by,g,h,a}=homography(points)
  const matrix=[ax*sx/512,ay*sy/512,0,g/512,bx*sx/512,by*sy/512,0,h/512,
    0,0,1,0,a.x*sx,a.y*sy,0,1]
  if(!matrix.every(Number.isFinite)) return false
  canvas.style.transform='matrix3d('+matrix.join(',')+')'
  canvas.hidden=false
  return true
}

// Recortar exactamente la parte visible del video (object-fit: cover).
function capture(video,ctx,limit) {
  const ratio=video.clientWidth/video.clientHeight
  const w=Math.min(video.videoWidth,video.videoHeight*ratio), h=w/ratio
  const k=Math.min(1,limit/Math.max(w,h))
  const width=Math.round(w*k), height=Math.round(h*k)
  if(ctx.canvas.width!==width) ctx.canvas.width=width
  if(ctx.canvas.height!==height) ctx.canvas.height=height
  ctx.drawImage(video,(video.videoWidth-w)/2,(video.videoHeight-h)/2,w,h,0,0,width,height)
  return ctx.getImageData(0,0,width,height)
}

export async function augmentedView(video,canvas,active,report) {
  const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
  let shot, matrix, visible=false, lastSeen=0, misses=0
  report(null)
  while(active()) {
    const pose={}
    try {
      const frame=capture(video,ctx,matrix && misses<2 ? (matrix.side===432 ? 2400 : 1920) : 3240)
      if(matrix && misses<2) {
        pose.side=matrix.side
        pose.corners=trackPaper(frame,matrix)
      }
      else {
        const proof=await scan(frame,pose)
        if(!active()) break
        if(proof.hash!==shot?.hash) {
          canvas.hidden=true
          if(visible) report(null)
          visible=false
          const pixels=await preview(proof.bytes)
          if(!active()) break
          if(!pixels) throw new Error()
          display(canvas,pixels)
          canvas.hidden=true
          shot=proof
        }
        matrix=pose.side ? laserMatrix(proof.frame) : null
      }
      if(pose.corners && place(canvas,pose,frame)) {
        lastSeen=performance.now()
        misses=0
        if(!visible) report(shot)
        visible=true
      } else misses++
    } catch { misses++ }
    if(!active()) break
    if(visible && performance.now()-lastSeen>200) {
      canvas.hidden=true
      visible=false
      report(null)
    }
    await new Promise(resolve=>setTimeout(resolve,visible?16:110))
  }
}
