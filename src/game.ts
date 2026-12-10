import displayFont from './fonts/barlow-condensed-latin-800-italic.woff2'
import { ArenaView } from './artists'
import { Match, empty } from './sim'
import { createCourtMap } from './courtMap'
import { elementIcons, icons, keycap } from './icons'
import { rules, styles, kits } from './tuning'
import { renderer } from './art/strike/court'
const displayFace = new FontFace('Barlow Condensed', 'url(' + displayFont + ')', {
  weight: '800',
  style: 'italic',
})
displayFace
  .load()
  .then((face) => document.fonts.add(face))
  .catch(() => {})
const $ = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector<T>(q)!
const drawMap = createCourtMap($<HTMLCanvasElement>('#court-plan'))
const lobby = $('#lobby'),
  hud = $('#hud'),
  panel = $('#panel'),
  view = new ArenaView(),
  canvas = renderer.domElement
let state: 'lobby' | 'live' | 'paused' | 'result' | 'help' | 'tutorialDone' = 'lobby',
  selection = 0,
  match: Match,
  loaded = false,
  acc = 0,
  prev = performance.now(),
  total = 0,
  statsClock = 0
let hitUntil = 0,
  hurtUntil = 0,
  hitFrom = 0,
  noteUntil = 0,
  note = '',
  pointerWasLocked = false,
  dragLook = false
let tutorial: { step: number; startX: number; startZ: number; completedAt: number } | null = null
// Kid-readable fighter copy. Air and Earth are male; Water and Fire are female.
const fighterTips = [
  'He rides the wind and runs along walls.',
  'She slides on ice and whips rivals in close.',
  'He is big and tough. He builds walls and vaults over them.',
  'She dashes super fast and kicks off walls.',
]
const powerHints = [
  'Ride the wind! Hold Space to float.',
  'Make an ice slide on the ground. Steer with WASD.',
  'Spring high into the air from the ground.',
  'Dash forward! You get two dashes in a row.',
]
const shieldHints = [
  'Block attacks that come at you.',
  'Block attacks that come at you.',
  'Raise a wall! Press E right next to it to turn it into a ramp.',
  'Block attacks that come at you.',
]
const cheers = ['Nice!', 'Great!', 'Awesome!', 'You got it!', 'Super!']
let settings = {
  low: false,
  motion: matchMedia('(prefers-reduced-motion:reduce)').matches,
  sound: true,
  sens: 1,
  level: 0,
}
try {
  Object.assign(settings, JSON.parse(localStorage.getItem('electric-dusk-settings') || '{}'))
} catch {}
if (!(settings.sens >= 0.5 && settings.sens <= 2)) settings.sens = 1
if (![0, 1, 2].includes(settings.level)) settings.level = 0
const keys = new Set<string>(),
  buttons = new Set<number>(),
  pressed = new Set<string>()
const choices = $('.fighters')
for (const [i, s] of styles.entries()) {
  const button = document.createElement('button')
  button.className = 'pick'
  button.style.setProperty('--swatch', s.color)
  button.innerHTML = elementIcons[i] + '<b>' + s.name + '</b>'
  button.setAttribute('aria-label', s.name)
  button.onclick = () => choose(i)
  choices.append(button)
}
function choose(i: number) {
  selection = i
  const s = styles[i]
  document.documentElement.style.setProperty('--el', s.color)
  $('#preview-move').textContent = s.move
  const kit = kits[i]
  const speed = Math.max(1, Math.min(5, Math.round(1 + (kit.sprint - 9) / 0.85)))
  const tough = ({ Featherweight: 2, Lightweight: 3, Cruiser: 3, Heavyweight: 5 } as Record<string, number>)[kit.weight] ?? 3
  const pips = (n: number) => Array.from({ length: 5 }, (_, k) => '<i' + (k < n ? ' class="on"' : '') + '></i>').join('')
  $('#stat-speed').innerHTML = pips(speed)
  $('#stat-tough').innerHTML = pips(tough)
  $('#kit-tip').textContent = fighterTips[i]
  $('#guide-kit').textContent = s.name + ' tip: ' + kit.tip + ' Your shield is extra strong against ' + styles[kit.beats].name + '.'
  $('#tutorial-start').innerHTML = icons.practice + 'Practice as ' + s.name
  Array.from(choices.children).forEach((c, k) => c.setAttribute('aria-pressed', String(i === k)))
}
choose(0)
const levels = Array.from(document.querySelectorAll<HTMLButtonElement>('.level'))
function setLevel(n: number) {
  settings.level = n
  levels.forEach((b, k) => b.setAttribute('aria-pressed', String(k === n)))
}
levels.forEach((b, k) => (b.onclick = () => { setLevel(k); saveSettings() }))
setLevel(settings.level)
const control = (keys: string[], label: string) =>
  '<div class="control"><span class="keys">' + keys.map(keycap).join('') + '</span>' + label + '</div>'
