import displayFont from './fonts/barlow-condensed-latin-800-italic.woff2'
import { ArenaView } from './artists'
import { Match, empty } from './sim'
import { createCourtMap } from './courtMap'
import { areaName } from './district'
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
const tutorialHints = [
  'Press E to ride the air. Steer with WASD. Hold Space to float, or spring off a wall.',
  'Press E on the ground to carve an ice lane. Steer into a corner to bank through it.',
  'Press E while grounded to vault upward. Q can raise a wall that you can turn into a ramp.',
  'Press E to dash. Aim toward a wall and tap Space on contact to kick away.',
]
let settings = {
  low: false,
  waterStyle: 'roster' as 'cel'|'ink'|'voxel'|'roster',
  motion: matchMedia('(prefers-reduced-motion:reduce)').matches,
  sound: true,
  sens: 1,
}
try {
  Object.assign(settings, JSON.parse(localStorage.getItem('electric-dusk-settings') || '{}'))
} catch {}
const keys = new Set<string>(),
  buttons = new Set<number>(),
  pressed = new Set<string>()
const choices = $('.fighters')
for (const [i, s] of styles.entries()) {
  const button = document.createElement('button')
  button.className = 'pick'
  button.style.setProperty('--swatch', s.color)
  button.innerHTML = '<b>' + s.name + '</b><small>' + s.move + '</small>'
  button.onclick = () => choose(i)
  choices.append(button)
}
function choose(i: number) {
  selection = i
  const s = styles[i]
  document.documentElement.style.setProperty('--el', s.color)
  $('#preview-style').textContent = s.name
  $('#preview-move').textContent = s.move
  const kit = kits[i]
  $('#kit-weight').textContent = kit.weight + ' · ' + kit.health + ' HP · ' + kit.sprint.toFixed(1) + ' m/s sprint'
  $('#kit-tip').textContent = ['Ride walls and change direction in the air.', 'Carve ice around corners and pull rivals closer.', 'Raise cover and vault over it.', 'Chain dashes and kick off walls.'][i]
  $('#guide-kit').textContent = kit.tip + ' Your guard counters ' + styles[kit.beats].name + '.'
  $('#tutorial-start').textContent = 'Learn ' + s.name + ' movement'
  Array.from(choices.children).forEach((c, k) => c.setAttribute('aria-pressed', String(i === k)))
}
choose(0)
for (const name of ['low', 'motion', 'sound'] as const) {
  const box = $<HTMLInputElement>('#' + name)
  box.checked = settings[name]
  box.onchange = () => {
    settings[name] = box.checked
    applySettings()
  }
}
const waterStyle = $<HTMLSelectElement>('#water-style')
if (!['cel','ink','voxel','roster'].includes(settings.waterStyle)) settings.waterStyle='voxel'
waterStyle.value=settings.waterStyle
waterStyle.onchange=()=>{
  settings.waterStyle=waterStyle.value as typeof settings.waterStyle
  applySettings()
}
const sens = $<HTMLInputElement>('#sens')
sens.value = String(settings.sens)
sens.oninput = () => {
  settings.sens = Number(sens.value)
  applySettings()
}
function applySettings() {
  view.reduced = settings.motion
  view.setArtwork(settings.waterStyle)
  view.low = settings.low
  view.resize()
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
        if (state === 'live') notice('Drag to aim · arrow keys also look', 2.5)
      })
  } catch {
    notice('Drag to aim · arrow keys also look', 2.5)
  }
}
function notice(msg: string, seconds = 1.2) {
  note = msg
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
    Number($<HTMLSelectElement>('#difficulty').selectedIndex),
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
  $('#kitname').textContent = styles[selection].move
  $('#hud-fighter').textContent = styles[selection].name.toUpperCase()
  $('#hp-max').textContent = String(match.me.maxHealth)
  $('#tech-name').textContent = styles[selection].basic
  $('.feed').replaceChildren()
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
  const titles = ['Move', 'Sprint and jump', styles[selection].mobility, 'Elemental attack', styles[selection].move, styles[selection].guard]
  const descriptions = [
    'Move with WASD. Look around with the mouse or arrow keys.',
    'Hold Shift to sprint, then press Space to jump. You can steer in the air.',
    tutorialHints[selection],
    (selection === 2 ? 'Land, then left-click' : 'Left-click') + ' to use ' + styles[selection].basic + '. Hold for repeated attacks.',
    'Right-click to use ' + styles[selection].move + '.',
    'Press Q to defend. Turn toward an incoming attack when fighting.',
  ]
  $('#tutorial-progress').textContent = (step + 1) + ' / ' + titles.length
  $('#tutorial-title').textContent = titles[step]
  $('#tutorial-instruction').textContent = descriptions[step]
  $('#tutorial-status').textContent = tutorial.completedAt < 0 ? '' : 'Done'
}
function advanceTutorial(c: ReturnType<typeof empty>) {
  if (!tutorial) return
  if (tutorial.completedAt >= 0) {
    if (match.time - tutorial.completedAt < 0.55) return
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
  if (which === 'tutorialDone') $('#tutorial-summary').textContent = styles[selection].name + ': ' + tutorialHints[selection]
  for (const item of panel.querySelectorAll('details')) item.open = false
  lobby.inert = true
  hud.inert = true
  $('#continue').hidden = which === 'result'
  $('#again').hidden = which !== 'result'
  $('#restart').hidden = which !== 'paused'
  $('#restart').textContent = tutorial ? 'Restart practice' : 'Restart match'
  $('#back').hidden = which === 'help'
  $('#continue').textContent = which === 'help' ? 'Back to fighter select' : which === 'tutorialDone' ? 'Start match' : tutorial ? 'Resume practice' : 'Resume match'
  $('#panel-title').textContent = which === 'help' ? 'Controls & settings'
    : which === 'paused' ? (tutorial ? 'Practice paused' : 'Match paused')
    : which === 'tutorialDone' ? styles[selection].name + ' ready for battle' : outcome()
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
        '"><span>' +
        styles[a.id].name +
        (a.id === selection ? ' · You' : '') +
        '</span><b>' +
        a.score +
        ' KO</b></div>',
    )
    .join('')
}
function outcome() {
  const max = Math.max(...match.fighters.map((a) => a.score)),
    w = match.fighters.filter((a) => a.score === max)
  return w.length > 1 ? 'Time · Draw' : w[0].id === selection ? 'You win' : styles[w[0].id].name + ' wins'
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
      const msg = styles[e.who].name + ' › ' + styles[e.other!].name + '   /   ' + e.text
      feed.unshift({ s: msg, until: match.time + 4 })
      feed.splice(4)
      if (own) {
        notice('Knockout · ' + styles[e.other!].name)
        tone(620, 0.16, 'sine', 0.065, 970)
      }
    } else if (e.type === 'ultimate' && near) {
      notice(styles[e.who].name + ' · Surge')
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
      if (own || e.other === selection) notice(styles[e.who].name + ' · ' + e.text, 0.9)
      tone(420, 0.14, 'triangle', own ? 0.06 : 0.035 * level, 840, pan)
    } else if (e.type === 'block' && own) {
      notice(e.text || 'Guard')
      tone(530, 0.11)
    } else if (e.type === 'pickup' && own) {
      notice(e.text === 'charge' ? 'Overcharge · faster quick attacks' : e.text === 'health' ? '+35 health' : '+45 energy')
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
function paintHUD() {
  const a = match.me,
    s = styles[selection],
    left = Math.ceil(match.remaining)
  $('#timer').textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')
  $('#zone').textContent = areaName(a.p.x, a.p.y, a.p.z)
  $('#myscore').textContent = String(a.score)
  $('#hp').textContent = String(Math.ceil(a.hp))
  $('.gauge i').style.width = 100 * a.hp / a.maxHealth + '%'
  const low = a.hp > 0 && a.hp/a.maxHealth <= .3
  $('.vitals').classList.toggle('low',low)
  $('#condition').textContent = low ? 'LOW HEALTH' : 'HEALTH'
  const ult = Math.floor(a.ultimate)
  $('#ult-state').textContent = a.cast?.surge ? 'ACTIVE' : ult >= 100 ? (a.cast ? 'HELD' : 'READY') : ult + '%'
  $('.charge-panel').classList.toggle('ready',ult>=100)
  $('.charge-panel').classList.toggle('coil',a.charge>0)
  $('.ult-track i').style.width = ult + '%'
  $('.ult-track').setAttribute('aria-valuenow',String(ult))
  $('#coil-state').textContent = a.charge > 0 ? 'COIL · ' + a.charge.toFixed(1) + 's' : ''
  $('#energy').textContent = String(Math.floor(a.energy))
  $('#ready').textContent =
    a.hp <= 0
      ? 'RESPAWNING'
      : a.cast && a.cast.age < s.release
        ? 'STRIKING'
        : a.signatureCD > 0
          ? 'Ready in ' + a.signatureCD.toFixed(1) + ' s'
          : a.energy < s.energy
            ? 'Needs energy'
            : 'Ready'
  const guard = a.guardCD > .05 ? 'Guard ' + a.guardCD.toFixed(1) + 's' : 'Guard'
  const move = selection === 3 ? 'Move ' + a.flareCharges + '/2'
    : a.mobilityCD > .05 ? 'Move ' + a.mobilityCD.toFixed(1) + 's' : 'Move'
  $('#kitcool').textContent = 'Q ' + guard + '   ·   E ' + move
  $('#quick-state').textContent = selection === 2 && !a.ground ? 'Land to attack'
    : a.shotCD > .05 ? a.shotCD.toFixed(1) + 's' : ''
  const mid = $('.mid')
  mid.hidden = a.hp > 0 && match.time > noteUntil
  mid.textContent = a.hp <= 0 ? 'Return to court · ' + Math.max(0, a.dead).toFixed(1) + ' s' : note
  $('.reticle').classList.toggle('hit', match.time < hitUntil)
  const bearing = $('#bearing')
  bearing.hidden = !hurtUntil || a.hp <= 0 || match.time > hurtUntil + 0.38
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
    start.textContent = 'Enter Transit Court  →'
    $<HTMLButtonElement>('#tutorial-start').disabled = false
    requestAnimationFrame(frame)
  })
  .catch((err) => {
    $('#start').textContent = 'Unable to load WebGL arena'
    $('.rules').textContent = String(err?.message || err)
    console.error(err)
  })
