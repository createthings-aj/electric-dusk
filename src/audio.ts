// Rift Riot sound: every effect and every song is synthesised live with Web Audio,
// so audio adds nothing to the download and needs no third-party licences.
// Signal path: voices → sfx bus / music bus → compressor → speakers.

let ctx: BaseAudioContext | undefined
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, musicDuck: GainNode, echo: DelayNode
let noise: AudioBuffer
let enabled = { sound: true, music: true }

let offline = false,
  shift = 0
export function audioContext() {
  return ctx && (offline || ctx.state === 'running') ? ctx : undefined
}

function build(c: BaseAudioContext) {
  ctx = c
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -12
  limiter.knee.value = 8
  limiter.ratio.value = 6
  limiter.attack.value = 0.003
  limiter.release.value = 0.2
  master = ctx.createGain()
  master.gain.value = 0.9
  sfxBus = ctx.createGain()
  musicBus = ctx.createGain()
  musicDuck = ctx.createGain()
  musicBus.gain.value = enabled.music ? 0.5 : 0
  sfxBus.connect(master)
  musicBus.connect(musicDuck).connect(master)
  master.connect(limiter).connect(ctx.destination)
  // A short dotted-eighth echo gives the chord stabs some room.
  echo = ctx.createDelay(1)
  echo.delayTime.value = 0.34
  const feedback = ctx.createGain(),
    tone = ctx.createBiquadFilter(),
    wet = ctx.createGain()
  feedback.gain.value = 0.28
  tone.type = 'lowpass'
  tone.frequency.value = 2600
  wet.gain.value = 0.35
  echo.connect(tone).connect(feedback).connect(echo)
  tone.connect(wet).connect(musicBus)
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

}

/** Call from a user gesture: browsers only allow audio to start after one. */
export function armAudio() {
  if (!enabled.sound) return
  try {
    if (!ctx) build(new AudioContext())
    void (ctx as AudioContext).resume().catch(() => {})
  } catch {}
}

export function setAudio(sound: boolean, music: boolean) {
  enabled = { sound, music }
  if (!ctx) return
  const t = ctx.currentTime
  master.gain.setTargetAtTime(sound ? 0.9 : 0, t, 0.05)
  musicBus.gain.setTargetAtTime(music ? 0.5 : 0, t, 0.2)
  if (ctx instanceof AudioContext) void (sound ? ctx.resume() : ctx.suspend()).catch(() => {})
}

/** Softens the music while a menu is open or a big moment plays. */
export function duckMusic(amount: number, seconds = 0.25) {
  if (!ctx) return
  musicDuck.gain.setTargetAtTime(amount, ctx.currentTime, seconds)
}

// ── Voice helpers ────────────────────────────────────────────────────────────

type Out = AudioNode
function output(pan = 0, level = 1, bus: Out = sfxBus): Out {
  const c = ctx!
  const g = c.createGain()
  g.gain.value = level
  if (pan && c.createStereoPanner) {
    const p = c.createStereoPanner()
    p.pan.value = Math.max(-1, Math.min(1, pan))
    g.connect(p).connect(bus)
  } else g.connect(bus)
  return g
}
function envelope(g: GainNode, t: number, peak: number, attack: number, length: number) {
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + length)
}
function osc(
  out: Out,
  type: OscillatorType,
  from: number,
  to: number,
  t: number,
  length: number,
  peak: number,
  attack = 0.005,
  detune = 0,
) {
  const c = ctx!
  const o = c.createOscillator(),
    g = c.createGain()
  o.type = type
  o.detune.value = detune
  o.frequency.setValueAtTime(from, t)
  if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + attack + length)
  envelope(g, t, peak, attack, length)
  o.connect(g).connect(out)
  o.start(t)
  o.stop(t + attack + length + 0.02)
  return o
}
function hiss(
  out: Out,
  filter: BiquadFilterType,
  from: number,
  to: number,
  t: number,
  length: number,
  peak: number,
  q = 1,
  attack = 0.004,
) {
  const c = ctx!
  const s = c.createBufferSource(),
    f = c.createBiquadFilter(),
    g = c.createGain()
  s.buffer = noise
  s.loop = true
  s.playbackRate.value = 0.9 + Math.random() * 0.2
  f.type = filter
  f.Q.value = q
  f.frequency.setValueAtTime(from, t)
  if (to !== from) f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + attack + length)
  envelope(g, t, peak, attack, length)
  s.connect(f).connect(g).connect(out)
  s.start(t, Math.random() * 0.5)
  s.stop(t + attack + length + 0.02)
}

