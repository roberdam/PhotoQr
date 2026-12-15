// Lector de matrices de papel. No supone un recorte exacto ni una orientación fija.
function threshold({ width: w, height: h, data }) {
  const ink = new Uint8Array(w * h)
  // Umbral local simple. Los datos blanqueados dan zonas claras y oscuras en cada bloque.
  for (let y = 0; y < h; y += 64) for (let x = 0; x < w; x += 64) {
    const bottom = Math.min(y+64, h), right = Math.min(x+64, w)
    let min = 255, max = 0
    for (let j = y; j < bottom; j++) for (let i = j*w+x, end=j*w+right; i<end; i++) {
      const p = 4*i
      const v = (data[p]+2*data[p+1]+data[p+2]) >> 2
      ink[i] = v
      if (v < min) min = v
      if (v > max) max = v
    }
    const level = max - min >= 48 ? (min+max)*.5 : 112
    for (let j = y; j < bottom; j++) for (let i = j*w+x,end=j*w+right; i<end; i++) {
      ink[i] = ink[i] < level
    }
  }
  return ink
}

// Centroide subpíxel del islote negro central, aislado por un anillo blanco.
// Marca solo el componente actual y deshace las marcas incluso si no cabe.
function component(ink, w, x, y, queue, max) {
  const first = Math.floor(y)*w+Math.floor(x)
  if (ink[first] !== 1) return null
  let end=1, sx=0, sy=0
  queue[0]=first
  ink[first]=2
  const steps = [-1,1,-w,w]
  max = Math.min(max,queue.length-4)
  for (let i=0;i<end && end<=max;i++) {
    const p=queue[i]
    sx += p%w + .5
    sy += Math.floor(p/w) + .5
    for (const step of steps) {
      const q=p+step
      if (ink[q]===1) {
        ink[q]=2
        queue[end++]=q
      }
    }
  }
  for(let i=0;i<end;i++) ink[queue[i]]=1
  return end>max ? null : { x:sx/end, y:sy/end, area:end }
}

// Compara anillos a lo largo de doce radios. El paso puede variar según el
// ángulo por la perspectiva o la inclinación de la cámara.
function ringScore(ink,w,center,pitch) {
  let score=0
  for (let k=0;k<12;k++) {
    const theta=k*Math.PI/6
    const dx=Math.cos(theta)*pitch, dy=Math.sin(theta)*pitch
    for (const factor of [1,.95,1.05,.9,1.1,.85,1.15,.8,1.2,.75,1.25]) {
      let correct=0
      for(let r=3;r<=11;r+=2) {
        const x=Math.floor(center.x+dx*r*factor)
        const y=Math.floor(center.y+dy*r*factor)
        if (ink[y*w+x] === +(r===5 || r===9)) correct++
      }
      if(correct===5) { score++; break }
    }
  }
  return score
}

function locate(ink,w,h,queue) {
  const found=[]
  const edges=new Int32Array(11)
  for (let y=12;y<h-12;y+=2) {
    const row=y*w
    let n=0
    for(let x=1;x<w;x++) {
      if (ink[row+x]===ink[row+x-1]) continue
      edges[n%11]=x
      n++
      if(n<10 || ink[row+x]!==0) continue
      const first=n-10
      const left=edges[first%11]
      const span=x-left
      if(span<33 || span>Math.min(w,h)*.11) continue
      const unit=span/10
      const mid=edges[(first+4)%11], stop=edges[(first+5)%11]
      if(stop-mid < unit*1.05 || stop-mid>unit*2.65) continue
      let consistent=true
      for(let j=0;j<9;j++) {
        if(j===4) continue
        const len=edges[(first+j+1)%11]-edges[(first+j)%11]
        if(len<unit*.48 || len>unit*1.65) {consistent=false;break}
      }
      if(!consistent) continue
      const cx=(mid+stop)/2
      if(found.some(p=>Math.abs(p.x-cx)<unit*2 && Math.abs(p.y-y)<unit*2)) continue
      const scale=unit/2
      const center=component(ink,w,cx,y,queue,scale*scale*30)
      if(!center || center.area<scale*scale*6 || Math.abs(center.y-y)>unit*1.5) continue
      const pitch=Math.sqrt(center.area/12)
      const score=ringScore(ink,w,center,pitch)
      if(score>=10) found.push({...center,score,pitch})
      if(found.length>20) return []
    }
  }
  return found.sort((a,b)=>b.score-a.score || b.area-a.area).slice(0,8)
}

function* quads(points) {
  for(let i=0;i<points.length-3;i++) for(let j=i+1;j<points.length-2;j++)
    for(let k=j+1;k<points.length-1;k++) for(let l=k+1;l<points.length;l++) {
      const corners=[points[i],points[j],points[k],points[l]]
      const mx=corners.reduce((s,p)=>s+p.x,0)/4
      const my=corners.reduce((s,p)=>s+p.y,0)/4
      corners.sort((a,b)=>Math.atan2(a.y-my,a.x-mx)-Math.atan2(b.y-my,b.x-mx))
      const lengths=corners.map((p,m)=>{
        const q=corners[(m+1)%4]
        return Math.hypot(p.x-q.x,p.y-q.y)/Math.sqrt(p.pitch*q.pitch)
      })
      if(Math.min(...lengths)<190 || Math.max(...lengths)>560 ||
          Math.max(...lengths)>1.65*Math.min(...lengths)) continue
      yield { corners, estimate:lengths.reduce((a,b)=>a+b,0)/4 }
    }
}