$('#controls-main').innerHTML = [
  control(['W', 'A', 'S', 'D'], 'Move'),
  control(['Mouse'], 'Look'),
  control(['Shift'], 'Run'),
  control(['Space'], 'Jump'),
  control(['LMB'], 'Attack'),
  control(['RMB'], 'Super move'),
  control(['E'], 'Power move'),
  control(['Q'], 'Shield'),
  control(['R'], 'Surge (when full)'),
  control(['Tab'], 'Map & scores'),
].join('')
$('#controls-more').innerHTML = [
  control(['C'], 'Slide'),
  control(['V'], 'Dodge'),
  control(['F'], 'Punch combo'),
  control(['K'], 'Attack (keys)'),
  control(['J'], 'Super (keys)'),
  control(['Esc'], 'Pause'),
].join('')
type Slot = { el: HTMLElement; cd: HTMLElement; peak: number }
const slotDefs: [string, string, string, string][] = [
  ['quick', icons.attack, 'LMB', 'Attack'],
  ['super', icons.super, 'RMB', 'Super'],
  ['power', icons.power, 'E', 'Power'],
  ['shield', icons.shield, 'Q', 'Shield'],
  ['surge', icons.surge, 'R', 'Surge'],
]
$('#abilities').innerHTML = slotDefs
  .map(([id, icon, key, label]) =>
    '<div class="slot" id="slot-' + id + '"><div class="face">' + icon +
    '<span class="cd"></span>' + (id === 'power' ? '<span class="charges"><i></i><i></i></span>' : '') +
    '</div><span class="cap">' + keycap(key) + '</span><span class="label">' + label + '</span></div>')
  .join('')
