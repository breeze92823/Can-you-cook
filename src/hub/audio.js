// Fully synthesised audio (no files): UI + gameplay sfx, a crowd murmur, fountain
// water, birds and a cosy looping plaza tune. Starts on the first user gesture.
let ctx = null
let master, sfxBus, musicBus, ambBus, noiseBuf, fountainGain
let muted = false
let mood = 'chill'
try {
  muted = localStorage.getItem('cyc_muted') === '1'
} catch {}

const rand = (a, b) => a + Math.random() * (b - a)
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12)

function gain(v, dest) {
  const g = ctx.createGain()
  g.gain.value = v
  if (dest) g.connect(dest)
  return g
}

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume()
    return
  }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)()
  } catch {
    return
  }
  master = gain(masterTarget())
  const comp = ctx.createDynamicsCompressor()
  master.connect(comp)
  comp.connect(ctx.destination)
  sfxBus = gain(0.9, master)
  musicBus = gain(0.32 * musicVolume, master)
  ambBus = gain(0.8, master)
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const d = noiseBuf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  startAmbient()
  startMusic()
}

export function installAudioUnlock() {
  const go = () => {
    initAudio()
    if (ctx && ctx.state === 'running') {
      window.removeEventListener('pointerdown', go)
      window.removeEventListener('keydown', go)
    }
  }
  window.addEventListener('pointerdown', go)
  window.addEventListener('keydown', go)
}

// Portal master/music volume (0..1) and the ad-break hold both scale the output.
let portalVolume = 1
let musicVolume = 1
let held = false
const masterTarget = () => (muted || held ? 0 : 0.9 * portalVolume)
function applyMaster() {
  if (master) master.gain.setTargetAtTime(masterTarget(), ctx.currentTime, 0.05)
}
export function setPortalVolumes(masterVol, musicVol) {
  portalVolume = Math.max(0, Math.min(1, masterVol))
  musicVolume = Math.max(0, Math.min(1, musicVol))
  applyMaster()
  if (musicBus) musicBus.gain.setTargetAtTime(0.32 * musicVolume, ctx.currentTime, 0.05)
}
// Ad breaks mute everything without touching the player's own mute choice.
export function holdAudio(on) {
  held = on
  applyMaster()
}
export function setMuted(m) {
  muted = m
  try {
    localStorage.setItem('cyc_muted', m ? '1' : '0')
  } catch {}
  applyMaster()
}
export const isMuted = () => muted

// --- building blocks -----------------------------------------------------------
function tone({ type = 'sine', f = 440, f2 = null, dur = 0.2, g = 0.2, attack = 0.005, delay = 0, bus = null, detune = 0 }) {
  if (!ctx) return
  const t0 = ctx.currentTime + delay
  const o = ctx.createOscillator()
  const e = ctx.createGain()
  o.type = type
  o.detune.value = detune
  o.frequency.setValueAtTime(f, t0)
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur)
  e.gain.setValueAtTime(0.0001, t0)
  e.gain.exponentialRampToValueAtTime(g, t0 + attack)
  e.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  o.connect(e)
  e.connect(bus || sfxBus)
  o.start(t0)
  o.stop(t0 + dur + 0.05)
}

function noise({ dur = 0.2, g = 0.2, type = 'lowpass', f = 1000, f2 = null, q = 0.7, delay = 0, attack = 0.003, bus = null }) {
  if (!ctx) return
  const t0 = ctx.currentTime + delay
  const s = ctx.createBufferSource()
  s.buffer = noiseBuf
  const fl = ctx.createBiquadFilter()
  fl.type = type
  fl.Q.value = q
  fl.frequency.setValueAtTime(f, t0)
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t0 + dur)
  const e = ctx.createGain()
  e.gain.setValueAtTime(0.0001, t0)
  e.gain.exponentialRampToValueAtTime(g, t0 + attack)
  e.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  s.connect(fl)
  fl.connect(e)
  e.connect(bus || sfxBus)
  s.start(t0, Math.random() * 1.5)
  s.stop(t0 + dur + 0.05)
}

