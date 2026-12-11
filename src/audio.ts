// Rift Riot sound. Element effects are CC0 recordings (src/sound/CREDITS.md) with synth layers for punch;
// UI and movement sounds are synthesised live; the three songs are original jungle arrangements (music/neu_jungle.py) built from Rhythm Lab samples.
// Signal path: voices → sfx bus / music bus → compressor → speakers.

let ctx: BaseAudioContext | undefined
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, musicDuck: GainNode
let noise: AudioBuffer
let enabled = { sound: true, music: true }
// Player volume settings, 0 to 1 (squared for the gain, so the slider feels even to the ear).
let levels = { volume: 1, music: 1 }
const masterGain = () => (enabled.sound ? 0.9 * levels.volume ** 2 : 0)
const musicGain = () => (enabled.music ? 0.42 * levels.music ** 2 : 0)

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
  master.gain.value = masterGain()
  sfxBus = ctx.createGain()
  musicBus = ctx.createGain()
  musicDuck = ctx.createGain()
  musicBus.gain.value = musicGain()
  sfxBus.connect(master)
  musicBus.connect(musicDuck).connect(master)
  master.connect(limiter).connect(ctx.destination)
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

export function setAudio(sound: boolean, music: boolean, volume = 1, musicVolume = 1) {
  enabled = { sound, music }
  levels = { volume: Math.min(1, Math.max(0, volume)), music: Math.min(1, Math.max(0, musicVolume)) }
  if (!ctx) return
  const t = ctx.currentTime
  master.gain.setTargetAtTime(masterGain(), t, 0.05)
  musicBus.gain.setTargetAtTime(musicGain(), t, 0.1)
  syncPlayer()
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
// Element sounds are short CC0 recordings from Freesound (credits in
// src/sound/CREDITS.md), cut and level-matched; synth layers add punch under them.

import airAttack from './sound/sfx/air_attack.mp3'
import airDash from './sound/sfx/air_dash.mp3'
import airSuper from './sound/sfx/air_super.mp3'
import waterAttack from './sound/sfx/water_attack.mp3'
import waterDash from './sound/sfx/water_dash.mp3'
import waterSuper from './sound/sfx/water_super.mp3'
import earthAttack from './sound/sfx/earth_attack.mp3'
import earthDash from './sound/sfx/earth_dash.mp3'
import earthSuper from './sound/sfx/earth_super.mp3'
import earthWall from './sound/sfx/earth_wall.mp3'
import fireAttack from './sound/sfx/fire_attack.mp3'
import fireDash from './sound/sfx/fire_dash.mp3'
import fireSuper from './sound/sfx/fire_super.mp3'

const sampleUrls = {
  attack: [airAttack, waterAttack, earthAttack, fireAttack],
  dash: [airDash, waterDash, earthDash, fireDash],
  super: [airSuper, waterSuper, earthSuper, fireSuper],
  wall: [earthWall],
}
type SampleKind = keyof typeof sampleUrls
const samples: Partial<Record<SampleKind, (AudioBuffer | undefined)[]>> = {}
let samplesLoading: Promise<unknown> | undefined
/** Decodes the recordings once; until they arrive the synth versions play. */
export function loadSamples() {
  const c = ctx
  if (!c || samplesLoading) return samplesLoading
  samplesLoading = Promise.all(
    (Object.keys(sampleUrls) as SampleKind[]).flatMap((kind) =>
      sampleUrls[kind].map(async (url, i) => {
        try {
          const data = await (await fetch(url)).arrayBuffer()
          ;(samples[kind] ??= [])[i] = await c.decodeAudioData(data)
        } catch {}
      }),
    ),
  )
  return samplesLoading
}
function sample(kind: SampleKind, i: number, out: Out, t: number, gain = 1, rate = 1) {
  const buffer = samples[kind]?.[i]
  if (!buffer) return false
  const s = ctx!.createBufferSource(),
    g = ctx!.createGain()
  s.buffer = buffer
  // A little pitch variation keeps repeated attacks from sounding identical.
  s.playbackRate.value = rate * (0.94 + Math.random() * 0.12)
  g.gain.value = gain
  s.connect(g).connect(out)
  s.start(t)
  return true
}

export type Element = 0 | 1 | 2 | 3
function play(pan: number, level: number, draw: (out: Out, t: number) => void) {
  const c = audioContext()
  if (!c || level < 0.02) return
  draw(output(pan, level), c.currentTime + 0.005 + shift)
}
/** A short low-end hit under big moments. */
function thump(o: Out, t: number, from = 120, to = 38, length = 0.3, peak = 0.7) {
  osc(o, 'sine', from, to, t, length, peak, 0.002)
}

export const sfx = {
  /** Basic attack. */
  attack(e: Element, pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      if (sample('attack', e, o, t, 0.9)) {
        if (e === 2) thump(o, t, 110, 45, 0.18, 0.45)
        return
      }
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
      }
    })
  },
  /** A super move winding up: a rising element-coloured swell. */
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
      const recorded = sample('super', e, o, t, 1)
      thump(o, t, [140, 120, 100, 130][e], 36, [0.25, 0.4, 0.55, 0.35][e], [0.35, 0.55, 0.85, 0.6][e])
      if (recorded) return
      if (e === 0) hiss(o, 'bandpass', 3000, 400, t, 0.5, 0.7, 1.8, 0.01)
      else if (e === 1) hiss(o, 'lowpass', 5200, 260, t, 0.7, 0.8, 0.8, 0.02)
      else if (e === 2) hiss(o, 'lowpass', 2400, 120, t, 0.6, 0.7, 1.2)
      else hiss(o, 'lowpass', 600, 4200, t, 0.5, 0.7, 0.8, 0.03)
    })
  },
  /** The Surge ultimate: a riser into the element's super, doubled up. */
  surge(e: Element, pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      osc(o, 'sawtooth', 110, 880, t, 0.45, 0.16, 0.02)
      osc(o, 'square', 165, 1320, t, 0.45, 0.08, 0.02, 7)
      hiss(o, 'bandpass', 300, 6000, t, 0.5, 0.35, 2)
      thump(o, t + 0.45, 70, 30, 0.6, 0.9)
      sample('super', e, o, t + 0.4, 1, 0.85)
    })
    this.release(e, pan, level * 0.8)
  },
  mobility(e: Element, pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      if (sample('dash', e, o, t, 0.75)) return
      hiss(o, 'bandpass', [1800, 900, 400, 1200][e], [5200, 2600, 900, 4200][e], t, 0.16, 0.35, 2)
    })
  },
  /** Earth raising a wall or folding a ramp. */
  wall(pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      sample('wall', 0, o, t, 1)
      thump(o, t, 90, 35, 0.35, 0.6)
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
  /** Your attack connected: a short, bright tick on a small thump, easy to pick out over the fight. */
  hitConfirm(pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      hiss(o, 'highpass', 7000, 7000, t, 0.018, 0.45, 1, 0.001)
      osc(o, 'triangle', 2700, 2400, t, 0.055, 0.34, 0.001)
      osc(o, 'square', 1350, 1200, t, 0.03, 0.05, 0.001)
      osc(o, 'sine', 230, 110, t, 0.065, 0.42, 0.001)
    })
  },
  /** Your hit did bonus damage (your element beats theirs): the tick plus a ringing two-note chime. */
  critConfirm(pan = 0, level = 1) {
    play(pan, level, (o, t) => {
      hiss(o, 'highpass', 8000, 8000, t, 0.02, 0.5, 1, 0.001)
      osc(o, 'triangle', 2700, 2400, t, 0.05, 0.3, 0.001)
      osc(o, 'sine', 3100, 3100, t + 0.012, 0.24, 0.26, 0.001)
      osc(o, 'sine', 4650, 4650, t + 0.012, 0.16, 0.1, 0.001)
      osc(o, 'sine', 260, 90, t, 0.09, 0.48, 0.001)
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
  /** Last Train Depot: the two-tone horn before the train. */
  horn() {
    play(0, 1, (o, t) => {
      for (const [k, f] of [[0, 311], [0.55, 262], [1.1, 311], [1.65, 262]].entries())
        for (const d of [1, 1.006]) osc(o, 'sawtooth', f[1] * d, f[1] * d, t + f[0], 0.42, 0.09, 0.03)
    })
  },
  /** The train passing: a rumble and wheel clatter. */
  trainPass() {
    play(0, 1, (o, t) => {
      hiss(o, 'lowpass', 900, 300, t, 1.6, 0.5, 0.7, 0.15)
      thump(o, t, 70, 40, 1.4, 0.5)
      for (let k = 0; k < 8; k++) osc(o, 'square', 140, 90, t + k * 0.19, 0.05, 0.08)
    })
  },
  /** Monsoon Market: the tide rushing in. */
  tide() {
    play(0, 1, (o, t) => {
      if (!sample('super', 1, o, t, 0.8, 0.8)) hiss(o, 'bandpass', 600, 1800, t, 1.4, 0.4, 0.7, 0.3)
      hiss(o, 'lowpass', 400, 900, t + 0.2, 1.8, 0.3, 0.8, 0.4)
    })
  },
  /** Broadcast Peak: Prime Time. */
  primeTime() {
    play(0, 1, (o, t) => {
      ;[392, 523, 659, 784].forEach((f, i) => osc(o, 'square', f, f, t + i * 0.09, 0.16, 0.07))
      osc(o, 'sawtooth', 1047, 1047, t + 0.38, 0.5, 0.06, 0.02)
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
  /** Solo countdown: a beep for 3, 2 and 1 (n > 0), and the high "Fight!" note (n = 0). */
  count(n: number) {
    play(0, 1, (o, t) => {
      if (n > 0) osc(o, 'square', 392, 392, t, 0.09, 0.09)
      else {
        osc(o, 'square', 784, 784, t, 0.35, 0.1)
        hiss(o, 'highpass', 6000, 6000, t, 0.3, 0.12)
      }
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
// Three original 170 BPM jungle tracks arranged in music/neu_jungle.py from the
// Rhythm Lab "Neu Jungle Vol.2" demo samples (credited in sound/CREDITS.md).
// They stream from MP3 files and play in order, then start over.

import underpass from './sound/music/underpass.mp3'
import staticSong from './sound/music/static.mp3'
import deadSignal from './sound/music/dead_signal.mp3'

export const songs = [
  { title: 'Underpass', url: underpass },
  { title: 'Static', url: staticSong },
  { title: 'Dead Signal', url: deadSignal },
]
let songIndex = 0,
  player: HTMLAudioElement | undefined,
  onSong: ((title: string) => void) | undefined

function playSong() {
  if (!player) return
  player.src = songs[songIndex].url
  void player.play().catch(() => {})
  onSong?.(songs[songIndex].title)
}
/** Starts the playlist (idempotent). Songs play in order, then the list starts over. */
export function startMusic(onChange?: (title: string) => void) {
  onSong = onChange ?? onSong
  const c = ctx
  if (player || !(c instanceof AudioContext)) return
  player = new Audio()
  player.preload = 'auto'
  player.crossOrigin = 'anonymous'
  // Routed through Web Audio so the music setting and menu ducking apply to it.
  c.createMediaElementSource(player).connect(musicBus)
  player.addEventListener('ended', () => {
    songIndex = (songIndex + 1) % songs.length
    playSong()
  })
  playSong()
}
export function nowPlaying() {
  return songs[songIndex].title
}
export function skipSong() {
  songIndex = (songIndex + 1) % songs.length
  playSong()
}
/** Pauses the stream while music is off, so it costs nothing. */
function syncPlayer() {
  if (!player) return
  if (enabled.music && enabled.sound) void player.play().catch(() => {})
  else player.pause()
}

/** Renders effects offline (for previews and checks). */
export async function renderOffline(seconds: number, effects: (at: (time: number) => void) => void) {
  const saved = { ctx, enabled }
  const c = new OfflineAudioContext(2, Math.ceil(seconds * 44100), 44100)
  build(c)
  offline = true
  enabled = { sound: true, music: true }
  try {
    effects((at) => (shift = at))
    return await c.startRendering()
  } finally {
    offline = false
    shift = 0
    ;({ ctx, enabled } = saved)
  }
}
