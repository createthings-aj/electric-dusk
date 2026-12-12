import { Vector3 } from 'three'
import displayFont from './fonts/barlow-condensed-latin-800-italic.woff2'
import { ArenaView } from './artists'
import { Match, empty } from './sim'
import { createCourtMap } from './courtMap'
import { useMap, signalWorks, map as activeMap } from './level'
import { mapById } from './maps'
import { setupOnline, openMaps, openOnline, onlineFighter, sendInputs, leaveOnline, backToRoom, playerId, ping } from './online'
import { AdaptiveQuality } from './adaptiveQuality'
import { VERSION, report, watchErrors, matchStarted, matchFrame, matchEnded } from './telemetry'
import { hitKind, guardedPairs, type MarkerKind } from './hitKind'
import { DONATE_URL } from './links'
import { setupFeedback, openFeedback, closeFeedback, feedbackOpen } from './feedback'
import { applyMatch, packInput, unpackInput } from './net/snapshot'
import type { NetEvent, NetInput, ServerMsg, Slot } from './net/protocol'
import anchorData from './net/anchors.json'
import { elementIcons, icons, keycap } from './icons'
import { rules, styles, kits } from './tuning'
import { renderer } from './art/strike/court'
import { armAudio as startAudio, setAudio, sfx, startMusic, duckMusic, skipSong, loadSamples, type Element as Elem } from './audio'
const displayFace = new FontFace('Barlow Condensed', 'url(' + displayFont + ')', {
  weight: '800',
  style: 'italic',
})
displayFace
  .load()
  .then((face) => document.fonts.add(face))
  .catch(() => {})
const $ = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector<T>(q)!
let drawMap = createCourtMap($<HTMLCanvasElement>('#court-plan')),
  plannedMap = activeMap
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
  music: true,
  sens: 1,
  /** Overall volume and music volume, 0 to 1. */
  volume: 1,
  musicVolume: 0.65,
  /** True once the player has moved the music slider; until then the music stays at the default above. */
  musicSet: false,
  /** Ctrl slides as well as C. Off for players whose browser grabs Ctrl shortcuts (Ctrl+W closes a tab on Windows). */
  ctrlSlide: true,
  level: 0,
  map: 'signal-works',
}
try {
  // Settings saved before the Rift Riot rename are carried over once.
  Object.assign(settings, JSON.parse(localStorage.getItem('rift-riot-settings') || localStorage.getItem('electric-dusk-settings') || '{}'))
} catch {}
if (!(settings.sens >= 0.5 && settings.sens <= 2)) settings.sens = 1
if (!(settings.volume >= 0 && settings.volume <= 1)) settings.volume = 1
// Music starts at 65% (100% was too loud). Players who never moved the slider get the new default too.
if (!settings.musicSet || !(settings.musicVolume >= 0 && settings.musicVolume <= 1)) settings.musicVolume = 0.65
if (![0, 1, 2].includes(settings.level)) settings.level = 0
const keys = new Set<string>(),
  buttons = new Set<number>(),
  pressed = new Set<string>()
// The element picker: in the lobby, and smaller copies in the online room and on the results screen, kept in step.
const choices = $('.fighters')
const pickRows = [choices, $('#room-fighters'), $('#result-fighters')]
for (const row of pickRows)
  for (const [i, s] of styles.entries()) {
    const button = document.createElement('button')
    button.className = 'pick'
    button.dataset.fighter = String(i)
    button.style.setProperty('--swatch', s.color)
    button.innerHTML = elementIcons[i] + '<b>' + s.name + '</b>'
    button.setAttribute('aria-label', s.name)
    button.onclick = () => choose(i, true)
    row.append(button)
  }