// --- sfx -----------------------------------------------------------------------
export const sfx = {
  click() {
    tone({ type: 'triangle', f: 520, f2: 880, dur: 0.07, g: 0.16 })
  },
  open() {
    tone({ type: 'sine', f: 400, f2: 760, dur: 0.14, g: 0.16 })
    tone({ type: 'sine', f: 600, f2: 1100, dur: 0.14, g: 0.08, delay: 0.04 })
  },
  close() {
    tone({ type: 'sine', f: 700, f2: 340, dur: 0.12, g: 0.14 })
  },
  coin() {
    tone({ type: 'square', f: 988, dur: 0.07, g: 0.07 })
    tone({ type: 'square', f: 1319, dur: 0.22, g: 0.07, delay: 0.07 })
    tone({ type: 'sine', f: 2637, dur: 0.3, g: 0.04, delay: 0.07 })
  },
  buy() {
    sfx.coin()
    ;[523, 659, 784, 1047].forEach((f, i) => tone({ type: 'triangle', f, dur: 0.25, g: 0.13, delay: 0.1 + i * 0.07 }))
  },
  error() {
    tone({ type: 'square', f: 220, dur: 0.12, g: 0.1 })
    tone({ type: 'square', f: 165, dur: 0.2, g: 0.1, delay: 0.12 })
  },
  pop() {
    tone({ type: 'sine', f: 520, f2: 180, dur: 0.12, g: 0.22 })
    noise({ dur: 0.04, g: 0.05, type: 'highpass', f: 3000 })
  },
  whoosh() {
    noise({ dur: 0.45, g: 0.18, type: 'bandpass', f: 300, f2: 2800, q: 1.2, attack: 0.12 })
  },
  bonk() {
    tone({ type: 'sine', f: 190, f2: 55, dur: 0.22, g: 0.35 })
    noise({ dur: 0.1, g: 0.2, f: 900 })
    tone({ type: 'triangle', f: 1400, f2: 700, dur: 0.12, g: 0.08, delay: 0.03 })
  },
  splat() {
    const p = rand(0.85, 1.25)
    noise({ dur: 0.22, g: 0.22, f: 1100 * p, f2: 300, q: 0.9 })
    tone({ type: 'sine', f: 240 * p, f2: 70, dur: 0.18, g: 0.2 })
  },
  squeak() {
    const b = rand(650, 950)
    tone({ type: 'sawtooth', f: b, f2: b * 1.7, dur: 0.32, g: 0.04, detune: rand(-30, 30) })
    tone({ type: 'sine', f: b * 2, f2: b * 3, dur: 0.3, g: 0.05 })
  },
  step() {
    noise({ dur: 0.05, g: 0.07, type: 'bandpass', f: rand(1800, 2600), q: 1.4 })
    tone({ type: 'sine', f: 130, f2: 70, dur: 0.07, g: 0.07 })
  },
  sizzle() {
    noise({ dur: 0.12, g: 0.04, type: 'highpass', f: 5000 })
  },
  jump() {
    tone({ type: 'sine', f: 260, f2: 560, dur: 0.16, g: 0.12 })
  },
  land() {
    tone({ type: 'sine', f: 140, f2: 60, dur: 0.12, g: 0.14 })
    noise({ dur: 0.06, g: 0.08, f: 1500 })
  },
  type() {
    tone({ type: 'triangle', f: rand(430, 560), dur: 0.03, g: 0.07 })
  },
  ding() {
    ;[880, 1760, 2640].forEach((f, i) => tone({ type: 'sine', f, dur: 1.1 / (i + 1), g: 0.16 / (i + 1) }))
  },
  join() {
    ;[392, 523, 659].forEach((f, i) => tone({ type: 'triangle', f, dur: 0.22, g: 0.14, delay: i * 0.08 }))
  },
  advance() {
    tone({ type: 'sine', f: 330, f2: 420, dur: 0.1, g: 0.08 })
  },
  fanfare() {
    ;[523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => {
      tone({ type: 'square', f, dur: 0.24, g: 0.06, delay: i * 0.11 })
      tone({ type: 'triangle', f: f / 2, dur: 0.3, g: 0.12, delay: i * 0.11 })
    })
    noise({ dur: 0.5, g: 0.12, type: 'highpass', f: 5000, delay: 0.6 })
  },
  confetti() {
    noise({ dur: 0.08, g: 0.25, f: 2200 })
    tone({ type: 'sine', f: 300, f2: 120, dur: 0.1, g: 0.2 })
    noise({ dur: 0.5, g: 0.06, type: 'highpass', f: 6000, delay: 0.05 })
  },
  chaos() {
    for (let i = 0; i < 6; i++) tone({ type: 'sawtooth', f: 110 * (1 + i * 0.12), f2: 55, dur: 0.9, g: 0.07, delay: i * 0.05 })
    noise({ dur: 1.2, g: 0.2, f: 400, f2: 3000, type: 'bandpass', q: 0.8, attack: 0.3 })
  },
  kill() {
    sfx.bonk()
    tone({ type: 'sawtooth', f: 520, f2: 90, dur: 0.4, g: 0.07 })
  },
}