const slots: Record<string, Slot> = {}
for (const [id] of slotDefs) {
  const el = $('#slot-' + id)
  slots[id] = { el, cd: el.querySelector<HTMLElement>('.cd')!, peak: 0 }
}
function setSlot(id: string, cd: number, off: boolean, badge = '') {
  const s = slots[id]
  if (cd <= 0.05) s.peak = 0
  else if (cd > s.peak) s.peak = cd
  s.el.style.setProperty('--p', s.peak ? String(cd / s.peak) : '0')
  s.el.classList.toggle('off', off)
  s.cd.textContent = cd > 0.05 ? (cd >= 1 ? String(Math.ceil(cd)) : cd.toFixed(1)) : off ? badge : ''
}
for (const name of ['low', 'motion', 'sound'] as const) {
  const box = $<HTMLInputElement>('#' + name)
  box.checked = settings[name]
  box.onchange = () => {
    settings[name] = box.checked
    applySettings()
  }
}
const sens = $<HTMLInputElement>('#sens')
sens.value = String(settings.sens)
sens.oninput = () => {
  settings.sens = Number(sens.value)
  applySettings()
}
function applySettings() {
  view.reduced = settings.motion
  // The approved cel-shaded roster is the only artwork offered to players.
  view.setArtwork('roster')
  view.low = settings.low
  view.resize()
  saveSettings()
}
function saveSettings() {
  try {
    localStorage.setItem('electric-dusk-settings', JSON.stringify(settings))
  } catch {}
}
let audio: AudioContext | undefined
function armAudio() {
  if (!settings.sound) return
  try {
    audio ??= new AudioContext()
    void audio.resume().catch(() => {})
  } catch {}
}
function tone(
  freq: number,
  length: number,
  type: OscillatorType = 'sine',
  gain = 0.035,
  end = freq * 0.6,
  pan = 0,
) {
  if (!settings.sound || !audio || audio.state !== 'running') return
  const os = audio.createOscillator(),
    vol = audio.createGain(),
    t = audio.currentTime
  os.type = type
  os.frequency.setValueAtTime(freq, t)
  os.frequency.exponentialRampToValueAtTime(Math.max(28, end), t + length)
  vol.gain.setValueAtTime(0.0001, t)
  vol.gain.exponentialRampToValueAtTime(gain, t + 0.008)
  vol.gain.exponentialRampToValueAtTime(0.0001, t + length)
  os.connect(vol)
  const stereo = pan && audio.createStereoPanner ? audio.createStereoPanner() : null
  if (stereo) {
    stereo.pan.value = pan
    vol.connect(stereo)
    stereo.connect(audio.destination)
  } else vol.connect(audio.destination)
  os.start(t)
  os.stop(t + length + 0.008)
  os.onended = () => {
    os.disconnect()
    vol.disconnect()
    stereo?.disconnect()
  }
}
let quickTapUntil = -1, signatureTapUntil = -1, attackFlashUntil = -1
function resetInput() {
  quickTapUntil = signatureTapUntil = attackFlashUntil = -1
  keys.clear()
  buttons.clear()
  pressed.clear()
  dragLook = false
}
function lock() {
  try {
    const p = canvas.requestPointerLock?.()
    if (p && 'catch' in p)
      p.catch(() => {
        if (state === 'live') notice('Click and drag to look around', 2.5)
      })
  } catch {
    notice('Click and drag to look around', 2.5)
  }
}
let noteBig = false
function notice(msg: string, seconds = 1.2, big = false) {
  note = msg
  noteBig = big
  noteUntil = (match?.time || 0) + seconds
}
function enter() {
  if (!loaded) return
  tutorial = null
  hud.classList.remove('practice')
  $('#tutorial').hidden = true
  armAudio()
  match = new Match(
    selection,
    settings.level,
    view.rigs.map((r) => r.anchor.clone()),
    rules.seconds,
    rules.limit,
    crypto.getRandomValues(new Uint32Array(1))[0],
  )
  feed.length = 0
  hud.inert = false
  state = 'live'
  panel.hidden = lobby.hidden = true
  hud.hidden = false
  $('.feed').replaceChildren()
  $('#cheer').hidden = true
  for (const id in slots) slots[id].peak = 0
  noteUntil = hitUntil = hurtUntil = 0
  resetInput()
  prev = performance.now()
  acc = 0
  note = ''
  lock()
  paintHUD()
}
function startTutorial() {
  if (!loaded) return
  enter()
  tutorial = { step: 0, startX: match.me.p.x, startZ: match.me.p.z, completedAt: -1 }
  match.bot = () => empty()
  for (const opponent of match.fighters) if (opponent !== match.me) {
    opponent.hp = 0
    opponent.dead = Infinity
  }
  hud.classList.add('practice')
  $('#tutorial').hidden = false
  paintTutorial()
}
function paintTutorial() {
  if (!tutorial) return
  const step = tutorial.step
  const s = styles[selection]
  const lessons: [string, string[], string][] = [
    ['Move', ['W', 'A', 'S', 'D'], 'Walk around. Move the mouse to look.'],
    ['Run and jump', ['Shift', '+', 'Space'], 'Hold Shift to run, then jump!'],
    ['Power move · ' + s.mobility, ['E'], powerHints[selection]],
    ['Attack · ' + s.basic, ['LMB'], selection === 2 ? 'Land on the ground, then click to attack.' : 'Click to attack. Hold to keep attacking!'],
    ['Super · ' + s.move, ['RMB'], selection === 2 ? 'Stand on the ground, then right-click to stomp. It uses energy.' : 'Right-click for your super move. It uses energy.'],
    ['Shield · ' + s.guard, ['Q'], shieldHints[selection]],
  ]
  const [title, keys, text] = lessons[step]
  $('#tutorial-progress').innerHTML = lessons
    .map((_, k) => '<i class="' + (k < step || (k === step && tutorial!.completedAt >= 0) ? 'done' : k === step ? 'now' : '') + '"></i>')
    .join('')
  $('#tutorial-title').textContent = title
  $('#tutorial-keys').innerHTML = keys.map(keycap).join('')
  $('#tutorial-instruction').textContent = text
}
function cheer() {
  const el = $('#cheer')
  el.textContent = cheers[Math.floor(Math.random() * cheers.length)]
  el.hidden = true
  void el.offsetWidth
  el.hidden = false
  tone(660, 0.12, 'triangle', 0.06, 990)
  setTimeout(() => tone(880, 0.16, 'triangle', 0.05, 1320), 110)
}
function advanceTutorial(c: ReturnType<typeof empty>) {
  if (!tutorial) return
  if (tutorial.completedAt >= 0) {
    if (match.time - tutorial.completedAt < 0.9) return
    $('#cheer').hidden = true
    if (++tutorial.step === 6) {
      showPanel('tutorialDone')
      return
    }
    tutorial.completedAt = -1
    paintTutorial()
    return
  }
  const a = match.me
  const events = match.events.filter(e => e.who === selection)
  const event = (type: string) => events.some(e => e.type === type)
  const done = tutorial.step === 0 ? Math.hypot(a.p.x - tutorial.startX, a.p.z - tutorial.startZ) > 2
    : tutorial.step === 1 ? c.sprint && event('jump')
    : tutorial.step === 2 ? events.some(e => e.type === 'mobility' && e.text !== 'Dodge' && e.text !== 'Dismount')
    : tutorial.step === 3 ? event('technique')
    : tutorial.step === 4 ? event('release')
    : event('guard')
  if (done) {
    tutorial.completedAt = match.time
    paintTutorial()
    cheer()
  }
}
function stopPointer() {
  if (document.pointerLockElement) document.exitPointerLock()
  resetInput()
}
function showPanel(which: 'help' | 'paused' | 'result' | 'tutorialDone') {
  state = which
  stopPointer()
  acc = 0
  panel.hidden = false
  $('#help').hidden = which === 'result' || which === 'tutorialDone'
  $('#tutorial-summary').hidden = which !== 'tutorialDone'
  if (which === 'tutorialDone')
    $('#tutorial-summary').innerHTML = 'Hit rivals to fill your <b>Surge</b> meter. When it glows, press ' + keycap('R') + ' for a free super move!'
  $('#cheer').hidden = true
  panel.querySelectorAll('details').forEach((item) => (item.open = false))
  lobby.inert = true
  hud.inert = true
  $('#continue').hidden = which === 'result'
  $('#again').hidden = which !== 'result'
  $('#restart').hidden = which !== 'paused'
  $('#restart').textContent = 'Restart'
  $('#back').hidden = which === 'help'
  $('#continue').textContent = which === 'help' ? 'Back' : which === 'tutorialDone' ? 'Play!' : 'Resume'
  $('#panel-title').textContent = which === 'help' ? 'How to play'
    : which === 'paused' ? 'Paused'
    : which === 'tutorialDone' ? styles[selection].name + ' is ready!' : outcome()
  $('#result').innerHTML = which === 'result' ? board() : ''
  const c = which === 'result' ? $('#again') : $('#continue')
  c.focus()
}
function resume() {
  if (state === 'tutorialDone') {
    enter()
    return
  }
  if (state === 'help') {
    state = 'lobby'
    panel.hidden = true
    lobby.inert = false
    $('#guide').focus()
    return
  }
  if (state !== 'paused') return
  armAudio()
  hud.inert = false
  state = 'live'
  panel.hidden = true
  resetInput()
  prev = performance.now()
  acc = 0
  lock()
}
function toLobby() {
  state = 'lobby'
  tutorial = null
  stopPointer()
  panel.hidden = hud.hidden = true
  lobby.hidden = false
  lobby.inert = false
  $('#start').focus()
  choose(selection)
}
function board() {
  return [...match.fighters]
    .sort((a, b) => b.score - a.score || a.deaths - b.deaths)
    .map(
      (a) =>
        '<div class="score-line ' +
        (a.id === selection ? 'me' : '') +
        '" style="--swatch:' + styles[a.id].color + '"><span>' +
        elementIcons[a.id] +
        styles[a.id].name +
        (a.id === selection ? ' (you)' : '') +
        '</span><b>' +
        a.score +
        ' KO</b></div>',
    )
    .join('')
}
function outcome() {
  const max = Math.max(...match.fighters.map((a) => a.score)),
    w = match.fighters.filter((a) => a.score === max)
  return w.length > 1 ? "It's a tie!" : w[0].id === selection ? 'You win!' : styles[w[0].id].name + ' wins!'
}
$('#start').onclick = enter
$('#tutorial-start').onclick = startTutorial
$('#guide').onclick = () => showPanel('help')
$('#continue').onclick = resume
$('#again').onclick = enter
$('#restart').onclick = () => tutorial ? startTutorial() : enter()
$('#back').onclick = toLobby
function look(dx: number, dy: number) {
  match.me.yaw -= dx * 0.0023 * settings.sens
  match.me.pitch = Math.max(-1.2, Math.min(1.2, match.me.pitch - dy * 0.0021 * settings.sens))
}
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas
  if (pointerWasLocked && !locked && state === 'live') showPanel('paused')
  pointerWasLocked = locked
})
window.addEventListener('blur', () => {
  if (state === 'live') showPanel('paused')
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'live') showPanel('paused')
})
window.addEventListener('mousemove', (e) => {
  if (state === 'live' && (document.pointerLockElement === canvas || dragLook)) look(e.movementX, e.movementY)
})
canvas.addEventListener('mousedown', (e) => {
  if (state !== 'live') return
  e.preventDefault()
  buttons.add(e.button)
  pressed.add('Mouse' + e.button)
  dragLook = true
  if (!document.pointerLockElement) lock()
})
window.addEventListener('mouseup', (e) => {
  buttons.delete(e.button)
  dragLook = buttons.size > 0
})
window.addEventListener('contextmenu', (e) => {
  if (state === 'live') e.preventDefault()
})
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (e.repeat) return
    if (state === 'live') {
      e.preventDefault()
      showPanel('paused')
    } else if (state === 'paused' || state === 'help') {
      e.preventDefault()
      resume()
    }
    return
  }
  if (state !== 'live') return
  if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'AltLeft')
    e.preventDefault()
  if (!e.repeat) pressed.add(e.code)
  keys.add(e.code)
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
function input() {
  const c = empty(),
    key = (n: string) => keys.has(n),
    edge = (n: string) => pressed.delete(n)
  c.x = Number(key('KeyD')) - Number(key('KeyA'))
  c.z = Number(key('KeyW')) - Number(key('KeyS'))
  c.jump = edge('Space') || key('Space')
  c.sprint = key('ShiftLeft') || key('ShiftRight')
  c.slide = edge('KeyC') || edge('ControlLeft')
  c.mobility = edge('KeyE')
  c.guard = edge('KeyQ')
  c.ultimate = edge('KeyR')
  c.dodge = edge('KeyV')
  // Remember a short tap through a frame boundary or the end of a cooldown.
  const quickTap = edge('Mouse0'), quickKey = edge('KeyK')
  const signatureTap = edge('Mouse2'), signatureKey = edge('KeyJ')
  if (match.me.hp > 0) {
    if (quickTap || quickKey) quickTapUntil = match.time + rules.attackBuffer
    if (signatureTap || signatureKey) signatureTapUntil = match.time + rules.attackBuffer
  } else {
    quickTapUntil = signatureTapUntil = -1
  }
  c.quick = match.time <= quickTapUntil || buttons.has(0) || key('KeyK')
  c.signature = match.time <= signatureTapUntil
  c.melee = edge('KeyF') || key('KeyF')
  match.me.yaw += (Number(key('ArrowLeft')) - Number(key('ArrowRight'))) * rules.step * 2.1
  match.me.pitch = Math.max(
    -1.2,
    Math.min(1.2, match.me.pitch + (Number(key('ArrowUp')) - Number(key('ArrowDown'))) * rules.step * 1.7),
  )
  return c
}
const feed: { s: string; until: number }[] = []
function handleEvents() {
  for (const e of match.events) {
    const own = e.who === selection,
      source = match.fighters[e.who].p,
      dx = source.x - match.me.p.x,
      dz = source.z - match.me.p.z,
      distance = source.distanceTo(match.me.p),
      near = distance < 26,
      pan = (-Math.cos(match.me.yaw) * dx + Math.sin(match.me.yaw) * dz) / Math.max(1, Math.hypot(dx, dz)),
      level = 1 / (1 + distance * 0.15)
    if (own && (e.type === 'technique' || e.type === 'cast')) {
      if (e.type === 'technique') quickTapUntil = -1
      else signatureTapUntil = -1
      attackFlashUntil = match.time + .11
    }
    if (e.type === 'frag') {
      const tag = (id: number) => '<span style="color:' + styles[id].color + '">' + styles[id].name + '</span>'
      feed.unshift({ s: tag(e.who) + icons.ko + tag(e.other!), until: match.time + 4 })
      feed.splice(3)
      if (own) {
        notice('KO! ' + styles[e.other!].name, 1.4, true)
        tone(620, 0.16, 'sine', 0.065, 970)
      }
    } else if (e.type === 'ultimate' && near) {
      notice(own ? 'Surge!' : styles[e.who].name + ' used Surge!', 1.2, own)
      tone(165,.35,'triangle',own ? .085 : .055 * level,740,pan)
    } else if (e.type === 'hit') {
      if (own) {
        hitUntil = match.time + 0.18
        tone(760, 0.05, 'sine', 0.036, 520)
      }
      if (e.other === selection) {
        hurtUntil = match.time + 0.19
        hitFrom = Math.atan2(dx, dz)
      }
    } else if (e.type === 'release' && near) {
      tone(
        [400, 230, 92, 142][e.who],
        0.22,
        'triangle',
        own ? 0.085 : 0.055 * level,
        [240, 138, 56, 85][e.who],
        pan,
      )
    } else if (e.type === 'technique' && near) {
      tone([520, 285, 94, 154][e.who], [0.16, 0.20, 0.24, 0.23][e.who], 'triangle', own ? 0.04 : 0.03 * level, [230, 560, 42, 64][e.who], pan)
    } else if (e.type === 'counter' && near) {
      if (own) notice('Counter!', 0.9)
      else if (e.other === selection) notice('Countered!', 0.9)
      tone(420, 0.14, 'triangle', own ? 0.06 : 0.035 * level, 840, pan)
    } else if (e.type === 'block' && own) {
      notice('Blocked!')
      tone(530, 0.11)
    } else if (e.type === 'pickup' && own) {
      notice(e.text === 'charge' ? 'Fast attacks!' : e.text === 'health' ? '+35 health' : '+45 energy')
      tone(470, 0.14, 'sine', 0.04, 740)
    } else if (e.type === 'mobility' && own) {
      notice(e.text || 'Dodge', 0.65)
      tone(210, 0.1, 'triangle', 0.03, 420)
    } else if (e.type === 'lift' && near) {
      tone(105, 0.24, 'triangle', own ? 0.05 : 0.02, 500)
      if (own) notice(e.text || 'Lift', 0.5)
    } else if (own && e.type === 'slide') {
      tone(185, 0.15, 'triangle', 0.031, 59)
    } else if (own && e.type === 'jump') {
      tone(122, 0.075, 'sine', 0.026, 218)
    } else if (own && e.type === 'land') {
      tone(98, 0.085, 'triangle', 0.04, 44)
    } else if (e.type === 'guard' && own) notice(styles[selection].guard, 0.62)
  }
  match.events.length = 0
}
const hpFill = $('.gauge i'), hpText = $('#hp'), vitals = $('.vitals'), energyFill = $('#energy-fill')
function paintHUD() {
  const a = match.me,
    s = styles[selection],
    left = Math.ceil(match.remaining)
  $('#timer').textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')
  $('#myscore').textContent = String(a.score)
  hpText.textContent = String(Math.max(0, Math.ceil(a.hp)))
  hpFill.style.width = Math.max(0, 100 * a.hp / a.maxHealth) + '%'
  vitals.classList.toggle('low', a.hp > 0 && a.hp / a.maxHealth <= 0.3)
  energyFill.style.width = Math.max(0, Math.min(100, a.energy / rules.energy * 100)) + '%'
  const alive = a.hp > 0
  // Ability slots: dim when unavailable, sweep while cooling down.
  setSlot('quick', a.shotCD, alive && selection === 2 && !a.ground, 'Land')
  slots.quick.el.classList.toggle('boost', a.charge > 0)
  const superGrounded = selection !== 2 || a.ground
  setSlot('super', a.signatureCD, alive && a.signatureCD <= 0.05 && (!superGrounded || a.energy < s.energy), superGrounded ? 'Energy' : 'Land')
  slots.super.el.classList.toggle('active', !!a.cast && !a.cast.surge)
  slots.surge.el.classList.toggle('active', !!a.cast?.surge)
  const powerOff = a.energy < 13 || (selection === 3 && a.flareCharges <= 0) || (selection === 2 && !a.ground)
  setSlot('power', a.mobilityCD, alive && a.mobilityCD <= 0.05 && powerOff, selection === 2 && !a.ground ? 'Land' : 'Energy')
  const charges = slots.power.el.querySelector<HTMLElement>('.charges')!
  charges.hidden = selection !== 3
  if (selection === 3) charges.querySelectorAll('i').forEach((pip, k) => pip.classList.toggle('on', k < a.flareCharges))
  setSlot('shield', a.guardCD, alive && a.guardCD <= 0.05 && a.energy < rules.guardCost, 'Energy')
  const ult = Math.floor(a.ultimate)
  slots.surge.el.style.setProperty('--p', String(ult / 100))
  slots.surge.el.classList.toggle('ready', ult >= 100)
  slots.surge.el.title = 'Surge ' + ult + '%'
  const mid = $('.mid')
  mid.hidden = alive && match.time > noteUntil
  mid.classList.toggle('big', alive && noteBig)
  mid.textContent = !alive ? 'Back in ' + Math.max(0, a.dead).toFixed(1) : note
  $('.reticle').classList.toggle('hit', match.time < hitUntil)
  const bearing = $('#bearing')
  bearing.hidden = !hurtUntil || !alive || match.time > hurtUntil + 0.38
  if (!bearing.hidden) bearing.style.transform = 'translate(-50%,-50%) rotate(' + (a.yaw - hitFrom) + 'rad)'
  $('.hurt').style.opacity = !settings.motion && match.time < hurtUntil ? '.55' : '0'
  const items = feed.filter((x) => x.until > match.time)
  $('.feed').innerHTML = items.map((x) => '<div>' + x.s + '</div>').join('')
  const b = $('.mini-board')
  b.hidden = !keys.has('Tab')
  if (!b.hidden) {
    $('#tab-scores').innerHTML = board()
    drawMap(a, match.pickups)
  }
}
function frame(now: number) {
  const dt = Math.min(0.12, Math.max(0, (now - prev) / 1000))
  prev = now
  total += dt
  if (loaded && (state === 'lobby' || state === 'help')) view.preview(selection, total)
  if (state === 'live') {
    acc += dt
    while (acc >= rules.step && !match.ended) {
      const controls = input()
      match.tick(controls)
      if (tutorial) {
        match.remaining = rules.seconds
        advanceTutorial(controls)
      }
      handleEvents()
      acc -= rules.step
      if (state !== 'live') break
    }
    $('.reticle').classList.toggle('fired', match.time < attackFlashUntil)
    view.render(match, match.time, dt, Math.min(1, acc / rules.step))
    statsClock -= dt
    if (statsClock <= 0) {
      paintHUD()
      statsClock = 0.052
    }
    if (match.ended) {
      paintHUD()
      showPanel('result')
    }
  }
  requestAnimationFrame(frame)
}
window.addEventListener('resize', () => view.resize())
view
  .load()
  .then(() => {
    loaded = true
    applySettings()
    const start = $<HTMLButtonElement>('#start')
    start.disabled = false
    start.textContent = 'Play!'
    $<HTMLButtonElement>('#tutorial-start').disabled = false
    requestAnimationFrame(frame)
  })
  .catch((err) => {
    $('#start').textContent = 'The arena could not load'
    $('.rules').textContent = String(err?.message || err)
    console.error(err)
  })
