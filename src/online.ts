// The map picker (solo: click a map to play) and the online lobby (rooms of up to 4, map vote).
// The server is in server/; the shared protocol in src/net/protocol.ts.
import { patch } from './net/delta'
import { maps, mapById } from './maps'
import type { MapDef } from './maps/types'
import { lobbyServer } from './net/config'
import { isCode, votesFor, type ClientMsg, type MapId, type NetInput, type RoomState, type ServerMsg } from './net/protocol'
import shotSignal from './maps/shots/signal-works.jpg'
import shotDepot from './maps/shots/last-train-depot.jpg'
import shotMarket from './maps/shots/monsoon-market.jpg'
import shotPeak from './maps/shots/broadcast-peak.jpg'

const shots: Record<string, string> = {
  'signal-works': shotSignal, 'last-train-depot': shotDepot, 'monsoon-market': shotMarket, 'broadcast-peak': shotPeak,
}
const $ = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector<T>(q)!

export type OnlineHooks = {
  fighter: () => number
  /** The room moved this player to another element (each is played by one person). */
  setFighter: (i: number) => void
  start: (msg: Extract<ServerMsg, { t: 'start' }>) => void
  snapshot: (msg: Extract<ServerMsg, { t: 'snap' }>) => void
  end: () => void
  colors: string[]
  names: string[]
  /** Start a match against bots on this map. */
  playSolo: (map: string) => void
  click: () => void
}
let hooks: OnlineHooks

function hazard(m: MapDef) {
  const e = m.event
  if (!e) return 'No hazards'
  if (e.kind === 'express') return 'Train every ' + e.period + ' s'
  if (e.kind === 'tide') return 'Flood every ' + e.period + ' s'
  return 'Prime Time spotlight'
}

function card(m: MapDef, onPick: () => void) {
  const b = document.createElement('button')
  b.className = 'map-card'
  b.dataset.map = m.id
  b.innerHTML =
    '<img alt="" loading="lazy" src="' + shots[m.id] + '">' +
    '<span class="map-votes"></span>' +
    '<span class="map-caption"><b>' + m.name + '</b><em>' + hazard(m) + ' · Favours ' + m.favours + '</em>' +
    '<small>' + m.blurb + '</small></span>'
  b.onclick = () => {
    hooks.click()
    onPick()
  }
  return b
}

// ── Solo: choose a map, then play ───────────────────────────────────────────────
export function openMaps() {
  $('#mapselect').hidden = false
  $<HTMLButtonElement>('#map-grid .map-card')?.focus()
}
export function closeMaps() {
  $('#mapselect').hidden = true
}

// ── Online lobby ───────────────────────────────────────────────────────────────
let socket: WebSocket | undefined
let room: RoomState | undefined
let you = ''
let wanted: { code: string; quick: boolean } | undefined
let retries = 0
let ticker = 0
// Ping: a probe every 2 s while connected; the shown value is the median of the last five round trips.
let pinger = 0
const trips: number[] = []
/** Round-trip time to the room in ms, or null when not connected or not measured yet. */
export function ping() {
  if (!socket || socket.readyState !== WebSocket.OPEN || !trips.length) return null
  return [...trips].sort((a, b) => a - b)[trips.length >> 1]
}

export const playerId = (() => {
  let id = localStorage.getItem('rift-riot-player')
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem('rift-riot-player', id)
  }
  return id
})()

function note(text: string) {
  $('#online-note').textContent = text
}
// Testing only: ?lag=80 delays every message each way by that many milliseconds (capped at 500).
const lag = Math.min(500, Math.max(0, Number(new URLSearchParams(location.search).get('lag')) || 0))
const later = (fn: () => void) => (lag ? setTimeout(fn, lag) : fn())
function send(msg: ClientMsg) {
  const ws = socket
  const text = JSON.stringify(msg)
  later(() => { if (ws?.readyState === WebSocket.OPEN) ws.send(text) })
}
function playerName() {
  const n = $<HTMLInputElement>('#online-name').value.trim()
  localStorage.setItem('rift-riot-name', n)
  return n
}

export function openOnline() {
  $('#online').hidden = false
  $('#online-join').hidden = !!room
  $('#online-room').hidden = !room
  const server = lobbyServer()
  for (const b of ['#quick', '#create', '#join-form button'] as const) $<HTMLButtonElement>(b).disabled = !server
  note(server ? '' : 'Online play is not switched on yet: the lobby server has not been deployed.')
  if (!room) $<HTMLInputElement>('#online-name').focus()
}

