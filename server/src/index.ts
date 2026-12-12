// Rift Riot online lobby: a Cloudflare Worker with one Durable Object per room and one matchmaker.
//   POST /api/quick         → { code } of an open quick-match room (made if none is open)
//   POST /api/create        → { code } of a new private room
//   GET  /api/room/:code    → WebSocket into that room (?quick=1 for quick-match rooms)
//   anything else           → the game itself (static files built into dist/)
// After the vote, the room runs the fight itself (src/sim.ts at 90 ticks a second) and streams snapshots.
// The protocol lives in src/net/protocol.ts and is shared with the game.
import { DurableObject } from 'cloudflare:workers'
import { Vector3 } from 'three'
import {
  COUNTDOWN_SECONDS, FIGHT_COUNT_SECONDS, MAX_PLAYERS, QUICK_MIN_PLAYERS, SNAPSHOT_TICKS, VOTE_SECONDS, cleanName, isCode, isMap, makeCode, tally,
  type ClientMsg, type MapId, type NetEvent, type NetInput, type Phase, type RoomState, type Seat, type ServerMsg, type Slot,
} from '../../src/net/protocol'
import { Match, empty } from '../../src/sim'
import { rules } from '../../src/tuning'
import { useMap } from '../../src/level'
import { mapById } from '../../src/maps'
import type { MapDef } from '../../src/maps/types'
import { encodeMatch, unpackInput } from '../../src/net/snapshot'
import { diff, roundDerived } from '../../src/net/delta'
import { InputQueue } from '../../src/net/inputQueue'
import anchorData from '../../src/net/anchors.json'
import { handleFeedback, handleLog, record } from './beta'

export interface Env {
  ASSETS: Fetcher
  ROOMS: DurableObjectNamespace<Room>
  MATCHMAKER: DurableObjectNamespace<Matchmaker>
  /** Beta telemetry (server/src/beta.ts). */
  DB?: D1Database
  /** Set at deploy: the git commit. */
  VERSION?: string
  /** Tests only (beta.ts). */
  FEEDBACK_FORM_POST?: string
}

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type' }
const withCors = (r: Response) => { const h = new Headers(r.headers); for (const [k, v] of Object.entries(cors)) h.set(k, v); return new Response(r.body, { status: r.status, headers: h }) }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...cors } })

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors })
    if (url.pathname === '/api/health') return json({ ok: true, version: env.VERSION ?? 'dev' })
    if (url.pathname === '/api/log' && request.method === 'POST') return withCors(await handleLog(request, env))
    if (url.pathname === '/api/feedback' && request.method === 'POST') return withCors(await handleFeedback(request, env))
    if (url.pathname === '/api/quick' && request.method === 'POST')
      return json(await env.MATCHMAKER.get(env.MATCHMAKER.idFromName('global')).find())
    if (url.pathname === '/api/create' && request.method === 'POST') return json({ code: makeCode() })
    const room = url.pathname.match(/^\/api\/room\/([A-Z0-9]{5})$/)
    if (room) {
      if (!isCode(room[1])) return json({ error: 'bad-room' }, 400)
      if (request.headers.get('upgrade') !== 'websocket') return json({ error: 'expected websocket' }, 426)
      return env.ROOMS.get(env.ROOMS.idFromName(room[1])).fetch(request)
    }
    if (url.pathname.startsWith('/api/')) return json({ error: 'not found' }, 404)
    // www and the lobby subdomain send visitors to the main address; everything else is the game itself.
    if (url.hostname !== 'riftriot.online' && !url.hostname.endsWith('localhost') && url.hostname !== '127.0.0.1')
      return Response.redirect('https://riftriot.online' + url.pathname + url.search, 301)
    return env.ASSETS.fetch(request)
  },
}

type Meta = {
  code: string; quick: boolean; phase: Phase; voteEndsAt: number | null; map: MapId | null; seed: number | null; startsAt: number | null
}
/** What each socket remembers about its player; survives hibernation. */
/** delta: the browser reads delta snapshots (pages loaded before they existed get whole ones). */
type Attachment = { id: string; name: string; fighter: number; vote: MapId | null; joined: number; delta?: boolean } | null

