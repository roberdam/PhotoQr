import { augmentedView } from './augmented.js'
import { Volume2, VolumeX, createElement } from 'lucide'
import { expose, develop, developFile } from './instant-film.js'
import { sound, muteSound, unlockSound } from './instant-sound.js'
import { display, loadImage, resize } from './image.js'
import { png, save } from './qr.js'
import { t, locale, onLanguageChange, translateError } from './i18n.js'

const $ = id => document.getElementById(id)
const select = css => document.querySelector(css)
const studio = $('studio')
const video = $('camVideo')
const sample = $('camSample')
const demoURL = sample.src
const sizes = {laser7:108.37,laser14:146.30,dense:62.65}
const tones = [
  [['NATURAL','NATURAL'],'none',0],
  [['CÁLIDO','WARM'],'sepia(.24) saturate(1.22) contrast(1.05)',56],
  [['B Y N','B&W'],'grayscale(1) contrast(1.12)',-56]
]
const kinds = {
  demo:['DEMO','DEMO'], file:['ARCHIVO','FILE'],
  live:['EN VIVO','LIVE'], connecting:['CONECTANDO','CONNECTING']
}
const stages = {
  encoding:['Preparando la película…','Preparing the film…'],
  printing:['Creando el código…','Creating the code…'],
  verifying:['Verificando la copia…','Verifying the print…']
}
const captions = {
  sunset:['Atardecer','Sunset'], coast:['En la costa','By the sea'],
  developed:['Foto revelada','Developed photo']
}
const sleep = ms => new Promise(resolve=>setTimeout(resolve, ms))
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const n = value => String(value).padStart(2,'0')
const format = (x,digits=0) => x.toLocaleString(locale(),{minimumFractionDigits:digits, maximumFractionDigits:2})
const fileName = shot => 'PhotoQr-' + shot.hash.slice(0,9)
const stopStream = media => media?.getTracks().forEach(t=>t.stop())
let film = 0, muted = false, kind = 'demo', facing = 'environment', mirror = false
let room = false, processing = false, cameraRequest = 0, scannerRequest = 0
let serial = 0, last, proof, shown, demo, toastTimer, developId = 0
let notice, scanMessage, exposureStage
const roll = []