export function leaveOnline() {
  wanted = undefined
  socket?.close(1000)
  socket = undefined
  room = undefined
  clearInterval(ticker)
  $('#online').hidden = true
  if (location.hash.startsWith('#room=')) history.replaceState(null, '', location.pathname + location.search)
}

async function api(path: string) {
  const r = await fetch(lobbyServer() + path, { method: 'POST' })
  if (!r.ok) throw new Error(String(r.status))
  return (await r.json()) as { code: string }
}

async function go(kind: 'quick' | 'create' | 'join', code = '') {
  if (!lobbyServer()) return
  playerName()
  note(kind === 'quick' ? 'Finding a room…' : 'Connecting…')
  try {
    if (kind !== 'join') code = (await api(kind === 'quick' ? '/api/quick' : '/api/create')).code
    connect(code, kind === 'quick')
  } catch {
    note('Could not reach the lobby server. Try again in a moment.')
  }
}

function connect(code: string, quick: boolean) {
  wanted = { code, quick }
  const ws = new WebSocket(lobbyServer().replace(/^http/, 'ws') + '/api/room/' + code + (quick ? '?quick=1' : ''))
  socket = ws
  ws.onopen = () => {
    retries = 0
    trips.length = 0
    clearInterval(pinger)
    const probe = () => send({ t: 'ping', c: performance.now() })
    probe()
    pinger = window.setInterval(() => { if (socket === ws) probe(); else clearInterval(pinger) }, 2000)
    send({ t: 'hello', id: playerId, name: playerName(), fighter: hooks.fighter(), delta: true })
  }
  // The last whole snapshot on this connection; deltas patch it.
  let base: Record<string, unknown> | null = null
  ws.onmessage = (e) => later(() => receive(e.data))
  const receive = (data: string) => {
    const msg = JSON.parse(data) as ServerMsg
    if (msg.t === 'snap') {
      if (msg.s) base = msg.s
      else if (base) base = patch(base, msg.d) as Record<string, unknown>
      else return // a delta without its base cannot happen on one connection; skip it
      return hooks.snapshot({ ...msg, s: base })
    }
    if (msg.t === 'start') {
      $('#online').hidden = true
      return hooks.start(msg)
    }
    if (msg.t === 'end') return hooks.end()
    if (msg.t === 'pong') {
      trips.push(performance.now() - msg.c)
      if (trips.length > 5) trips.shift()
      return
    }
    if (msg.t === 'error') {
      if (msg.reason === 'full') {
        wanted = undefined
        note('That room is full (4 players).')
      }
      return
    }
    room = msg.state
    you = msg.you
    if (!quick && location.hash !== '#room=' + code) history.replaceState(null, '', '#room=' + code)
    showRoom()
  }
  ws.onclose = () => {
    if (socket !== ws || !wanted) return
    // Dropped: rejoin the same room a few times before giving up.
    if (retries++ < 4) setTimeout(() => wanted && connect(wanted.code, wanted.quick), 600 * retries)
    else {
      room = undefined
      note('Lost the connection to the room.')
      $('#online-join').hidden = false
      $('#online-room').hidden = true
    }
  }
}