/** A fight in progress. Kept in memory only: the room stays awake while it runs. */
type Game = {
  match: Match
  def: MapDef
  slots: Slot[]
  queues: Map<string, InputQueue>
  /** When each player's inputs last arrived (ms). */
  heard: Map<string, number>
  events: NetEvent[]
  /** The last snapshot sent, and the connections that have it (they get the next one as a delta). */
  sent: Record<string, unknown> | null
  based: WeakSet<WebSocket>
  tick: number
  last: number
  acc: number
  timer: ReturnType<typeof setInterval>
  /** When the fight began (ms), for the match record. */
  began: number
  /** When the in-arena countdown ends and the sim starts (ms). */
  fightAt: number
}
const anchors = anchorData.map(([x, y, z]) => new Vector3(x, y, z))
const STEP_MS = rules.step * 1000
const QUIET_MS = 3000
// Abuse limits. Browsers send about 30 input messages and one ping every 2 s; lobby actions are rare clicks.
const MAX_MESSAGE = 8192
/** Per connection: [refill per second, burst]. Over the limit a message is dropped; a connection that keeps
 * flooding (200 drops) is closed. Kept in memory only: a room that sleeps forgets, which is fine. */
const LIMITS = { any: [60, 120], lobby: [4, 12] } as const
type Bucket = { any: number; lobby: number; at: number; drops: number }
const buckets = new WeakMap<WebSocket, Bucket>()
function allow(ws: WebSocket, kind: 'any' | 'lobby') {
  const now = Date.now()
  let b = buckets.get(ws)
  if (!b) buckets.set(ws, (b = { any: LIMITS.any[1], lobby: LIMITS.lobby[1], at: now, drops: 0 }))
  const dt = (now - b.at) / 1000
  b.at = now
  b.any = Math.min(LIMITS.any[1], b.any + dt * LIMITS.any[0])
  b.lobby = Math.min(LIMITS.lobby[1], b.lobby + dt * LIMITS.lobby[0])
  if (b.any < 1 || (kind === 'lobby' && b.lobby < 1)) {
    if (++b.drops >= 200) ws.close(4008, 'too many messages')
    return false
  }
  b.any--
  if (kind === 'lobby') b.lobby--
  return true
}
const isInput = (n: unknown): n is NetInput => Array.isArray(n) && n.length === 6 && n.every((v) => typeof v === 'number' && Number.isFinite(v)) && Number.isInteger(n[0]) && n[0] > 0

export class Room extends DurableObject<Env> {
  private meta?: Meta
  private game?: Game
  private countdown?: ReturnType<typeof setTimeout>

  private async loadMeta(code?: string, quick = false): Promise<Meta> {
    this.meta ??= (await this.ctx.storage.get<Meta>('meta')) ?? undefined
    if (!this.meta && code) {
      this.meta = { code, quick, phase: 'gathering', voteEndsAt: null, map: null, seed: null, startsAt: null }
      await this.ctx.storage.put('meta', this.meta)
    }
    // A fight lives in memory; if the room was asleep or restarted, it is over.
    if (this.meta && (this.meta.phase === 'playing' || this.meta.phase === 'chosen') && !this.game && !this.countdown) {
      this.meta.phase = 'gathering'
      this.meta.map = this.meta.seed = this.meta.startsAt = null
      await this.ctx.storage.put('meta', this.meta)
    }
    return this.meta!
  }
  private async saveMeta() {
    await this.ctx.storage.put('meta', this.meta!)
  }

  async fetch(request: Request) {
    const url = new URL(request.url)
    const code = url.pathname.split('/').pop()!
    await this.loadMeta(code, url.searchParams.get('quick') === '1')
    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment(null)
    return new Response(null, { status: 101, webSocket: client })
  }