// Distance (m) to the fountain: louder water the closer you are.
export function setFountainDistance(d) {
  if (!fountainGain) return
  const v = Math.max(0.05, 0.9 - d / 38)
  fountainGain.gain.setTargetAtTime(v * 0.09, ctx.currentTime, 0.2)
}

export function setMood(m) {
  mood = m
}

// --- ambience ------------------------------------------------------------------
function loopNoise() {
  const s = ctx.createBufferSource()
  s.buffer = noiseBuf
  s.loop = true
  s.start(0, Math.random())
  return s
}

function startAmbient() {
  // Crowd murmur: three drifting formant bands.
  const crowd = gain(0.0, ambBus)
  crowd.gain.value = 0.09
  for (const [f, rate] of [[420, 0.17], [900, 0.23], [1600, 0.31]]) {
    const n = loopNoise()
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = f
    bp.Q.value = 1.6
    const g = gain(0.5)
    const lfo = ctx.createOscillator()
    const lg = gain(0.35)
    lfo.frequency.value = rate
    lfo.connect(lg)
    lg.connect(g.gain)
    lfo.start()
    n.connect(bp)
    bp.connect(g)
    g.connect(crowd)
  }
  // Fountain: hiss with a gentle burble.
  const fn = loopNoise()
  const hp = ctx.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 1800
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 7500
  fountainGain = gain(0.06, ambBus)
  fn.connect(hp)
  hp.connect(lp)
  lp.connect(fountainGain)
  // Birds.
  const chirp = () => {
    if (ctx) {
      const base = rand(2600, 4200)
      const n = 2 + Math.floor(Math.random() * 3)
      for (let i = 0; i < n; i++) {
        tone({ type: 'sine', f: base, f2: base * rand(1.2, 1.6), dur: 0.07, g: 0.025, delay: i * 0.1, bus: ambBus })
      }
    }
    setTimeout(chirp, rand(2500, 7000))
  }
  setTimeout(chirp, 2000)
}

// --- music: a soft, bouncy jazzy loop ------------------------------------------------
const CHORDS = {
  chill: [
    [48, [60, 64, 67, 71]], // Cmaj7
    [45, [57, 60, 64, 67]], // Am7
    [50, [62, 65, 69, 72]], // Dm7
    [43, [59, 62, 65, 67]], // G7
  ],
  chaos: [
    [45, [57, 60, 64]],
    [50, [62, 65, 69]],
    [52, [56, 59, 64]],
    [45, [57, 60, 64]],
  ],
}
const SCALE = [72, 74, 76, 79, 81, 84]

function startMusic() {
  let step = 0
  let next = ctx.currentTime + 0.2
  setInterval(() => {
    if (!ctx) return
    const eighth = (60 / (mood === 'chaos' ? 150 : 104)) / 2
    while (next < ctx.currentTime + 0.3) {
      const chord = CHORDS[mood][Math.floor(step / 8) % 4]
      const s = step % 8
      const delay = next - ctx.currentTime
      if (s === 0 || s === 4) note(mtof(chord[0] - (s === 4 ? 0 : 0)), eighth * 3.2, 0.5, 'triangle', delay)
      if (s === 6) note(mtof(chord[0] + 7), eighth * 1.5, 0.35, 'triangle', delay)
      if (s % 2 === 0 || Math.random() < 0.3) {
        const tones = chord[1]
        note(mtof(tones[(step * 3 + s) % tones.length] + (s > 4 ? 12 : 0)), eighth * 1.8, 0.32, 'sine', delay, true)
      }
      if (s % 4 === 2 && Math.random() < 0.55 && mood === 'chill') {
        note(mtof(SCALE[Math.floor(Math.random() * SCALE.length)]), eighth * 2.5, 0.28, 'sine', delay, true)
      }
      if (s % 2 === 1) noise({ dur: 0.04, g: 0.05, type: 'highpass', f: 7000, delay, bus: musicBus })
      next += eighth
      step++
    }
  }, 90)
}

function note(f, dur, g, type, delay, bell = false) {
  tone({ type, f, dur, g: g * 0.5, attack: 0.012, delay, bus: musicBus })
  if (bell) tone({ type: 'sine', f: f * 2, dur: dur * 0.5, g: g * 0.12, attack: 0.005, delay, bus: musicBus })
}