function showRoom() {
  if (!room) return
  $('#online-join').hidden = true
  $('#online-room').hidden = false
  $('#online-title').textContent = room.quick ? 'Quick match' : 'Private room'
  $('#room-code').textContent = room.code
  $('#copy-link').hidden = room.quick
  const me = room.seats.find((s) => s.id === you)
  if (me && room.phase !== 'playing') hooks.setFighter(me.fighter)
  // Your element picker: elements other players hold are greyed out (the server gives each player a different one).
  const picker = $('#room-fighters')
  picker.hidden = room.phase === 'playing'
  for (const b of picker.querySelectorAll<HTMLButtonElement>('.pick')) {
    const holder = room.seats.find((s) => s.fighter === Number(b.dataset.fighter) && s.id !== you)
    b.disabled = !!holder
    b.title = holder ? holder.name + ' has ' + b.getAttribute('aria-label') : ''
  }
  // Seats: the players, then open seats that bots will fill.
  $('#seats').innerHTML = Array.from({ length: 4 }, (_, i) => {
    const s = room!.seats[i]
    if (!s) return '<li class="seat open"><i></i><span>Open seat · a bot plays if no one joins</span></li>'
    return '<li class="seat" style="--c:' + hooks.colors[s.fighter] + '"><i></i><span><b>' + escape(s.name) + '</b>' +
      (s.id === you ? ' (you)' : '') + (s.host ? ' <em>host</em>' : '') + '</span><small>' + hooks.names[s.fighter] +
      (s.vote ? ' · voted' : '') + '</small></li>'
  }).join('')
  for (const c of document.querySelectorAll<HTMLElement>('#vote-grid .map-card')) {
    const id = c.dataset.map as MapId
    c.setAttribute('aria-pressed', String(me?.vote === id))
    c.classList.toggle('winner', room.phase === 'chosen' && room.map === id)
    c.classList.toggle('loser', room.phase === 'chosen' && room.map !== id)
    const voters = room.seats.filter((s) => s.vote === id)
    c.querySelector('.map-votes')!.innerHTML = voters.map((s) => '<i style="background:' + hooks.colors[s.fighter] + '" title="' + escape(s.name) + '"></i>').join('') +
      (voters.length ? '<b>' + votesFor(room, id) + '</b>' : '')
  }
  const actions = $('#room-actions')
  actions.innerHTML = ''
  const host = !!me?.host
  const button = (label: string, cls: string, fn: () => void) => {
    const b = document.createElement('button')
    b.className = cls
    b.textContent = label
    b.onclick = () => {
      hooks.click()
      fn()
    }
    actions.append(b)
  }
  if (room.phase === 'gathering' && host && !room.quick) button('Start the map vote', 'primary', () => send({ t: 'start' }))
  clearInterval(ticker)
  paintStatus()
  if (room.phase === 'voting' || room.phase === 'chosen') ticker = window.setInterval(paintStatus, 250)
}

function paintStatus() {
  if (!room) return
  const waiting = room.quick ? 'Waiting for another player… vote for a map meanwhile.' :
    room.seats.find((s) => s.id === you)?.host ? 'Invite friends with the code, then start the vote.' : 'Waiting for the host to start the vote. You can vote now.'
  $('#vote-status').textContent =
    room.phase === 'gathering' ? waiting :
    room.phase === 'voting' ? 'Vote for a map! ' + Math.max(0, Math.ceil(((room.voteEndsAt ?? 0) - Date.now()) / 1000)) + ' s left' :
    room.phase === 'chosen' ? mapById(room.map!).name + ' wins the vote! Fight in ' + Math.max(0, Math.ceil(((room.startsAt ?? 0) - Date.now()) / 1000)) + ' s' :
    'A fight is on. You will join the next one.'
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')

/** This tick's inputs for the fight in progress. */
export function sendInputs(i: NetInput[]) {
  send({ t: 'in', i })
}
/** After a fight: show the room again (still connected). */
export function backToRoom() {
  $('#online').hidden = false
  showRoom()
}

/** The lobby's fighter pick changed: tell the room. */
export function onlineFighter(i: number) {
  send({ t: 'fighter', fighter: i })
}

export function setupOnline(h: OnlineHooks) {
  hooks = h
  for (const m of maps) {
    $('#map-grid').append(card(m, () => {
      closeMaps()
      hooks.playSolo(m.id)
    }))
    $('#vote-grid').append(card(m, () => {
      if (room?.phase !== 'chosen') send({ t: 'vote', map: m.id as MapId })
    }))
  }
  $<HTMLInputElement>('#online-name').value = localStorage.getItem('rift-riot-name') || ''
  $('#maps-back').onclick = () => { hooks.click(); closeMaps() }
  $('#online-back').onclick = () => { hooks.click(); leaveOnline() }
  $('#quick').onclick = () => { hooks.click(); void go('quick') }
  $('#create').onclick = () => { hooks.click(); void go('create') }
  $<HTMLFormElement>('#join-form').onsubmit = (e) => {
    e.preventDefault()
    hooks.click()
    const code = $<HTMLInputElement>('#join-code').value.trim().toUpperCase()
    if (isCode(code)) void go('join', code)
    else note('Room codes are 5 letters and numbers, like RAZ47.')
  }
  $('#copy-link').onclick = () => {
    hooks.click()
    const link = location.origin + location.pathname + location.search + '#room=' + room?.code
    void navigator.clipboard?.writeText(link).then(() => ($('#copy-link').textContent = 'Link copied!'), () => {})
    setTimeout(() => ($('#copy-link').textContent = 'Copy invite link'), 1800)
  }
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return
    if (!$('#mapselect').hidden) closeMaps()
    else if (!$('#online').hidden) leaveOnline()
  })
  // An invite link (#room=CODE) opens the online lobby straight into that room.
  const invited = location.hash.match(/^#room=([A-Z2-9]{5})$/)
  if (invited && lobbyServer()) {
    openOnline()
    void go('join', invited[1])
  }
}