  private players() {
    const seen = new Map<string, { ws: WebSocket; a: NonNullable<Attachment> }>()
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment() as Attachment
      if (a && (!seen.has(a.id) || seen.get(a.id)!.a.joined < a.joined)) seen.set(a.id, { ws, a })
    }
    return [...seen.values()].sort((p, q) => p.a.joined - q.a.joined)
  }

  private state(): RoomState {
    const m = this.meta!
    const seats: Seat[] = this.players().map(({ a }, i) => ({ id: a.id, name: a.name, fighter: a.fighter, vote: a.vote, host: i === 0 }))
    return { code: m.code, quick: m.quick, phase: m.phase, seats, voteEndsAt: m.voteEndsAt, map: m.map, seed: m.seed, startsAt: m.startsAt }
  }

  private broadcast() {
    const state = this.state()
    for (const { ws, a } of this.players()) send(ws, { t: 'state', state, you: a.id })
  }

  /** Each element can be played by one person: a taken pick moves to the first free one. */
  private freeFighter(id: string, want: number) {
    const taken = new Set(this.players().filter((p) => p.a.id !== id).map((p) => p.a.fighter))
    if (!taken.has(want)) return want
    return [0, 1, 2, 3].find((f) => !taken.has(f)) ?? want
  }

  private async startVote() {
    const m = this.meta!
    m.phase = 'voting'
    m.voteEndsAt = Date.now() + VOTE_SECONDS * 1000
    await this.saveMeta()
    await this.ctx.storage.setAlarm(m.voteEndsAt)
  }

  private async closeVote() {
    const m = this.meta!
    if (m.phase !== 'voting') return
    m.phase = 'chosen'
    m.map = tally(this.players().map((p) => p.a))
    m.seed = Math.floor(Math.random() * 2 ** 31)
    m.voteEndsAt = null
    m.startsAt = Date.now() + COUNTDOWN_SECONDS * 1000
    await this.saveMeta()
    await this.ctx.storage.deleteAlarm()
    this.countdown = setTimeout(() => void this.beginMatch(), COUNTDOWN_SECONDS * 1000)
  }

  // ── The fight ──────────────────────────────────────────────────────────────
  private async beginMatch() {
    this.countdown = undefined
    const m = this.meta!
    const players = this.players()
    if (m.phase !== 'chosen' || !players.length) return
    const def = mapById(m.map!)
    useMap(def)
    const match = new Match(-1, 1, anchors, rules.seconds, rules.limit, m.seed!)
    const slots: Slot[] = players.map((p) => ({ id: p.a.id, name: p.a.name, fighter: p.a.fighter }))
    for (const s of slots) {
      match.humans.add(s.fighter)
      match.inputs[s.fighter] = empty()
    }
    // Players see the arena and a 3, 2, 1, Fight! countdown first; the sim (bots included) holds still until it ends.
    const fightAt = Date.now() + FIGHT_COUNT_SECONDS * 1000
    this.game = { match, def, slots, queues: new Map(), heard: new Map(slots.map((s) => [s.id, fightAt])), events: [], sent: null, based: new WeakSet(), tick: 0, last: fightAt, acc: 0, began: Date.now(), fightAt,
      timer: setInterval(() => this.step(), 8) }
    m.phase = 'playing'
    m.startsAt = null
    await this.saveMeta()
    this.ctx.waitUntil(record(this.env, 'online-start', { map: m.map!, humans: slots.length, quick: m.quick }))
    const start = JSON.stringify({ t: 'start', map: m.map!, seed: m.seed!, slots, count: FIGHT_COUNT_SECONDS } satisfies ServerMsg)
    for (const p of players) p.ws.send(start)
    this.broadcast()
  }

  private step() {
    const g = this.game
    if (!g) return
    const now = Date.now()
    if (now < g.fightAt) return
    g.acc = Math.min(g.acc + now - g.last, STEP_MS * 12)
    g.last = now
    if (g.acc < STEP_MS) return
    useMap(g.def)
    const match = g.match
    // A connection can die without closing (wifi drops). Silent players are played by a bot until they are back.
    for (const s of g.slots) {
      const quiet = now - (g.heard.get(s.id) ?? 0) > QUIET_MS
      if (quiet && match.humans.has(s.fighter)) {
        match.humans.delete(s.fighter)
        match.inputs[s.fighter] = null
      }
    }
    while (g.acc >= STEP_MS && !match.ended) {
      g.acc -= STEP_MS
      for (const s of g.slots) {
        if (!match.humans.has(s.fighter)) continue
        // The input made for this tick, or a guess at it when it is late (see InputQueue).
        const n = g.queues.get(s.id)?.take(g.tick)
        if (!n) continue
        match.inputs[s.fighter] = unpackInput(n)
        const f = match.fighters[s.fighter]
        if (Number.isFinite(n[4])) f.yaw = n[4]
        if (Number.isFinite(n[5])) f.pitch = Math.max(-1.2, Math.min(1.2, n[5]))
      }
      match.tick(empty())
      g.tick++
      for (const e of match.events) g.events.push({ type: e.type, who: e.who, other: e.other, text: e.text, p: e.p && { x: e.p.x, y: e.p.y, z: e.p.z } })
      match.events.length = 0
      if (g.tick % SNAPSHOT_TICKS === 0 || match.ended) this.snapshot()
    }
    if (match.ended) void this.endMatch()
  }

  private snapshot() {
    const g = this.game!
    // Messages arrive whole and in order, so a connection that got the last snapshot gets only what changed.
    const snap = roundDerived(encodeMatch(g.match)),
      events = JSON.stringify(g.events),
      based = new WeakSet<WebSocket>()
    let full = '', delta = ''
    g.events = []
    for (const { ws, a } of this.players()) {
      try {
        const q = g.queues.get(a.id)
        // a: the newest input played for this player. b: run a little fast (1) or slow (-1) to keep a small input buffer.
        // g: how many of this player's ticks were guesses or cut from a backlog so far (for audits).
        const head = '{"t":"snap","k":' + g.tick + ',"a":' + (q?.ack ?? 0) + ',"b":' + (q?.pace(g.tick) ?? 0) + ',"g":[' + (q?.guessed ?? 0) + ',' + (q?.trimmed ?? 0) + '],"e":' + events
        if (a.delta && g.sent && g.based.has(ws)) ws.send(head + ',"d":' + (delta ||= JSON.stringify(diff(g.sent, snap) ?? {})) + '}')
        else ws.send(head + ',"s":' + (full ||= JSON.stringify(snap)) + '}')
        based.add(ws)
      } catch {}
    }
    g.sent = snap
    g.based = based
  }

  private async endMatch() {
    const g = this.game
    if (!g) return
    clearInterval(g.timer)
    this.game = undefined
    const m = this.meta!
    this.ctx.waitUntil(record(this.env, 'online-end', { map: m.map ?? '', seconds: (Date.now() - g.began) / 1000, finished: g.match.ended, humans: g.match.humans.size, quick: m.quick }))
    m.phase = 'gathering'
    m.map = m.seed = m.startsAt = null
    await this.saveMeta()
    for (const p of this.players()) {
      send(p.ws, { t: 'end' })
      p.ws.serializeAttachment({ ...p.a, vote: null })
    }
    await this.settle()
  }

  /** Rules that run after every change: quick rooms start voting by themselves, and the vote ends once all have voted. */
  private async settle() {
    const m = this.meta!
    const players = this.players()
    if (m.phase === 'gathering' && m.quick && players.length >= QUICK_MIN_PLAYERS) await this.startVote()
    if (m.phase === 'voting' && players.length > 0 && players.every((p) => p.a.vote)) await this.closeVote()
    if ((m.phase === 'voting' || m.phase === 'chosen') && players.length === 0) {
      m.phase = 'gathering'
      m.voteEndsAt = m.startsAt = m.map = m.seed = null
      clearTimeout(this.countdown)
      this.countdown = undefined
      await this.saveMeta()
      await this.ctx.storage.deleteAlarm()
    }
    if (this.game) {
      // People who left are replaced by bots; with nobody left, the fight stops.
      const here = new Set(players.map((p) => p.a.id))
      for (const s of this.game.slots) if (!here.has(s.id)) {
        this.game.match.humans.delete(s.fighter)
        this.game.match.inputs[s.fighter] = null
      }
      if (!players.length) await this.endMatch()
    }
    if (m.quick) await this.report(players.length)
    this.broadcast()
  }

  private async report(count: number) {
    const m = this.meta!
    await this.env.MATCHMAKER.get(this.env.MATCHMAKER.idFromName('global')).report(m.code, count, m.phase)
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if ((typeof raw === 'string' ? raw.length : raw.byteLength) > MAX_MESSAGE) return ws.close(1009, 'message too big')
    if (!allow(ws, 'any')) return
    let msg: ClientMsg
    try {
      msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw))
    } catch {
      return send(ws, { t: 'error', reason: 'bad-message' })
    }
    // Ping: answered at once, before anything else, so it measures the network and nothing more.
    if (msg.t === 'ping') return send(ws, { t: 'pong', c: Number.isFinite(msg.c) ? msg.c : 0 })
    const mine = ws.deserializeAttachment() as Attachment
    // Inputs are the hot path: queue them and return without touching storage.
    if (msg.t === 'in') {
      if (!mine || !this.game || !Array.isArray(msg.i)) return
      let q = this.game.queues.get(mine.id)
      if (!q) this.game.queues.set(mine.id, (q = new InputQueue()))
      for (const n of msg.i.slice(0, 32)) if (isInput(n)) q.push(n)
      this.game.heard.set(mine.id, Date.now())
      const slot = this.game.slots.find((s) => s.id === mine.id)
      if (slot && !this.game.match.humans.has(slot.fighter)) {
        this.game.match.humans.add(slot.fighter)
        this.game.match.inputs[slot.fighter] = empty()
      }
      return
    }
    // Lobby actions write storage and reach everyone in the room: a tighter allowance.
    if (!allow(ws, 'lobby')) return
    await this.loadMeta()
    const m = this.meta!
    if (msg.t === 'hello') {
      const id = String(msg.id).slice(0, 40)
      const others = this.players().filter((p) => p.a.id !== id)
      if (!mine && others.length >= MAX_PLAYERS) {
        send(ws, { t: 'error', reason: 'full' })
        return ws.close(4000, 'full')
      }
      // A player who rejoins (another tab or a dropped connection) takes their seat back.
      const old = this.players().find((p) => p.a.id === id)
      if (old && old.ws !== ws) {
        old.ws.serializeAttachment(null)
        old.ws.close(4001, 'replaced')
      }
      const slot = this.game?.slots.find((s) => s.id === id)
      ws.serializeAttachment({
        id, name: cleanName(msg.name), fighter: slot?.fighter ?? this.freeFighter(id, clampFighter(msg.fighter)),
        vote: old?.a.vote ?? null, joined: old?.a.joined ?? Date.now(), delta: msg.delta === true,
      } satisfies Attachment)
      // Rejoining a fight in progress: take the fighter back from the bot.
      if (slot && this.game) {
        this.game.match.humans.add(slot.fighter)
        this.game.match.inputs[slot.fighter] = empty()
        this.game.queues.delete(id)
        send(ws, { t: 'start', map: m.map!, seed: m.seed!, slots: this.game.slots, count: Math.max(0, (this.game.fightAt - Date.now()) / 1000) })
      }
    } else if (!mine) {
      return send(ws, { t: 'error', reason: 'bad-message' })
    } else if (msg.t === 'fighter') {
      if (m.phase !== 'playing') ws.serializeAttachment({ ...mine, fighter: this.freeFighter(mine.id, clampFighter(msg.fighter)) })
    } else if (msg.t === 'vote' && isMap(msg.map) && (m.phase === 'gathering' || m.phase === 'voting')) {
      ws.serializeAttachment({ ...mine, vote: msg.map })
    } else if (msg.t === 'start' && this.players()[0]?.a.id === mine.id && m.phase === 'gathering') {
      await this.startVote()
    }
    await this.settle()
  }

  async webSocketClose(ws: WebSocket) {
    ws.serializeAttachment(null)
    await this.loadMeta()
    await this.settle()
  }
  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws)
  }

  async alarm() {
    await this.loadMeta()
    await this.closeVote()
    await this.settle()
  }
}