// ── Sound effects ────────────────────────────────────────────────────────────
// Each element has its own colour: Air is airy whooshes and whistles, Water is
// splashes and bubbles, Earth is low thuds and rubble, Fire is crackle and roar.

export type Element = 0 | 1 | 2 | 3
function play(pan: number, level: number, draw: (out: Out, t: number) => void) {
  const c = audioContext()
  if (!c || level < 0.02) return
  draw(output(pan, level), c.currentTime + 0.005 + shift)
}

export const sfx = {
  /** Basic attack. */
  attack(e: Element, pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      if (e === 0) {
        hiss(o, 'bandpass', 900, 4200, t, 0.16, 0.5, 2.5)
        osc(o, 'sine', 1400, 2300, t, 0.1, 0.06)
      } else if (e === 1) {
        hiss(o, 'lowpass', 3800, 500, t, 0.2, 0.45, 1.5)
        for (let i = 0; i < 3; i++) osc(o, 'sine', 500 + i * 220, 900 + i * 260, t + 0.03 + i * 0.035, 0.05, 0.08)
      } else if (e === 2) {
        osc(o, 'sine', 140, 48, t, 0.2, 0.5, 0.003)
        hiss(o, 'lowpass', 1200, 200, t, 0.18, 0.4, 1)
      } else {
        hiss(o, 'highpass', 1600, 3000, t, 0.14, 0.32, 0.7)
        osc(o, 'sawtooth', 190, 90, t, 0.18, 0.12)
        for (let i = 0; i < 4; i++) hiss(o, 'bandpass', 3000 + Math.random() * 3000, 2000, t + Math.random() * 0.15, 0.02, 0.3, 4, 0.001)
      }
    })
  },
  /** A super move winding up. */
  charge(e: Element, pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      const base = [520, 260, 90, 180][e]
      osc(o, e === 2 ? 'triangle' : 'sawtooth', base, base * 2.2, t, 0.5, 0.08, 0.25)
      hiss(o, 'bandpass', 400, [5200, 2400, 900, 3600][e], t, 0.55, 0.22, 3, 0.3)
    })
  },
  /** A super move landing. */
  release(e: Element, pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      if (e === 0) {
        hiss(o, 'bandpass', 3000, 400, t, 0.5, 0.7, 1.8, 0.01)
        osc(o, 'sine', 1900, 500, t, 0.35, 0.1)
      } else if (e === 1) {
        hiss(o, 'lowpass', 5200, 260, t, 0.7, 0.8, 0.8, 0.02)
        osc(o, 'sine', 180, 70, t, 0.4, 0.35)
        for (let i = 0; i < 6; i++) osc(o, 'sine', 400 + Math.random() * 600, 900 + Math.random() * 700, t + 0.1 + i * 0.06, 0.05, 0.06)
      } else if (e === 2) {
        osc(o, 'sine', 110, 32, t, 0.55, 0.9, 0.002)
        hiss(o, 'lowpass', 2400, 120, t, 0.6, 0.7, 1.2)
        for (let i = 0; i < 5; i++) hiss(o, 'bandpass', 300 + Math.random() * 500, 200, t + 0.06 + i * 0.07, 0.06, 0.35, 3)
      } else {
        hiss(o, 'lowpass', 600, 4200, t, 0.5, 0.7, 0.8, 0.03)
        osc(o, 'sawtooth', 90, 45, t, 0.5, 0.25)
        for (let i = 0; i < 9; i++) hiss(o, 'bandpass', 2500 + Math.random() * 4000, 2000, t + Math.random() * 0.45, 0.02, 0.35, 5, 0.001)
      }
    })
  },
  /** The Surge ultimate. */
  surge(e: Element, pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      osc(o, 'sawtooth', 110, 880, t, 0.45, 0.16, 0.02)
      osc(o, 'square', 165, 1320, t, 0.45, 0.08, 0.02, 7)
      hiss(o, 'bandpass', 300, 6000, t, 0.5, 0.35, 2)
      osc(o, 'sine', 60, 40, t + 0.45, 0.5, 0.6, 0.004)
    })
    this.release(e, pan, level * 0.8)
  },
  mobility(e: Element, pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      hiss(o, 'bandpass', [1800, 900, 400, 1200][e], [5200, 2600, 900, 4200][e], t, 0.16, 0.35, 2)
      if (e === 3) hiss(o, 'highpass', 3000, 3000, t, 0.12, 0.2)
    })
  },
  jump(pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      osc(o, 'sine', 240, 520, t, 0.09, 0.14)
      hiss(o, 'bandpass', 1200, 2400, t, 0.07, 0.08, 2)
    })
  },
  land(pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      osc(o, 'sine', 120, 50, t, 0.08, 0.3, 0.002)
      hiss(o, 'lowpass', 900, 200, t, 0.07, 0.2)
    })
  },
  slide(pan = 0, level = 1) {
    play(pan, level, (o, t) => hiss(o, 'bandpass', 2200, 700, t, 0.32, 0.25, 1.2, 0.02))
  },
  /** Jump pads and lifts. */
  boing(pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      osc(o, 'triangle', 160, 720, t, 0.25, 0.3)
      osc(o, 'sine', 320, 1440, t + 0.02, 0.22, 0.12)
    })
  },
  /** Your attack connected. */
  hitConfirm(pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      osc(o, 'square', 1800, 1500, t, 0.045, 0.06, 0.001)
      osc(o, 'sine', 300, 120, t, 0.08, 0.35, 0.001)
      hiss(o, 'highpass', 4000, 4000, t, 0.04, 0.2)
    })
  },
  /** You got hit. */
  hurt(pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      osc(o, 'sine', 160, 60, t, 0.18, 0.55, 0.002)
      hiss(o, 'lowpass', 1600, 300, t, 0.14, 0.35)
    })
  },
  block(pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      for (const f of [1240, 1870, 2630]) osc(o, 'triangle', f, f * 0.98, t, 0.22, 0.09, 0.001)
      hiss(o, 'bandpass', 3500, 2500, t, 0.05, 0.3, 3)
    })
  },
  guard(pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      osc(o, 'sine', 660, 990, t, 0.18, 0.08, 0.01)
      osc(o, 'sine', 990, 1480, t + 0.04, 0.16, 0.05, 0.01)
    })
  },
  counter(pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      osc(o, 'square', 440, 880, t, 0.08, 0.1)
      osc(o, 'square', 660, 1320, t + 0.07, 0.12, 0.1)
      hiss(o, 'highpass', 5000, 5000, t, 0.12, 0.2)
    })
  },
  /** You knocked someone out. */
  ko(pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      osc(o, 'sine', 90, 40, t, 0.4, 0.8, 0.002)
      hiss(o, 'lowpass', 4000, 300, t, 0.35, 0.4)
      ;[784, 988, 1175, 1568].forEach((f, i) => osc(o, 'square', f, f, t + 0.08 + i * 0.06, 0.12, 0.07))
    })
  },
  /** You were knocked out. */
  knockedOut(pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      osc(o, 'sawtooth', 330, 80, t, 0.7, 0.16, 0.01)
      osc(o, 'sine', 120, 40, t, 0.5, 0.5, 0.002)
    })
  },
  respawn(pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      osc(o, 'sine', 220, 880, t, 0.35, 0.12, 0.02)
      hiss(o, 'bandpass', 600, 5000, t, 0.4, 0.15, 3, 0.05)
    })
  },
  pickup(kind: string, pan = 0, level = 1) {
    const notes = kind === 'health' ? [523, 659, 784] : kind === 'charge' ? [880, 1175, 1568] : [659, 988, 1319]
    play(pan, level, (o, t) => {
      notes.forEach((f, i) => osc(o, kind === 'charge' ? 'square' : 'triangle', f, f, t + i * 0.055, 0.1, kind === 'charge' ? 0.07 : 0.14))
      if (kind === 'energy') hiss(o, 'highpass', 6000, 6000, t, 0.2, 0.12)
    })
  },
  surgeReady() {
    play(0, 1, (o, t) => {
      ;[523, 784, 1047].forEach((f, i) => osc(o, 'triangle', f, f, t + i * 0.07, 0.18, 0.15))
      hiss(o, 'highpass', 7000, 7000, t + 0.14, 0.25, 0.1)
    })
  },
  /** UI: buttons, fighter picks and menus. */
  click() {
    play(0, 1, (o, t) => osc(o, 'triangle', 900, 700, t, 0.04, 0.12, 0.001))
  },
  pick(e: Element) {
    play(0, 1, (o, t) => {
      const root = [659, 440, 330, 523][e]
      osc(o, 'triangle', root, root, t, 0.1, 0.14)
      osc(o, 'triangle', root * 1.5, root * 1.5, t + 0.07, 0.16, 0.12)
    })
    this.attack(e, 0, 0.5)
  },
  cheer() {
    play(0, 1, (o, t) => {
      ;[659, 880, 1319].forEach((f, i) => osc(o, 'triangle', f, f, t + i * 0.08, 0.14, 0.14))
    })
  },
  matchStart() {
    play(0, 1, (o, t) => {
      ;[392, 392, 392].forEach((f, i) => osc(o, 'square', f, f, t + i * 0.22, 0.08, 0.08))
      osc(o, 'square', 784, 784, t + 0.66, 0.35, 0.1)
      hiss(o, 'highpass', 6000, 6000, t + 0.66, 0.3, 0.12)
    })
  },
  win() {
    play(0, 1, (o, t) => {
      ;[523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
        osc(o, 'square', f, f, t + i * 0.11, i === 5 ? 0.5 : 0.09, 0.08),
      )
    })
  },
  lose() {
    play(0, 1, (o, t) => {
      ;[392, 370, 349, 262].forEach((f, i) => osc(o, 'triangle', f, f * (i === 3 ? 0.9 : 1), t + i * 0.18, i === 3 ? 0.6 : 0.14, 0.14))
    })
  },
}