function choose(i: number, picked = false) {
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
  if (picked) {
    sfx.pick(i as Elem)
    onlineFighter(i)
  }
  for (const row of pickRows) Array.from(row.children).forEach((c, k) => c.setAttribute('aria-pressed', String(i === k)))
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
for (const name of ['low', 'motion', 'sound', 'music'] as const) {
  const box = $<HTMLInputElement>('#' + name)
  box.checked = settings[name]
  box.onchange = () => {
    settings[name] = box.checked
    applySettings()
  }
}
const ctrlSlide = $<HTMLInputElement>('#ctrl-slide')
ctrlSlide.checked = settings.ctrlSlide
ctrlSlide.onchange = () => {
  settings.ctrlSlide = ctrlSlide.checked
  applySettings()
}
const sens = $<HTMLInputElement>('#sens')
sens.value = String(settings.sens)
sens.oninput = () => {
  settings.sens = Number(sens.value)
  applySettings()
}
for (const [id, key] of [['volume', 'volume'], ['music-volume', 'musicVolume']] as const) {
  const slider = $<HTMLInputElement>('#' + id)
  const show = () => ($('#' + id + '-pct').textContent = Math.round(settings[key] * 100) + '%')
  slider.value = String(settings[key])
  show()
  slider.oninput = () => {
    settings[key] = Number(slider.value)
    if (key === 'musicVolume') settings.musicSet = true
    show()
    applySettings()
  }
  // A click on release, so the effects level can be heard while setting it.
  if (key === 'volume') slider.onchange = () => sfx.click()
}
function applySettings() {
  view.reduced = settings.motion
  document.body.classList.toggle('calm', settings.motion)
  // The approved cel-shaded roster is the only artwork offered to players.
  view.setArtwork('roster')
  view.low = settings.low
  setAudio(settings.sound, settings.music, settings.volume, settings.musicVolume)
  view.resize()
  saveSettings()
}
function saveSettings() {
  try {
    localStorage.setItem('rift-riot-settings', JSON.stringify(settings))
  } catch {}
}
function armAudio() {
  setAudio(settings.sound, settings.music, settings.volume, settings.musicVolume)
  startAudio()
  void loadSamples()
  startMusic((title) => ($('#now-playing').textContent = title))
}
// Any first click or key in the lobby starts the soundtrack.
addEventListener('pointerdown', armAudio, { once: true })
addEventListener('keydown', armAudio, { once: true })
document.addEventListener('click', (e) => {
  if ((e.target as Element).closest?.('button:not(.pick), .level')) sfx.click()
})
$('#next-song').onclick = () => {
  armAudio()
  skipSong()
}
let surgeWasReady = false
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
// ── Menu and HUD motion ────────────────────────────────────────────────────────
// Entrances are CSS animations that play whenever [hidden] is removed. Exits keep the element visible for a
// moment (non-interactive), then set hidden; a timer is the fallback if animationend never fires.
const noMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const exits = new WeakMap<HTMLElement, number>()
function uiShow(el: HTMLElement) {
  clearTimeout(exits.get(el))
  el.classList.remove('ui-out')
  el.hidden = false
}
function uiHide(el: HTMLElement) {
  if (el.hidden || el.classList.contains('ui-out')) return
  const ms = noMotion() ? 0 : settings.motion ? 100 : 200
  if (!ms) {
    el.hidden = true
    return
  }
  const done = () => {
    clearTimeout(exits.get(el))
    el.removeEventListener('animationend', done)
    if (el.classList.contains('ui-out')) {
      el.classList.remove('ui-out')
      el.hidden = true
    }
  }
  el.classList.add('ui-out')
  el.addEventListener('animationend', done)
  exits.set(el, window.setTimeout(done, ms))
}
let bannerTimer = 0
function banner(text: string, color: string, down = false) {
  const el = $('#ko-banner')
  clearTimeout(bannerTimer)
  el.hidden = true
  el.textContent = text
  el.style.setProperty('--c', color)
  el.classList.toggle('down', down)
  void el.offsetWidth
  el.hidden = false
  bannerTimer = window.setTimeout(() => (el.hidden = true), 720)
}
let arcTimer = 0
function damageArc(deg: number) {
  const el = $('#dmg-arc')
  clearTimeout(arcTimer)
  el.classList.remove('on', 'static')
  el.style.setProperty('--a', deg.toFixed(1) + 'deg')
  void el.offsetWidth
  if (noMotion() || settings.motion) {
    el.classList.add('static')
    arcTimer = window.setTimeout(() => el.classList.remove('static'), 300)
  } else el.classList.add('on')
}
// ── Online play ────────────────────────────────────────────────────────────────
// The server runs the real match. This browser runs its own copy so your moves show at once:
// each snapshot from the server replaces the copy, then the inputs the server has not used yet are replayed.
let net: null | {
  seq: number
  pending: NetInput[]
  outbox: NetInput[]
  /** Clock rate the server asked for (1.05 while our inputs arrive late, 0.97 to drain a spare backlog). */
  pace: number
  names: Map<number, string>
  over: boolean
  /** Facing comes from the server at the start and after each respawn; after that this browser owns it. */
  synced: boolean
  /** Last server tick and the last of our inputs it had used (for checks). */
  k: number
  a: number
  snaps: number
  /** When inputs last went out (frame time, ms). */
  sentAt: number
  /** Test hook: [fighter, metres] for each correction a snapshot made. */
  corrections: [number, number][]
} = null
const onlineAnchors = anchorData.map(([x, y, z]) => new Vector3(x, y, z))
// A fight can start before the arena has finished loading (a player who joins quickly, or cold caches after a
// release): keep the start and begin as soon as it has, rather than leaving the player out of their own fight.
let startWhenLoaded: Extract<ServerMsg, { t: 'start' }> | null = null, startHeardAt = 0
function startOnline(msg: Extract<ServerMsg, { t: 'start' }>) {
  if (msg !== startWhenLoaded) startHeardAt = performance.now()
  if (!loaded) {
    startWhenLoaded = msg
    return
  }
  startWhenLoaded = null
  const mine = msg.slots.find((s: Slot) => s.id === playerId)
  if (!mine) return
  for (let i = 0; i < 4; i++) view.clearCorrection(i)
  choose(mine.fighter)
  showMap(mapById(msg.map))
  match = new Match(mine.fighter, 1, onlineAnchors, rules.seconds, rules.limit, msg.seed)
  for (const s of msg.slots) if (s.fighter !== mine.fighter) {
    match.humans.add(s.fighter)
    match.inputs[s.fighter] = empty()
  }
  net = { seq: 0, pending: [], outbox: [], pace: 1, names: new Map(msg.slots.map((s: Slot) => [s.fighter, s.name])), over: false, synced: false, k: 0, a: 0, snaps: 0, sentAt: 0, corrections: [] }
  beginPlay()
  // The server holds the fight still for msg.count seconds: count down the part that is left.
  const left = (msg.count ?? 0) - (performance.now() - startHeardAt) / 1000
  if (left > 0) {
    countdown = left
    countShown = -1
    runCountdown(0)
  } else sfx.matchStart()
  matchStarted('online', msg.map, mine.fighter)
}
function onSnapshot(msg: Extract<ServerMsg, { t: 'snap' }>) {
  if (!net) return
  const me = match.me,
    wasDown = me.hp <= 0,
    events = match.events.splice(0)
  let yaw = me.yaw,
    pitch = me.pitch
  // Where this browser had each fighter, to blend the correction out on screen (render only).
  const before = match.fighters.map((f) => [f.p.x, f.p.y, f.p.z, f.hp > 0 ? 1 : 0])
  applyMatch(match, msg.s!)
  net.k = msg.k
  net.a = msg.a
  // The server asks for a slightly faster or slower clock to keep a small buffer of this player's inputs.
  net.pace = msg.b === 1 ? 1.05 : msg.b === -1 ? 0.97 : 1
  net.snaps++
  if (!net.synced || (wasDown && match.me.hp > 0)) {
    yaw = match.me.yaw
    pitch = match.me.pitch
    net.synced = true
  }
  net.pending = net.pending.filter((n) => n[0] > msg.a)
  for (const n of net.pending) {
    match.me.yaw = n[4]
    match.me.pitch = n[5]
    match.tick(unpackInput(n))
  }
  match.me.yaw = yaw
  match.me.pitch = pitch
  match.fighters.forEach((f, i) => {
    const [x, y, z, alive] = before[i]
    const dx = x - f.p.x, dy = y - f.p.y, dz = z - f.p.z
    if (!dx && !dy && !dz) return
    if (alive && f.hp > 0) net!.corrections.push([i, Math.hypot(dx, dy, dz)])
    // Knockouts and respawns are shown as they are.
    if (!alive || f.hp <= 0) view.clearCorrection(i)
    else view.correct(i, dx, dy, dz)
  })
  // Replayed ticks repeat effects already shown; keep what was waiting, then add what the server saw.
  match.events.length = 0
  match.events.push(...events)
  for (const e of msg.e as NetEvent[])
    if (e.who !== selection || e.type === 'frag')
      match.events.push({ ...e, p: e.p && new Vector3(e.p.x, e.p.y, e.p.z), server: true } as (typeof match.events)[number])
}
// Test hook: ?autopilot lets the bot play your fighter in solo matches (hit marker checks).
const autopilot = new URLSearchParams(location.search).has('autopilot')
if (autopilot) (window as unknown as Record<string, unknown>).riftMatch = () => match
// Test hook: ?nettest exposes the online state to browser checks.
if (new URLSearchParams(location.search).has('nettest'))
  (window as unknown as Record<string, unknown>).riftNet = () => net && {
    me: match.player, humans: [...match.humans], corrections: net.corrections.slice(-4000), seq: net.seq, k: net.k, a: net.a, snaps: net.snaps, pending: net.pending.length, pace: net.pace,
    fighters: match.fighters.map((f) => ({ x: f.p.x, y: f.p.y, z: f.p.z, yaw: f.yaw, pitch: f.pitch, hp: f.hp, score: f.score })), time: match.time, remaining: match.remaining,
    offsets: view.drawOffsets.map((o) => o.toArray()), correctionCount: net.corrections.length,
    drawn: view.rigs.map((r) => [r.root.position.x, r.root.position.y, r.root.position.z]), eye: view.eye(),
  }
function endOnline() {
  startWhenLoaded = null
  if (!net) return
  net.over = true
  match.ended = true
}
/** Seconds left in the solo countdown (3, 2, 1, Fight!). The fight is frozen until it reaches 0. */
let countdown = 0, countShown = -1
const COUNT_FROM = 3
function showCount(n: number) {
  const el = $('#countdown')
  el.className = ''
  el.textContent = n > 0 ? String(n) : 'Fight!'
  el.hidden = false
  void el.offsetWidth // restarts the animation
  el.className = 'tick' + (n > 0 ? '' : ' go')
  sfx.count(n)
}
function runCountdown(dt: number) {
  countdown = Math.max(0, countdown - dt)
  const n = Math.ceil(countdown)
  if (n !== countShown) {
    countShown = n
    showCount(n)
  }
}
function enter(practice?: unknown) {
  if (!loaded) return
  // Practice always runs on Signal Works, where the lessons are laid out.
  showMap(practice === true ? signalWorks : mapById(settings.map))

  net = null
  match = new Match(
    selection,
    settings.level,
    view.rigs.map((r) => r.anchor.clone()),
    rules.seconds,
    rules.limit,
    crypto.getRandomValues(new Uint32Array(1))[0],
  )
  beginPlay()
  if (practice === true) sfx.matchStart()
  else {
    countdown = COUNT_FROM
    countShown = -1
    runCountdown(0)
  }
  matchStarted(practice === true ? 'tutorial' : 'practice', (practice === true ? signalWorks : mapById(settings.map)).id, selection)
}
function showMap(def: Parameters<typeof useMap>[0]) {
  useMap(def)
  if (plannedMap !== activeMap) {
    drawMap = createCourtMap($<HTMLCanvasElement>('#court-plan'))
    plannedMap = activeMap
  }
}
/** Shows the HUD and starts the loop for the match in `match` (solo or online). */
function beginPlay() {
  tutorial = null
  hud.classList.remove('practice')
  $('#tutorial').hidden = true
  armAudio()
  feed.length = 0
  hud.inert = false
  state = 'live'
  lobby.inert = true
  uiHide(panel)
  uiHide(lobby)
  uiShow(hud)
  clearTimeout(bannerTimer)
  $('#ko-banner').hidden = true
  countdown = 0
  $('#countdown').hidden = true
  $('#dmg-arc').classList.remove('on', 'static')
  feedKey = ''
  $('.feed').replaceChildren()
  $('#cheer').hidden = true
  for (const id in slots) {
    slots[id].peak = 0
    slots[id].el.classList.remove('pop')
  }
  barHp = -1
  barHpPct = ''
  noteUntil = hitUntil = hurtUntil = 0
  resetInput()
  prev = performance.now()
  acc = 0
  note = ''
  view.warm()
  lock()
  paintHUD()
  duckMusic(1)
  surgeWasReady = false
}
function startTutorial() {
  if (!loaded) return
  enter(true)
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
  sfx.cheer()
}
function advanceTutorial(c: ReturnType<typeof empty>) {
  if (!tutorial) return
  if (tutorial.completedAt >= 0) {
    if (match.time - tutorial.completedAt < 0.9) return
    $('#cheer').hidden = true
    if (++tutorial.step === 6) {
      showPanel('tutorialDone')
      matchEnded('finished')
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
  uiShow(panel)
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
  $('#again').textContent = net ? 'Back to the room' : 'Play again'
  $('#restart').hidden = which !== 'paused' || !!net
  $('#restart').textContent = 'Restart'
  $('#back').hidden = which === 'help'
  $('#continue').textContent = which === 'help' ? 'Back' : which === 'tutorialDone' ? 'Play!' : 'Resume'
  $('#panel-title').textContent = which === 'help' ? 'How to play'
    : which === 'paused' ? 'Paused'
    : which === 'tutorialDone' ? styles[selection].name + ' is ready!' : outcome()
  $('#result').innerHTML = which === 'result' ? board() : ''
  // Solo: switch element before playing again (online, the room has its own picker).
  $('#result-fighters').hidden = which !== 'result' || !!net
  duckMusic(which === 'result' ? 0.7 : 0.45)
  if (which === 'result') {
    const top = Math.max(...match.fighters.map((a) => a.score))
    if (match.me.score === top) sfx.win()
    else sfx.lose()
  }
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
    uiHide(panel)
    lobby.inert = false
    $('#guide').focus()
    return
  }
  if (state !== 'paused') return
  armAudio()
  duckMusic(1)
  hud.inert = false
  state = 'live'
  uiHide(panel)
  resetInput()
  prev = performance.now()
  acc = 0
  lock()
}
function toLobby() {
  matchEnded('left', { quality: quality.level })
  state = 'lobby'
  tutorial = null
  stopPointer()
  panel.classList.remove('ui-out')
  panel.hidden = hud.hidden = true
  uiShow(lobby)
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
$('#start').onclick = () => {
  if (!loaded) return
  sfx.click()
  openMaps()
}
$('#online-start').onclick = () => openOnline()
setupOnline({
  fighter: () => selection,
  setFighter: (i) => { if (i !== selection) choose(i) },
  start: startOnline,
  snapshot: onSnapshot,
  end: endOnline,
  colors: styles.map((s) => s.color),
  names: styles.map((s) => s.name),
  playSolo: (id) => {
    settings.map = mapById(id).id
    saveSettings()
    enter()
  },
  click: () => sfx.click(),
})
$('#tutorial-start').onclick = startTutorial
$('#guide').onclick = () => showPanel('help')
$('#continue').onclick = resume
$('#again').onclick = () => {
  if (!net) return enter()
  net = null
  toLobby()
  backToRoom()
}
$('#restart').onclick = () => tutorial ? startTutorial() : enter()
$('#back').onclick = () => {
  if (net) {
    net = null
    leaveOnline()
  }
  toLobby()
}
$('#menu-btn').onclick = () => {
  if (state === 'live') showPanel('paused')
}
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
  // The feedback form takes the keyboard while it is open: Esc closes it, everything else is typing.
  if (feedbackOpen()) {
    if (e.code === 'Escape') { e.preventDefault(); closeFeedback() }
    return
  }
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
  // Cmd shortcuts belong to the browser (Mac). macOS never sends the key-up of a key pressed with Cmd held, so
  // taking it would leave it stuck down.
  if (e.metaKey) return
  // Ctrl and Alt combinations (Ctrl is a slide key) would otherwise bookmark, save, search or print the page.
  // Browsers keep a few for themselves (Ctrl+W, Ctrl+T, Ctrl+N on Windows and Linux): see beforeunload below.
  if (e.ctrlKey || e.altKey || e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow'))
    e.preventDefault()
  if (!e.repeat) pressed.add(e.code)
  keys.add(e.code)
})
window.addEventListener('keyup', (e) => {
  keys.delete(e.code)
  // Keys released while Cmd was down never report it; let go of everything with Cmd.
  if (e.code === 'MetaLeft' || e.code === 'MetaRight') keys.clear()
})
// A browser shortcut the page cannot cancel (Ctrl+W on Windows) asks before it closes a fight in progress.
window.addEventListener('beforeunload', (e) => {
  if (state === 'live' || (net && !net.over)) {
    e.preventDefault()
    e.returnValue = ''
  }
})
function input() {
  const c = empty(),
    key = (n: string) => keys.has(n),
    edge = (n: string) => pressed.delete(n)
  c.x = Number(key('KeyD')) - Number(key('KeyA'))
  c.z = Number(key('KeyW')) - Number(key('KeyS'))
  c.jump = edge('Space') || key('Space')
  c.sprint = key('ShiftLeft') || key('ShiftRight')
  c.slide = edge('KeyC') || (settings.ctrlSlide ? edge('ControlLeft') : (pressed.delete('ControlLeft'), false))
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
const feed: { s: string; until: number; k: number }[] = []
let feedSeq = 0,
  feedKey = '',
  feedSeen = new Set<number>()
/** Flashes the hit marker at the crosshair: 'hit', 'crit' (your element beats theirs), 'ko' or 'blocked'. */
const hitmarker = $('#hitmarker')
const markerRank: Record<MarkerKind, number> = { blocked: 0, hit: 1, crit: 2, ko: 3 }
let markerShown: MarkerKind = 'blocked', markerAt = -1
function hitMarker(kind: MarkerKind) {
  // Several hits in one frame (a spread, a hit then the knockout) show the strongest.
  if (markerAt === match.time && markerRank[kind] <= markerRank[markerShown]) return
  markerShown = kind
  markerAt = match.time
  hitmarker.className = ''
  void hitmarker.offsetWidth // restarts the animation
  hitmarker.className = 'on ' + kind
}
function handleEvents() {
  // A guarded hit is reported as a block, then a (reduced) hit, in the same frame.
  const guarded = guardedPairs(match.events)
  for (const e of match.events) {
    if (net && !(e as { server?: boolean }).server && (e.who !== selection || e.type === 'frag')) continue
    if (e.who < 0) {
      // The map's own set pieces.
      if (e.type === 'trainWarn') {
        notice('Train incoming! Clear the tracks', 2.4, true)
        sfx.horn()
      } else if (e.type === 'train') sfx.trainPass()
      else if (e.type === 'tide') {
        notice('Surge Tide! The canal is flooding', 2.2, true)
        sfx.tide()
      } else if (e.type === 'spotlight') {
        notice('Prime Time! Stand in the spotlight', 2.4, true)
        sfx.primeTime()
      }
      continue
    }
    const own = e.who === selection && e.other !== e.who,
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
    if (own) {
      const slot = e.type === 'technique' ? 'quick' : e.type === 'cast' ? 'super' : e.type === 'guard' ? 'shield' : e.type === 'ultimate' ? 'surge'
        : e.type === 'mobility' && e.text !== 'Dodge' && e.text !== 'Dismount' ? 'power' : ''
      if (slot) popSlot(slot)
    }
    const el = e.who as Elem,
      loud = own ? 1 : 0.7 * level
    if (e.type === 'frag') {
      const tag = (id: number) => '<span style="color:' + styles[id].color + '">' + styles[id].name + '</span>'
      // A knockout by the map itself (no rival to credit) names the hazard instead.
      feed.unshift({ s: e.who === e.other ? e.text + icons.ko + tag(e.other!) : tag(e.who) + icons.ko + tag(e.other!), until: match.time + 4, k: ++feedSeq })
      feed.splice(3)
      if (own && e.other !== selection) {
        hitMarker('ko')
        banner('KO!', styles[e.other!].color)
        sfx.ko()
      } else if (e.other === selection) {
        banner('Knocked out', '#c9cdd8', true)
        sfx.knockedOut()
      }
    } else if (e.type === 'ultimate' && near) {
      notice(own ? 'Surge!' : styles[e.who].name + ' used Surge!', 1.2, own)
      sfx.surge(el, own ? 0 : pan, loud)
    } else if (e.type === 'hit') {
      if (own) {
        hitUntil = match.time + 0.18
        const kind = hitKind(e, guarded)
        hitMarker(kind)
        if (kind === 'crit') sfx.critConfirm()
        else sfx.hitConfirm()
      }
      if (e.other === selection) {
        hurtUntil = match.time + 0.19
        hitFrom = Math.atan2(dx, dz)
        if (match.me.hp > 0 && (dx || dz)) damageArc((((match.me.yaw - hitFrom) * 180) / Math.PI) % 360)
        sfx.hurt(pan)
      }
    } else if (e.type === 'cast' && near) {
      sfx.charge(el, own ? 0 : pan, loud)
    } else if (e.type === 'release' && near) {
      sfx.release(el, own ? 0 : pan, loud)
    } else if (e.type === 'technique' && near) {
      sfx.attack(el, own ? 0 : pan, own ? 0.8 : 0.6 * level)
    } else if (e.type === 'counter' && near) {
      if (own) notice('Counter!', 0.9)
      else if (e.other === selection) notice('Countered!', 0.9)
      sfx.counter(pan, own || e.other === selection ? 1 : level)
    } else if (e.type === 'block' && e.other === selection && e.who !== selection) {
      // Your attack met a guard (a perfect guard takes all of it, so no hit follows).
      hitMarker('blocked')
    } else if (e.type === 'block' && own) {
      notice('Blocked!')
      sfx.block()
    } else if (e.type === 'pickup' && own) {
      notice(e.text === 'charge' ? 'Overdrive! Rapid attacks for 7 s' : e.text === 'health' ? '+35 health' : '+45 energy', e.text === 'charge' ? 1.8 : 1.2, e.text === 'charge')
      sfx.pickup(e.text || 'energy')
    } else if (e.type === 'mobility' && (own || near)) {
      if (own) notice(e.text || 'Dodge', 0.65)
      sfx.mobility(el, own ? 0 : pan, own ? 0.8 : 0.4 * level)
    } else if (e.type === 'lift' && near) {
      sfx.boing(own ? 0 : pan, own ? 0.8 : 0.4 * level)
      if (own) notice(e.text || 'Lift', 0.5)
    } else if (own && e.type === 'slide') {
      sfx.slide()
    } else if (own && e.type === 'jump') {
      sfx.jump(0, 0.7)
    } else if (own && e.type === 'land') {
      sfx.land(0, 0.7)
    } else if (own && e.type === 'spawn' && match.time > 1) {
      sfx.respawn()
    } else if (e.type === 'guard' && (own || (near && e.who === 2))) {
      if (own) notice(styles[selection].guard, 0.62)
      if (e.who === 2) sfx.wall(own ? 0 : pan, own ? 1 : 0.7 * level)
      else sfx.guard()
    }
  }
  match.events.length = 0
}
/** A short scale pop on an ability slot; re-triggered on every use. Skipped for Calmer camera. */
function popSlot(id: string) {
  if (settings.motion) return
  const el = slots[id].el
  el.classList.remove('pop')
  void el.offsetWidth
  el.classList.add('pop')
}
const hpFill = $('.gauge i.fill'), hpChip = $('.gauge i.chip'), hpText = $('#hp'), vitals = $('.vitals'), energyFill = $('#energy-fill')
// Bars follow the sim every frame; the pale chip trails a health drop, then drains. Heals snap.
let barHp = -1, barHpPct = '', barEnergyPct = ''
function paintBars() {
  const a = match.me,
    hp = Math.max(0, 100 * a.hp / a.maxHealth),
    en = Math.max(0, Math.min(100, a.energy / rules.energy * 100)),
    hpPct = hp + '%',
    enPct = en + '%'
  if (hpPct !== barHpPct) {
    barHpPct = hpPct
    hpFill.style.width = hpPct
    if (barHp >= 0 && hp < barHp && !settings.motion) hpChip.classList.add('drain')
    else hpChip.classList.remove('drain')
    hpChip.style.width = hpPct
    barHp = hp
  }
  if (enPct !== barEnergyPct) {
    barEnergyPct = enPct
    energyFill.style.width = enPct
  }
}
function paintHUD() {
  const a = match.me,
    s = styles[selection],
    left = Math.ceil(match.remaining)
  $('#timer').textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')
  // Ping, online only. Green under 80 ms, amber under 150, red above.
  const rtt = net ? ping() : null
  const pw = $('#ping-wrap')
  if (pw.hidden !== (rtt === null)) pw.hidden = rtt === null
  if (rtt !== null) {
    const text = String(Math.round(rtt)), tone = 'ping ' + (rtt < 80 ? 'good' : rtt < 150 ? 'ok' : 'bad')
    if ($('#ping').textContent !== text) $('#ping').textContent = text
    if (pw.className !== tone) pw.className = tone
  }
  $('#myscore').textContent = String(a.score)
  hpText.textContent = String(Math.max(0, Math.ceil(a.hp)))
  vitals.classList.toggle('low', a.hp > 0 && a.hp / a.maxHealth <= 0.3)
  paintBars()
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
  if (ult >= 100 && !surgeWasReady && alive) sfx.surgeReady()
  surgeWasReady = ult >= 100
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
  const key = items.map((x) => x.k).join()
  if (key !== feedKey) {
    feedKey = key
    $('.feed').innerHTML = items.map((x) => '<div' + (feedSeen.has(x.k) ? '' : ' class="in"') + '>' + x.s + '</div>').join('')
    items.forEach((x) => feedSeen.add(x.k))
    if (feedSeen.size > 40) feedSeen = new Set(items.map((x) => x.k))
  }
  const b = $('.mini-board')
  b.hidden = !keys.has('Tab')
  if (!b.hidden) {
    $('#tab-scores').innerHTML = board()
    drawMap(a, match.pickups)
  }
}
// Beta telemetry (src/telemetry.ts): one visit per load, errors, match records.
watchErrors()
report('visit', { width: innerWidth, height: innerHeight, dpr: devicePixelRatio, cores: navigator.hardwareConcurrency || 0 })
addEventListener('pagehide', () => matchEnded('left', { quality: quality.level }))
$('#version').textContent = 'Beta · ' + VERSION
// The in-game feedback form (src/feedback.ts), forwarded to the owner's Google Form: lobby footer, menu panel and Settings.
setupFeedback(() => ({
  where: state, mode: net ? 'online' : tutorial ? 'tutorial' : state === 'lobby' ? 'lobby' : 'practice',
  map: loaded && match ? activeMap.id : '', fighter: styles[selection]?.name ?? '', quality: quality.level, ping: ping() == null ? '' : Math.round(ping()!) + ' ms',
}))
for (const b of document.querySelectorAll<HTMLButtonElement>('.feedback-link')) b.onclick = openFeedback
// Donate button on the main menu: shown only once a link is set in src/links.ts (or ?donate=URL for a preview).
{
  const preview = new URLSearchParams(location.search).get('donate')
  const url = DONATE_URL || (preview && /^https:\/\//.test(preview) ? preview : '')
  const donate = $<HTMLAnchorElement>('#donate')
  if (url) {
    donate.href = url
    donate.hidden = false
    donate.onclick = () => sfx.pick(selection as Elem)
  }
}
// Adaptive resolution while playing (src/adaptiveQuality.ts).
const quality = new AdaptiveQuality()
// Hit-stop on heavy hits (owner approved Dec 10); ?hitstop=0 turns it off for comparison.
view.hitStop = new URLSearchParams(location.search).get('hitstop') !== '0'
quality.onChange = (scale) => { view.renderScale = scale; view.resize() }
let lastHp = 0, lastHurt = -1e9, wasLive = false
// Testing only: ?slowgpu=N adds N ms of work per frame scaled by drawn pixels; ?slowcpu=N adds N ms flat.
const slowTest = (() => { const q = new URLSearchParams(location.search); return { gpu: Number(q.get('slowgpu')) || 0, cpu: Number(q.get('slowcpu')) || 0 } })()
if (new URLSearchParams(location.search).has('qualitytest'))
  Object.assign(window as unknown as Record<string, unknown>, { riftQuality: () => ({ ...quality.state(), ratio: renderer.getPixelRatio() }), riftSlow: slowTest })
// One bad frame must not stop the game: report it and keep the loop running.
let frameErrors = 0
function frame(now: number) {
  try {
    frameStep(now)
  } catch (e) {
    if (frameErrors++ < 5) console.error(e)
    acc = 0
  }
  requestAnimationFrame(frame)
}
function frameStep(now: number) {
  const raw = now - prev
  const dt = Math.min(0.12, Math.max(0, raw / 1000))
  prev = now
  if (state === 'live' && loaded) {
    if (!wasLive) quality.settle()
    const me = match.me
    if (me.hp < lastHp) lastHurt = now
    lastHp = me.hp
    quality.frame(raw, me.hp > 0 && !me.cast && now - lastHurt > 2000)
    matchFrame(raw)
  }
  wasLive = state === 'live' && loaded
  if (slowTest.gpu || slowTest.cpu) {
    const until = performance.now() + slowTest.cpu + slowTest.gpu * view.renderScale ** 2
    while (performance.now() < until) { /* busy */ }
  }
  total += dt
  if (loaded && (state === 'lobby' || state === 'help')) view.preview(selection, total)
  // Online the fight carries on while the menu is open.
  if (state === 'live' || (net && state === 'paused')) {
    // 3, 2, 1, Fight!: the fight is frozen until the countdown ends; the camera can still look around.
    // Online it runs on while the menu is open, as the server's does.
    if (countdown > 0 && (state === 'live' || net)) {
      runCountdown(dt)
      acc = 0
    } else acc += dt * (net?.pace ?? 1)
    while (acc >= rules.step && !match.ended) {
      const controls = state !== 'live' ? empty() : autopilot && !net ? match.bot(match.me, rules.step) : input()
      if (net) {
        const n = packInput(++net.seq, controls, match.me.yaw, match.me.pitch)
        net.pending.push(n)
        net.outbox.push(n)
      }
      match.tick(controls)
      if (tutorial) {
        match.remaining = rules.seconds
        advanceTutorial(controls)
      }
      handleEvents()
      acc -= rules.step
      if (state !== 'live' && !net) break
    }
    // Inputs go out about 30 times a second (each message carries every tick since the last), whatever the display rate.
    if (net?.outbox.length && (now - net.sentAt >= 33 || match.ended)) {
      sendInputs(net.outbox.splice(0))
      net.sentAt = now
    }
    $('.reticle').classList.toggle('fired', match.time < attackFlashUntil)
    view.render(match, match.time, dt, Math.min(1, acc / rules.step))
    paintBars()
    statsClock -= dt
    if (statsClock <= 0) {
      paintHUD()
      statsClock = 0.052
    }
    // Online, only the server decides when the match is over.
    if (match.ended && (!net || net.over) && state !== 'result') {
      paintHUD()
      showPanel('result')
      const top = Math.max(...match.fighters.map((f) => f.score))
      matchEnded('finished', { kos: match.me.score, won: match.me.score === top, quality: quality.level })
    }
    if (net && !net.over && match.ended) match.ended = false
  }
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
    if (startWhenLoaded) startOnline(startWhenLoaded)
    // ?mapshots: a developer hook for capturing the map-select pictures (npm run shots).
    if (new URLSearchParams(location.search).has('mapshots')) {
      state = 'shots' as typeof state
      Object.assign(window, { riftShot: (id: string, from: [number, number, number], to: [number, number, number], fov?: number) => {
        useMap(mapById(id))
        view.shot(from, to, fov)
      } })
    }
  })
  .catch((err) => {
    $('#start').textContent = 'The arena could not load'
    $('.rules').textContent = String(err?.message || err)
    console.error(err)
  })
