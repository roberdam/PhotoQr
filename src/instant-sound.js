// Efectos mono de corta duración. Solo el primer uso de cada efecto sintetiza el audio.
const seconds = new Map([['click', .068], ['shutter', .15], ['eject', 1.09], ['ready', .18]])
const buffers = new Map()
const playing = new Map()
const tau = 2 * Math.PI
let context, waking, muted = false, generation = 0

function synthesize(type) {
  const rate = context.sampleRate
  const audio = context.createBuffer(1, Math.ceil(rate * seconds.get(type)), rate)
  const samples = audio.getChannelData(0)

  // Impacto del mecanismo y resonancia de la carcasa, con decaimientos distintos.
  function strike(start, hz, level) {
    const offset = Math.round(start * rate)
    for (let i = offset; i < samples.length && i < offset + rate * .068; i++) {
      const t = (i - offset) / rate
      const phase = tau * hz * t
      const hit = (Math.random() * 2 - 1) * Math.exp(-t * 240)
      const body = (.56 * Math.sin(phase) + .27 * Math.sin(phase * 2.73)) * Math.exp(-t * 91)
      samples[i] += level * Math.min(1, t * 4000) * (hit + body)
    }
  }

  if (type === 'click') strike(0, 930, .075)
  if (type === 'shutter') {
    strike(0, 525, .145)
    strike(.012, 1180, .052)
    strike(.065, 345, .125)
    strike(.079, 760, .045)
  }
  if (type === 'ready') {
    for (let i = 0; i < samples.length; i++) {
      const t = i / rate
      samples[i] = .04 * Math.sin(tau * 880 * t) * Math.min(1, t * 160) * Math.exp(-t * 31)
    }
  }
  if (type === 'eject') {
    strike(0, 360, .075)
    let phase = 0, paper = 0
    const smoothing = 1 - Math.exp(-tau * 1950 / rate)
    for (let i = 0; i < samples.length; i++) {
      const t = i / rate
      const speed = Math.max(0, Math.min(1, t / .085, (1.025 - t) / .12))
      // El motor acelera, carga el papel y frena. El roce sigue el giro del rodillo.
      phase += tau * (63 + 61 * speed + 2.3 * Math.sin(tau * 5 * t)) / rate
      paper += smoothing * (Math.random() * 2 - 1 - paper)
      const motor = .017 * Math.sin(phase) + .007 * Math.sin(phase * 3)
      const gears = .006 * Math.sin(phase * 7 + .6 * Math.sin(phase))
      samples[i] += speed * (.87 + .13 * Math.sin(phase / 13)) * (motor + gears + .057 * paper)
    }
    strike(1.008, 430, .085)
  }
  return audio
}

// Llamar desde el gesto del usuario antes de esperar a la cámara o al códec.
export function unlockSound() {
  if (muted) return
  try {
    if (!context || context.state === 'closed') {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!Audio) return
      context = new Audio()
      buffers.clear()
      waking = undefined
    }
    if (context.state !== 'running' && !waking) {
      waking = context.resume().catch(() => {}).finally(() => { waking = undefined })
    }
  } catch { /* La captura también funciona sin permiso de audio. */ }
}

function stop(source) {
  source.onended = null
  try { source.stop() } catch { /* Ya terminó. */ }
  source.disconnect()
}

export function muteSound(mutedValue) {
  muted = Boolean(mutedValue)
  if (!muted) return
  generation++
  for (const source of playing.values()) stop(source)
  playing.clear()
}

export function sound(type) {
  if (muted || !seconds.has(type)) return
  unlockSound()
  const ticket = generation, time = Date.now()
  function play() {
    if (muted || ticket !== generation || context?.state !== 'running' || Date.now() - time > 300) return
    let source
    try {
      if (!buffers.has(type)) buffers.set(type, synthesize(type))
      if (playing.has(type)) stop(playing.get(type))
      source = context.createBufferSource()
      source.buffer = buffers.get(type)
      source.onended = () => {
        source.disconnect()
        if (playing.get(type) === source) playing.delete(type)
      }
      source.connect(context.destination)
      source.start()
      playing.set(type, source)
    } catch { source?.disconnect() }
  }
  if (waking) waking.then(play)
  else play()
}