// Homografía que lleva los cuatro centros conocidos a sus posiciones en la foto.
export function homography([a,b,c,d]) {
  const x1=b.x-c.x,x2=d.x-c.x,x3=a.x-b.x+c.x-d.x
  const y1=b.y-c.y,y2=d.y-c.y,y3=a.y-b.y+c.y-d.y
  const det=x1*y2-y1*x2
  const g=(x3*y2-y3*x2)/det, h=(x1*y3-y1*x3)/det
  const ax=b.x*(1+g)-a.x, bx=d.x*(1+h)-a.x
  const ay=b.y*(1+g)-a.y, by=d.y*(1+h)-a.y
  return {ax,ay,bx,by,g,h,a}
}
export function projector(corners,size) {
  const {ax,ay,bx,by,g,h,a}=homography(corners)
  return (x,y)=>{
    const u=(x-20)/size, v=(y-20)/size
    const z=1+g*u+h*v
    return {x:(a.x+ax*u+bx*v)/z,y:(a.y+ay*u+by*v)/z}
  }
}

// Cada marca cuadrada intermedia ajusta el error local de la lente o del papel.
function offsets(ink,w,project,intervals,queue) {
  const nodes=[]
  let valid=0
  for(let j=0;j<=intervals;j++) for(let i=0;i<=intervals;i++) {
    const x=20+i*56, y=20+j*56
    const p=project(x,y),r=project(x+1,y),s=project(x,y+1)
    const area=Math.abs((r.x-p.x)*(s.y-p.y)-(s.x-p.x)*(r.y-p.y))
    const node={x:0,y:0}
    nodes.push(node)
    if(!(i%intervals || j%intervals)) continue
    for (const [dx,dy] of [[0,0],[-2,0],[2,0],[0,2],[0,-2],[-2,-2],[-2,2],[2,2],[2,-2]]) {
      const q=project(x+dx,y+dy)
      const center=component(ink,w,q.x,q.y,queue,area*26)
      if(!center || center.area<area*10) continue
      if(Math.hypot(center.x-p.x,center.y-p.y)>Math.sqrt(area)*3.6) continue
      node.x=center.x-p.x
      node.y=center.y-p.y
      valid++
      break
    }
  }
  return {nodes,valid}
}

function sample(ink,w,side,project,nodes,intervals) {
  const grid=new Uint8Array(side*side)
  for (let y=8;y<side-8;y++) {
    const v=(y+.5-20)/56
    const j=Math.max(0,Math.min(intervals-1,Math.floor(v)))
    const dy=v-j
    for (let x=8;x<side-8;x++) {
      const u=(x+.5-20)/56
      const i=Math.max(0,Math.min(intervals-1,Math.floor(u)))
      const dx=u-i
      const n=j*(intervals+1)+i
      const a=nodes[n], b=nodes[n+1], c=nodes[n+intervals+1], d=nodes[n+intervals+2]
      const p=project(x+.5,y+.5)
      const px=p.x + (1-dy)*(a.x*(1-dx)+b.x*dx)+dy*(c.x*(1-dx)+d.x*dx)
      const py=p.y + (1-dy)*(a.y*(1-dx)+b.y*dx)+dy*(c.y*(1-dx)+d.y*dx)
      grid[y*side+x]=ink[Math.floor(py)*w+Math.floor(px)]
    }
  }
  return grid
}

export function* samplePaper(image,specs) {
  const {width:w,height:h}=image
  if(Math.min(w,h)<560) return
  const ink=threshold(image)
  const queue=new Int32Array(16384)
  const points=locate(ink,w,h,queue)
  for(const {corners,estimate} of quads(points)) {
    const distance=s=>Math.abs(s.side-40-estimate)
    for(const spec of [...specs].sort((a,b)=>distance(a)-distance(b))) {
      const {side,intervals}=spec
      const project=projector(corners,side-40)
      const {nodes,valid}=offsets(ink,w,project,intervals,queue)
      if(valid < intervals*intervals*.50) continue
      yield {spec,corners,grid:sample(ink,w,side,project,nodes,intervals)}
    }
  }
}

// Seguir las dianas sin repetir la corrección de errores ni decodificar el JXL.
// Comparamos celdas distribuidas por la matriz para identificar la foto y su giro.
export function trackPaper(image,{side,cells}) {
  const {width:w,height:h}=image
  const ink=threshold(image)
  for (const {corners,estimate} of quads(locate(ink,w,h,new Int32Array(16384)))) {
    if(Math.abs(estimate-(side-40))>side*.23) continue
    for(let rotation=0;rotation<4;rotation++) {
      const ordered=corners.map((_,i)=>corners[(i+rotation)%4])
      const project=projector(ordered,side-40)
      let hits=0
      for(let i=0;i<128;i++) {
        const x=24+(i*101)%(side-48),y=24+(i*73+i*i)%(side-48)
        const p=project(x+.5,y+.5)
        if(ink[Math.floor(p.y)*w+Math.floor(p.x)]===cells[y*side+x]) hits++
      }
      if(hits>=99) return ordered
    }
  }
}