/** Keeps track of open quick-match rooms so players are put together. */
export class Matchmaker extends DurableObject<Env> {
  async find(): Promise<{ code: string }> {
    const rooms = (await this.ctx.storage.get<Record<string, { count: number; phase: Phase; at: number }>>('rooms')) ?? {}
    const now = Date.now()
    for (const [code, r] of Object.entries(rooms)) if (now - r.at > 120_000) delete rooms[code]
    // Fullest open room first, so groups fill up instead of spreading thin.
    const open = Object.entries(rooms)
      .filter(([, r]) => r.phase !== 'chosen' && r.count < MAX_PLAYERS)
      .sort((a, b) => b[1].count - a[1].count)[0]
    const code = open?.[0] ?? makeCode()
    // Count the joining player now, so two players asking at once do not overfill a room.
    rooms[code] = { count: (open?.[1].count ?? 0) + 1, phase: open?.[1].phase ?? 'gathering', at: now }
    await this.ctx.storage.put('rooms', rooms)
    return { code }
  }
  async report(code: string, count: number, phase: Phase) {
    const rooms = (await this.ctx.storage.get<Record<string, { count: number; phase: Phase; at: number }>>('rooms')) ?? {}
    if (count === 0) delete rooms[code]
    else rooms[code] = { count, phase, at: Date.now() }
    await this.ctx.storage.put('rooms', rooms)
  }
}

function send(ws: WebSocket, msg: ServerMsg) {
  try {
    ws.send(JSON.stringify(msg))
  } catch {}
}
function clampFighter(n: unknown) {
  const i = Math.floor(Number(n))
  return i >= 0 && i <= 3 ? i : 0
}