const messageText = value => Array.isArray(value) ? t(...value) : translateError(value)
function notify(message) {
  clearTimeout(toastTimer)
  notice=message
  $('studioNote').textContent=notice ? messageText(notice) : ''
  $('studioNote').hidden=!notice
  if (notice) toastTimer=setTimeout(()=>notify(),5200)
}
function scannerHint(message) {
  scanMessage=message
  $('scanHint').textContent=messageText(scanMessage)
}
function controls() {
  const pending = kind==='connecting'
  $('camShutter').disabled=processing || pending || (!video.srcObject && !sample.naturalWidth)
  for(const id of ['liveBtn','camFlip','fromFile','filmTone','filmSize','frameGrid','stackBtn','openCopy','rollBtn','settingsBtn','toRoom','toCamera','loadPaper','scanPaper','viewAR']) {
    $(id).disabled=processing
  }
  $('indicator').textContent=processing?t('OCUPADA','BUSY'):pending?t('ESPERÁ','WAIT'):t('LISTA','READY')
  select('.camera-wrap').dataset.busy=processing
  $('captureKind').textContent=t(...kinds[kind])
  $('liveLabel').textContent = pending?t('Cancelar','Cancel'):video.srcObject?t('Apagar cámara','Turn off camera'):t('Activar cámara','Turn on camera')
  const measure = video.srcObject ? Math.min(video.videoWidth,video.videoHeight) : Math.min(sample.naturalWidth,sample.naturalHeight)
  $('frameSize').textContent=measure ? measure+' × '+measure+' px' : ''
  const size=format(sizes[$('filmSize').value],2)+' mm'
  studio.querySelectorAll('.measure').forEach(el=>{ el.textContent=size })
  $('deskHint').textContent=room?t('Cargá una foto del código o escanealo de frente.','Load a photo of the code or scan it straight on.'):
    kind==='demo'?t('Probá con la foto de muestra o activá la cámara.','Try the sample photo or turn on the camera.'):
      t('Código impreso de '+size+' por lado · Encuadre cuadrado','Printed code size · '+size+' per side · Square frame')
}
function rest() {
  processing=false
  $('firing').hidden=true
  $('camShutter').classList.remove('pushed')
  select('.ejected').hidden=true
  controls()
}
function stopCamera() {
  cameraRequest++
  stopStream(video.srcObject)
  video.srcObject=null
  video.hidden=true
  sample.hidden=false
  mirror=false
  select('.glass').style.setProperty('--flip',1)
  kind=sample.src===demoURL?'demo':'file'
  controls()
}
async function startCamera() {
  stopCamera()
  const id=++cameraRequest
  kind='connecting'
  controls()
  notify()
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error()
    const media=await navigator.mediaDevices.getUserMedia({
      video:{facingMode:{ideal:facing},width:{ideal:1920},height:{ideal:1440}},audio:false
    })
    if (id!==cameraRequest || document.hidden) { stopStream(media);return }
    video.srcObject=media
    video.hidden=false
    await video.play()
    if (id!==cameraRequest) return
    const actual=media.getVideoTracks()[0]
    mirror=(actual.getSettings?.().facingMode || facing)==='user'
    actual.onended=()=>{if(id===cameraRequest) stopCamera()}
    select('.glass').style.setProperty('--flip',mirror?-1:1)
    sample.hidden=true
    kind='live'
    controls()
  } catch {
    if(id!==cameraRequest) return
    stopCamera()
    notify(['No se pudo abrir la cámara. Revisá el permiso y usá HTTPS o localhost. También podés cargar una foto.',
      'Couldn’t open the camera. Check camera permissions and use HTTPS or localhost. You can also load a photo.'])
  }
}
let arShot
function stopScanner() {
  arShot=null
  $('arPhoto').hidden=$('arOpen').hidden=true
  $('arPhoto').width=0
  scannerRequest++
  const screen=$('readVideo')
  stopStream(screen.srcObject)
  screen.srcObject=null
}
function stopAll() {stopCamera();stopScanner()}
addEventListener('pagehide',stopAll)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden) {
    stopAll()
    $('readDialog').close()
  }
})
// El carrete conserva la fecha o la clave original para volver a rotular cada copia.
function caption({title}) {
  if (!(title instanceof Date)) return t(...captions[title])
  const day=n(title.getDate()), month=n(title.getMonth()+1)
  return t(day+'.'+month+'.',month+'/'+day+'/')+title.getFullYear()+'   '+n(title.getHours())+':'+n(title.getMinutes())
}
function stamp({number}) {
  return t('N° ','No. ')+n(number)
}
function pack(result,title) {
  return {...result,title,number:++serial}
}
function labelPhoto(shot,nameId,stampId,containerId=nameId) {
  const text=caption(shot)
  $(nameId).textContent=text
  $(containerId).classList.toggle('long',text.length>12)
  $(stampId).textContent=stamp(shot)
}
function previewCanvas(target,pixels,max=440) {
  const c=document.createElement('canvas')
  display(c,pixels)
  const side=Math.min(max, Math.max(pixels.width,pixels.height))
  target.width=target.height=side
  const ctx=target.getContext('2d')
  ctx.fillStyle='#241e18'
  ctx.fillRect(0,0,side,side)
  const factor=side/Math.max(c.width,c.height)
  ctx.drawImage(c,(side-c.width*factor)/2,(side-c.height*factor)/2,c.width*factor,c.height*factor)
}
function fileCopy(shot) {
  // Guardar solo bytes y una miniatura por foto para limitar el uso de memoria en móviles.
  const thumb=document.createElement('canvas')
  previewCanvas(thumb,shot.pixels,260)
  roll.unshift({bytes:shot.bytes,hash:shot.hash,title:shot.title,number:shot.number,thumb,key:shot.key})
  if(roll.length>8) roll.pop()
  $('rollCount').textContent=roll.length
  last=shot
  $('golden').hidden=true
  previewCanvas($('latest'),shot.pixels)
  $('latest').hidden=false
  labelStack()
}
function labelStack() {
  labelPhoto(last,'stackName','stackCount','stackBtn')
  $('copyLabel').textContent=t('Última toma','Latest shot')
  $('stackBtn').ariaLabel=t('Ver código de la última toma','View the code for the latest shot')
  $('stackBtn').title=t('Ver última toma','View latest shot')
}
function drawCode(target,source,size=source.width) {
  target.width=target.height=size
  target.getContext('2d').drawImage(source,0,0,size,size)
}
async function testShot() {
  await $('golden').decode()
  demo??=expose($('golden'),'laser7').then(result=>({...result,title:'sunset',number:0,demo:true}))
    .catch(error=>{demo=null;throw error})
  return demo
}
function labelProof(shot) {
  labelPhoto(shot,'proofTitle','proofStamp')
  const details=(shot.key==='dense'?'QR':t('Láser','Laser'))+' · '+format(shot.bytes.length)+' B · '+format(shot.mm,2)+' mm'
  $('codeInfo').textContent=details
  $('printLabel').textContent=details+t(' · 600 ppp',' · 600 dpi')
  const prompt=document.createElement('span')
  prompt.id='proofPrompt'
  prompt.textContent=t('Tocá el código para ampliarlo','Tap the code to zoom in')
  $('codeInfo').append(prompt)
}
function showCode(shot) {
  proof=shot
  drawCode($('proofCode'),shot.code,Math.min(1050,shot.code.width))
  labelProof(shot)
  $('printDialog').showModal()
}
async function copy() {
  try {
    processing=true
    controls()
    showCode(last || await testShot())
  } catch(error) {notify(error)}
  finally { rest() }
}
async function shoot() {
  if(room || $('camShutter').disabled || !document.body.classList.contains('studio-open')) return
  notify()
  unlockSound()
  processing=true
  controls()
  const live=Boolean(video.srcObject)
  try {
    $('camShutter').classList.add('pushed')
    $('focusFlash').classList.add('flash')
    sound('shutter')
    const title=kind==='demo'?'coast':new Date()
    const data=await expose(live?video:sample,$('filmSize').value,{
      mirror,filter:tones[film][1],onStage(stage) {
        $('firing').hidden=false
        exposureStage=stage
        $('firing').textContent=t(...stages[exposureStage])
      }
    })
    if (live) stopCamera()
    const shot=pack(data,title)
    fileCopy(shot)
    $('firing').hidden=true
    $('camShutter').classList.remove('pushed')
    drawCode($('flyingCode'),shot.code,500)
    select('.ejected').hidden=false
    sound('eject')
    if (!reduced()) await sleep(910)
    showCode(shot)
  } catch(e) {
    notify(e.message ? e : ['No se pudo procesar la foto. Probá con otro formato.','Couldn’t process the photo. Try another format.'])
  } finally {
    $('focusFlash').classList.remove('flash')
    rest()
  }
}
function mode(inRoom) {
  room=inRoom
  studio.classList.toggle('dark',room)
  $('instantCamera').hidden=room
  $('darkroom').hidden=!room
  $('toRoom').setAttribute('aria-pressed',room)
  $('toCamera').setAttribute('aria-pressed',!room)
  if(room) stopCamera()
  else {developId++;stopScanner()}
  controls()
  window.scrollTo(0,0)
}
function labelRoom(shot) {
  labelPhoto(shot,'roomLabel','roomNumber')
  $('roomStatus').textContent=$('filmPhoto').dataset.ready==='true'
    ? t('FOTO VERIFICADA','PHOTO VERIFIED') : t('REVELANDO…','DEVELOPING…')
  $('roomStats').textContent=shot.pixels.width+' × '+shot.pixels.height+' px · '+format(shot.bytes.length)+' B'
}
function showPhoto(shot) {
  shown=shot
  const ticket=++developId
  const film=$('filmPhoto')
  $('roomWait').hidden=true
  film.dataset.ready='false'
  film.classList.remove('developing')
  select('.hanging').classList.remove('swing')
  $('bath').className=''
  display($('roomCanvas'),shot.pixels)
  labelRoom(shot)
  $('roomLed').classList.add('wait')
  $('savePrint').disabled=$('saveJXL').disabled=$('seeBack').disabled=true
  void film.offsetWidth
  film.classList.add('developing')
  select('.hanging').classList.add('swing')
  $('bath').className='run'
  setTimeout(()=>{
    if (ticket!==developId) return
    film.dataset.ready='true'
    film.classList.remove('developing')
    labelRoom(shot)
    $('roomStats').title='SHA-256 '+shot.hash
    $('roomLed').classList.remove('wait')
    $('bath').className='done'
    $('savePrint').disabled=$('saveJXL').disabled=$('seeBack').disabled=false
    sound('ready')
  },reduced()?0:3420)
}
async function reveal(shot) {
  mode(true)
  if(shot) {showPhoto(shot);return}
  const id=++developId
  $('roomWait').hidden=false
  $('savePrint').disabled=$('saveJXL').disabled=$('seeBack').disabled=true
  try {
    const example=await testShot()
    if(id===developId) showPhoto(example)
  } catch(e) { if(id===developId) notify(e) }
}
async function receive(task,fromRoll=null) {
  if(processing) return
  processing=true
  controls()
  notify(['Leyendo el código…','Reading the code…'])
  try {
    const result=await task()
    const shot=fromRoll?{...result,title:fromRoll.title,number:fromRoll.number}:pack(result,'developed')
    if(!fromRoll) fileCopy(shot)
    notify()
    await reveal(shot)
  } catch(e) {
    notify(e)
  } finally {rest()}
}
async function scanLive(ar=false) {
  $('readDialog').classList.toggle('ar-mode',ar)
  const screen=$('readVideo')
  $('readDialog').showModal()
  scannerHint(['Enfocá de frente las cuatro esquinas del código.','Face the code straight on and keep all four corners in view.'])
  const id=++scannerRequest
  const canvas=document.createElement('canvas')
  try {
    const media=await navigator.mediaDevices.getUserMedia({video:{
      facingMode:{ideal:'environment'},width:{ideal:3840},height:{ideal:2160}
    },audio:false})
    if(id!==scannerRequest || !$('readDialog').open) {stopStream(media);return}
    screen.srcObject=media
    await screen.play()
    if (ar) {
      await augmentedView(screen,$('arPhoto'),()=>id===scannerRequest && $('readDialog').open, shot=>{
        arShot=shot
        $('arOpen').hidden=!shot
        scannerHint(shot ? ['Foto verificada','Photo verified'] :
          ['Acercate hasta ver las cuatro esquinas del código.','Move closer and keep all four corners in view.'])
      })
      return
    }
    let rounds=0
    while(id===scannerRequest && $('readDialog').open) {
      try {
        const data=await develop(resize(screen,3240,canvas))
        if(id!==scannerRequest || !$('readDialog').open) break
        $('readDialog').close()
        stopScanner()
        await receive(()=>Promise.resolve(data))
        break
      } catch(e) {
        if (++rounds >= 6) scannerHint(e)
      }
      await sleep(285)
    }
  } catch {
    if(id===scannerRequest) scannerHint(['Sin acceso a la cámara. Usá HTTPS o localhost y revisá los permisos.',
      'Camera access unavailable. Use HTTPS or localhost and check camera permissions.'])
  }
}
async function savePhoto() {
  const shot=shown
  const canvas=document.createElement('canvas')
  canvas.width=1200
  canvas.height=1416
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#faf8f0'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  const print=document.createElement('canvas')
  previewCanvas(print,shot.pixels,1056)
  ctx.drawImage(print,72,72,1056,1056)
  ctx.fillStyle='#292520'
  await document.fonts.load('600 104px Notes')
  ctx.save()
  ctx.translate(102,1310)
  ctx.rotate(-.045)
  ctx.font='600 104px Notes'
  ctx.fillText(caption(shot),0,0,745)
  ctx.restore()
  ctx.fillStyle='#675c51'
  ctx.font='500 43px Meter'
  ctx.fillText(stamp(shot),960,1299)
  save(await png(canvas),fileName(shot)+'-instant.png')
}
function printCode() {
  const shot=proof
  $('printDialog').close()
  drawCode($('sheetCode'),shot.code)
  $('sheetCode').style.width=shot.mm+'mm'
  document.body.classList.add('print-photo')
  window.print()
}
addEventListener('afterprint',()=>{
  if(!document.body.classList.contains('print-photo')) return
  document.body.classList.remove('print-photo')
  $('sheetCode').width=0
  if(proof && !select('dialog[open]')) showCode(proof)
})