// ── Music ────────────────────────────────────────────────────────────────────
// Three original funk tracks, sequenced on a 16-step grid and cycled in order.

type Part = { kick: string; snare: string; hat: string; open?: string; clap?: string }
type Section = {
  bars: number
  drums: Part
  bass?: string // 16 steps: a digit indexes the bar's bass notes, '-' holds, '.' rests, '^' is a slapped octave
  stab?: string // 16 steps: 'x' plays the bar's chord
  lead?: (number | null)[] // 16 steps of semitones above the key root, or null
  fill?: boolean // last bar gets a snare fill
}
type Song = {
  title: string
  bpm: number
  swing: number
  root: number // MIDI note of the key
  chords: number[][] // per-bar chord as semitones above root (cycled)
  bassNotes: number[][] // per-bar bass note choices (cycled)
  stabVoice: 'clav' | 'brass' | 'organ'
  sections: Section[]
}

const four: Part = { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', open: '..x...x...x...x.' }
const funkBeat: Part = { kick: 'x.....x...x..x..', snare: '....x..x.x..x...', hat: 'xxxxxxxxxxxxxxxx' }
const breakBeat: Part = { kick: 'x.x.......x.....', snare: '....x.....x.x...', hat: 'x.xxx.xxx.xxx.xx', clap: '............x...' }
const sparse: Part = { kick: 'x.........x.....', snare: '............x...', hat: 'x...x...x...x...' }

export const songs: Song[] = [
  {
    title: 'Riot Strut',
    bpm: 124,
    swing: 0.12,
    root: 40, // E
    chords: [[12, 15, 19, 22], [17, 21, 24, 26]], // Em7 → A9
    bassNotes: [[0, 12, 10, 7], [5, 17, 7, 4]],
    stabVoice: 'clav',
    sections: [
      { bars: 4, drums: sparse, bass: '0..0..2.0.3..1.0' },
      { bars: 8, drums: funkBeat, bass: '0..0^.2.0.3.^1.0', stab: '.x..x.x..x..x.x.' },
      { bars: 8, drums: funkBeat, bass: '0..0^.2.0.3.^1.0', stab: '.x..x.x..x..x.x.', lead: [12, null, 15, null, 17, 19, null, 22, null, 19, 17, null, 15, null, 12, null], fill: true },
      { bars: 4, drums: breakBeat, bass: '0.....0.^...2...', stab: 'x.......x.......' },
      { bars: 8, drums: funkBeat, bass: '0..0^.2.0.3.^1.0', stab: '.x..x.x..x..x.x.', lead: [24, 22, 19, null, 17, null, 19, 22, 24, null, 27, null, 24, 22, 19, null], fill: true },
    ],
  },
  {
    title: 'Neon Hustle',
    bpm: 130,
    swing: 0.06,
    root: 43, // G
    chords: [[10, 14, 17, 21], [15, 19, 22, 26], [13, 17, 20, 24], [12, 15, 19, 22]], // Gm9-ish disco turnaround
    bassNotes: [[0, 12], [5, 17], [3, 15], [2, 14]],
    stabVoice: 'organ',
    sections: [
      { bars: 4, drums: four, bass: '0.1.0.1.0.1.0.1.' },
      { bars: 8, drums: four, bass: '0.1.0.1.0.1.0.1.', stab: '..x...x...x..xx.' },
      { bars: 8, drums: { ...four, clap: '....x.......x...' }, bass: '0.1.0.1.0.1.0^1.', stab: '..x...x...x..xx.', lead: [19, null, 22, 24, null, 22, 19, null, 17, null, 19, null, 15, null, null, null], fill: true },
      { bars: 4, drums: sparse, bass: '0-------1-------', stab: 'x...............' },
      { bars: 8, drums: { ...four, clap: '....x.......x...' }, bass: '0.1.0.1.0.1.0^1.', stab: '..x...x...x..xx.', lead: [26, 24, 22, 19, 22, 24, null, 26, null, 29, null, 26, 24, null, 22, null], fill: true },
    ],
  },
  {
    title: 'Turbo Groove',
    bpm: 138,
    swing: 0.1,
    root: 46, // B♭
    chords: [[10, 13, 17, 20], [15, 19, 22, 25], [18, 22, 25, 29], [20, 24, 27, 30]], // B♭m7 · E♭9 · G♭ · A♭7
    bassNotes: [[0, 12, 10], [5, 17, 15], [8, 20, 18], [10, 22, 20]],
    stabVoice: 'brass',
    sections: [
      { bars: 4, drums: breakBeat, bass: '0..0..1...2..1..' },
      { bars: 8, drums: breakBeat, bass: '0..0^.1...2.^1..', stab: 'x..x......x.....' },
      { bars: 8, drums: funkBeat, bass: '0..0^.1.0.2.^1.0', stab: 'x..x....x..x..x.', lead: [12, null, 15, 17, null, 20, null, 17, 22, null, 20, null, 17, 15, null, null], fill: true },
      { bars: 4, drums: sparse, bass: '0.......^.......', stab: 'x.......x.......' },
      { bars: 8, drums: funkBeat, bass: '0..0^.1.0.2.^1.0', stab: 'x..x....x..x..x.', lead: [24, 24, null, 22, null, 20, 22, null, 24, null, 27, 29, null, 27, 24, null], fill: true },
    ],
  },
]

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

function kick(t: number) {
  const o = output(0, 1, musicBus)
  osc(o, 'sine', 150, 42, t, 0.16, 0.9, 0.002)
  osc(o, 'triangle', 900, 300, t, 0.012, 0.15, 0.001)
}
function snare(t: number, level = 1) {
  const o = output(0.05, level, musicBus)
  hiss(o, 'bandpass', 2200, 1600, t, 0.14, 0.45, 0.8, 0.002)
  osc(o, 'triangle', 220, 170, t, 0.07, 0.28, 0.001)
}
function clap(t: number) {
  const o = output(-0.05, 1, musicBus)
  for (let i = 0; i < 3; i++) hiss(o, 'bandpass', 1300, 1100, t + i * 0.011, i === 2 ? 0.14 : 0.01, 0.35, 1.5, 0.001)
}
function hat(t: number, open: boolean, accent: boolean) {
  const o = output(0.25, 1, musicBus)
  hiss(o, 'highpass', 8000, 8000, t, open ? 0.16 : 0.025, accent ? 0.18 : 0.1, 0.7, 0.001)
}
function bass(t: number, midi: number, length: number, slap: boolean) {
  const c = ctx!
  const o = output(0, 1, musicBus)
  const f = c.createBiquadFilter()
  f.type = 'lowpass'
  f.Q.value = slap ? 8 : 5
  f.frequency.setValueAtTime(slap ? 3200 : 1600, t)
  f.frequency.exponentialRampToValueAtTime(220, t + length * 0.8)
  f.connect(o)
  osc(f, 'sawtooth', hz(midi), hz(midi), t, length, slap ? 0.34 : 0.3, 0.004)
  osc(f, 'square', hz(midi - 12), hz(midi - 12), t, length, 0.16, 0.004)
}
function stab(t: number, notes: number[], voice: Song['stabVoice'], length: number) {
  const c = ctx!
  const o = output(-0.2, 1, musicBus)
  o.connect(echo)
  const f = c.createBiquadFilter()
  f.type = voice === 'organ' ? 'lowpass' : 'bandpass'
  f.Q.value = voice === 'clav' ? 2.5 : 0.8
  f.frequency.setValueAtTime(voice === 'clav' ? 2400 : voice === 'brass' ? 3000 : 2200, t)
  if (voice !== 'organ') f.frequency.exponentialRampToValueAtTime(700, t + length)
  f.connect(o)
  const each = 0.1 / notes.length
  for (const n of notes) {
    if (voice === 'clav') osc(f, 'square', hz(n), hz(n), t, length * 0.6, each * 1.4, 0.002)
    else if (voice === 'brass') {
      osc(f, 'sawtooth', hz(n), hz(n), t, length, each * 1.3, 0.02, -8)
      osc(f, 'sawtooth', hz(n), hz(n), t, length, each * 1.3, 0.02, 8)
    } else {
      osc(f, 'sine', hz(n), hz(n), t, length, each * 1.6, 0.004)
      osc(f, 'square', hz(n + 12), hz(n + 12), t, length * 0.5, each * 0.35, 0.004)
    }
  }
}
function lead(t: number, midi: number, length: number) {
  const c = ctx!
  const o = output(0.2, 1, musicBus)
  o.connect(echo)
  const vib = c.createOscillator(),
    depth = c.createGain()
  vib.frequency.value = 5.5
  depth.gain.value = 9
  vib.connect(depth)
  const a = osc(o, 'square', hz(midi), hz(midi), t, length, 0.055, 0.01)
  const b = osc(o, 'triangle', hz(midi + 12), hz(midi + 12), t, length, 0.05, 0.01)
  depth.connect(a.detune)
  depth.connect(b.detune)
  vib.start(t)
  vib.stop(t + length + 0.05)
}

let songIndex = 0,
  bar = 0,
  step = 0,
  nextTime = 0,
  timer: ReturnType<typeof setInterval> | undefined,
  onSong: ((title: string) => void) | undefined

function sectionAt(song: Song, b: number) {
  let start = 0
  for (const s of song.sections) {
    if (b < start + s.bars) return { section: s, barInSection: b - start }
    start += s.bars
  }
  return null
}
function schedule(until?: number) {
  const c = audioContext()
  if (!c) return
  if (nextTime < c.currentTime) nextTime = c.currentTime + 0.05
  while (nextTime < (until ?? c.currentTime + 0.15)) {
    const song = songs[songIndex]
    let place = sectionAt(song, bar)
    if (!place) {
      songIndex = (songIndex + 1) % songs.length
      bar = step = 0
      nextTime += 60 / songs[songIndex].bpm // a beat of breath between songs
      onSong?.(songs[songIndex].title)
      continue
    }
    const { section, barInSection } = place,
      sixteenth = 60 / song.bpm / 4,
      t = nextTime + (step % 2 ? sixteenth * song.swing : 0),
      d = section.drums,
      lastBar = barInSection === section.bars - 1
    if (enabled.music) {
      const fill = section.fill && lastBar && step >= 12
      if (d.kick[step] === 'x') kick(t)
      if (fill) snare(t, 0.5 + (step - 12) * 0.15)
      else if (d.snare[step] === 'x') snare(t)
      if (d.clap?.[step] === 'x') clap(t)
      const open = d.open?.[step] === 'x'
      if (open || d.hat[step] === 'x') hat(t, open, step % 4 === 0)
      const chordAt = song.chords[bar % song.chords.length].map((n) => n + song.root),
        bassAt = song.bassNotes[bar % song.bassNotes.length]
      const b = section.bass?.[step]
      if (b && b !== '.' && b !== '-') {
        let hold = 1
        while (section.bass![step + hold] === '-') hold++
        const slap = b === '^'
        bass(t, song.root + (slap ? bassAt[0] + 12 : bassAt[Number(b) % bassAt.length]), sixteenth * hold * 0.9, slap)
      }
      if (section.stab?.[step] === 'x') stab(t, chordAt, song.stabVoice, sixteenth * 1.6)
      const l = section.lead?.[step]
      if (l != null && barInSection % 2 === 0) {
        let hold = 1
        while (step + hold < 16 && section.lead![step + hold] == null) hold++
        lead(t, song.root + 12 + l, sixteenth * Math.min(hold, 3) * 0.9)
      }
    }
    nextTime += sixteenth
    if (++step === 16) {
      step = 0
      bar++
    }
  }
}

/** Starts the playlist (idempotent). Songs cycle in order forever. */
export function startMusic(onChange?: (title: string) => void) {
  onSong = onChange ?? onSong
  if (timer || !ctx) return
  nextTime = 0
  timer = setInterval(schedule, 25)
  schedule()
  onSong?.(songs[songIndex].title)
}
export function nowPlaying() {
  return songs[songIndex].title
}
export function skipSong() {
  songIndex = (songIndex + 1) % songs.length
  bar = step = 0
  onSong?.(songs[songIndex].title)
}

/** Renders audio offline (for previews and checks): a song from its start, or a sequence of effects. */
export async function renderOffline(seconds: number, draw: { song?: number; effects?: (t: (at: number) => void) => void }) {
  const saved = { ctx, songIndex, bar, step, nextTime, enabled }
  const c = new OfflineAudioContext(2, Math.ceil(seconds * 44100), 44100)
  build(c)
  offline = true
  enabled = { sound: true, music: true }
  try {
    if (draw.song != null) {
      songIndex = draw.song
      bar = step = 0
      nextTime = 0.05
      schedule(seconds)
    }
    draw.effects?.((at) => {
      // Effects play "now": move the clock by starting a fresh context offset is not possible offline,
      // so effects are drawn with a time shift instead.
      shift = at
    })
    return await c.startRendering()
  } finally {
    offline = false
    shift = 0
    ;({ ctx, songIndex, bar, step, nextTime, enabled } = saved)
  }
}