function renderRoll() {
  const panel=$('rollItems')
  panel.replaceChildren()
  if(!roll.length) {
    const p=document.createElement('p')
    p.textContent=t('Todavía no hay tomas. Probá el disparador rojo.','No photos yet. Try the red shutter button.')
    p.style.gridColumn='1/-1'
    panel.append(p)
  }
  for(const item of roll) {
    const button=document.createElement('button')
    button.className='print-paper'
    const label=document.createElement('span')
    label.textContent=stamp(item)
    button.append(item.thumb,label)
    button.onclick=async()=>{
      $('roll').close()
      processing=true
      controls()
      try {
        const data=await developFile(new File([item.bytes],'copia.jxl',{type:'image/jxl'}),item.key)
        showCode({...data,number:item.number,title:item.title})
      } catch(e) {notify(e)}
      finally {rest()}
    }
    panel.append(button)
  }
}
function labelSpeaker() {
  $('speaker').ariaLabel=$('speaker').title=muted?t('Activar sonido','Unmute sound'):t('Silenciar sonido','Mute sound')
}
function labelSource() {
  sample.alt=sample.src===demoURL?t('Furgoneta junto al mar, foto de demostración','Van by the sea, sample photo'):
    t('Foto seleccionada','Selected photo')
}
function localizeStudio() {
  controls()
  labelSpeaker()
  labelSource()
  $('toneName').textContent=t(...tones[film][0])
  if(notice) $('studioNote').textContent=messageText(notice)
  if(scanMessage) scannerHint(scanMessage)
  if(exposureStage) $('firing').textContent=t(...stages[exposureStage])
  if(last) labelStack()
  if(proof) labelProof(proof)
  if(shown) labelRoom(shown)
  if($('roll').open) renderRoll()
}
export function startStudio({tools,home}) {
  function openStudio() {
    home()
    document.body.classList.add('studio-open')
    document.title='PhotoQr'
    $('sheet').classList.remove('active')
    mode(false)
  }
  function openTools() {
    stopAll()
    document.body.classList.remove('studio-open')
    window.scrollTo(0,0)
    tools()
  }
  $('goInstant').onclick=openStudio
  $('advanced').onclick=()=>{$('prefs').close();openTools()}
  const params=new URLSearchParams(location.search)
  if(params.has('papel') || params.has('tools')) openTools()
  else openStudio()
  $('toCamera').onclick=()=>{sound('click');mode(false)}
  $('toRoom').onclick=()=>{if(!room){sound('click');reveal(last || shown)}}
  $('speaker').onclick=()=>{
    muted=!muted
    muteSound(muted)
    $('speaker').replaceChildren(createElement(muted?VolumeX:Volume2))
    labelSpeaker()
    if(!muted) sound('click')
  }
  $('settingsBtn').onclick=()=>$('prefs').showModal()
  $('showGuide').onclick=()=>{$('prefs').close();$('guide').showModal()}
  $('restoreDemo').onclick=()=>{
    $('prefs').close()
    mode(false)
    stopCamera()
    sample.src=demoURL
    labelSource()
    kind='demo'
    controls()
  }
  $('deskHelp').onclick=()=>$('guide').showModal()
  $('rollBtn').onclick=()=>{renderRoll();$('roll').showModal()}
  studio.querySelectorAll('.quit').forEach(el=>el.onclick=()=>el.closest('dialog').close())
  studio.querySelectorAll('dialog').forEach(d=>d.onclick=e=>{
    if(e.target!==d) return
    const b=d.getBoundingClientRect()
    if(e.clientX<b.left || e.clientX>b.right || e.clientY<b.top || e.clientY>b.bottom) d.close()
  })
  $('liveBtn').onclick=()=>{
    sound('click')
    if(video.srcObject || kind==='connecting') stopCamera()
    else startCamera()
  }
  $('camFlip').onclick=()=>{
    sound('click')
    facing=facing==='environment'?'user':'environment'
    startCamera()
  }
  $('filmTone').onclick=()=>{
    film=(film+1)%tones.length
    const [name,filter,angle]=tones[film]
    select('.dial-face').style.rotate=angle+'deg'
    select('.glass').style.setProperty('--film-filter',filter)
    $('toneName').textContent=t(...name)
    sound('click')
  }
  $('frameGrid').onclick=()=>{
    $('frameGrid').setAttribute('aria-pressed',select('.glass').classList.toggle('grid-on'))
    sound('click')
  }
  $('filmSize').onchange=()=>{controls();sound('click')}
  $('fromFile').onclick=()=>$('incoming').click()
  $('incoming').onchange=async e=>{
    const file=e.target.files[0]
    e.target.value=''
    if(!file) return
    stopCamera()
    if(file.size>32*1024*1024) return notify(['La foto supera el máximo de 32 MiB.','The photo exceeds the 32 MiB limit.'])
    try {
      await loadImage(file)
      const src=URL.createObjectURL(file)
      sample.src=src
      try {await sample.decode()} finally {URL.revokeObjectURL(src)}
      labelSource()
      kind='file'
      controls()
    } catch {
      sample.src=demoURL
      labelSource()
      kind='demo'
      controls()
      notify(['No pude abrir la foto. Probá con JPG, PNG o WebP.','Couldn’t open the photo. Try a JPG, PNG or WebP image.'])
    }
  }
  video.onresize=controls
  sample.onload=controls
  sample.onerror=()=>notify(['No se pudo abrir la imagen. Activá la cámara o seleccioná un archivo.',
    'Couldn’t open the image. Turn on the camera or choose a file.'])
  $('camShutter').onclick=shoot
  $('stackBtn').onclick=$('openCopy').onclick=copy
  $('developShot').onclick=()=>{
    $('printDialog').close()
    sound('click')
    reveal(proof)
  }
  $('saveCode').onclick=async()=>{
    const item=proof
    save(await png(item.code),fileName(item)+t('-codigo.png','-code.png'))
  }
  $('zoomButton').onclick=()=>{
    drawCode($('zoomCanvas'),proof.code)
    $('zoomCode').showModal()
  }
  $('zoomClose').onclick=()=>$('zoomCode').close()
  $('zoomCode').onclose=()=>{ $('zoomCanvas').width=0 }
  $('paperPrint').onclick=printCode
  $('readPaper').onchange=e=>{
    const file=e.target.files[0]
    e.target.value=''
    if(file) receive(()=>developFile(file))
  }
  $('loadPaper').onclick=()=>$('readPaper').click()
  $('scanPaper').onclick=()=>scanLive()
  $('viewAR').onclick=()=>scanLive(true)
  $('arOpen').onclick=()=>{
    const shot=arShot
    if(!shot) return
    $('readDialog').close()
    stopScanner()
    receive(()=>developFile(new File([shot.bytes],'photo.jxl'),shot.key))
  }
  $('scanFallback').onclick=()=>{$('readDialog').close();$('readPaper').click()}
  $('readDialog').onclose=stopScanner
  $('saveJXL').onclick=()=>save(shown.bytes,fileName(shown)+'.jxl','image/jxl')
  $('savePrint').onclick=()=>savePhoto().catch(()=>notify(['No se pudo guardar la copia. Probá descargar el JPEG XL.',
    'Couldn’t save the print. Try downloading the JPEG XL file.']))
  $('seeBack').onclick=()=>showCode(shown)
  document.addEventListener('keydown',e=>{
    if(!document.body.classList.contains('studio-open') || select('dialog[open]') || e.repeat) return
    if(e.code==='Space' && !e.target.closest('button,select,input')) { e.preventDefault();shoot() }
  })
  localizeStudio()
  onLanguageChange(localizeStudio)
}
