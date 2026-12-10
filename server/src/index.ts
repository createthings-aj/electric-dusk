// Rift Riot online lobby: a Cloudflare Worker with one Durable Object per room and one matchmaker.
//   POST /api/quick         → { code } of an open quick-match room (made if none is open)
//   POST /api/create        → { code } of a new private room
//   GET  /api/room/:code    → WebSocket into that room (?quick=1 for quick-match rooms)
// The protocol lives in src/net/protocol.ts and is shared with the game.
import { DurableObject } from 'cloudflare:workers'
import {
  MAX_PLAYERS, QUICK_MIN_PLAYERS, VOTE_SECONDS, cleanName, isCode, isMap, makeCode, tally,
  type ClientMsg, type MapId, type Phase, type RoomState, type Seat, type ServerMsg,
} from '../../src/net/protocol'

export interface Env {
  ROOMS: DurableObjectNamespace<Room>
  MATCHMAKER: DurableObjectNamespace<Matchmaker>
}

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type' }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...cors } })

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors })
    if (url.pathname === '/api/health') return json({ ok: true })
    if (url.pathname === '/api/quick' && request.method === 'POST')
      return json(await env.MATCHMAKER.get(env.MATCHMAKER.idFromName('global')).find())
    if (url.pathname === '/api/create' && request.method === 'POST') return json({ code: makeCode() })
    const room = url.pathname.match(/^\/api\/room\/([A-Z0-9]{5})$/)
    if (room) {
      if (!isCode(room[1])) return json({ error: 'bad-room' }, 400)
      if (request.headers.get('upgrade') !== 'websocket') return json({ error: 'expected websocket' }, 426)
      return env.ROOMS.get(env.ROOMS.idFromName(room[1])).fetch(request)
    }
    return json({ error: 'not found' }, 404)
  },
}

type Meta = { code: string; quick: boolean; phase: Phase; voteEndsAt: number | null; map: MapId | null; seed: number | null }
/** What each socket remembers about its player; survives hibernation. */
type Attachment = { id: string; name: string; fighter: number; vote: MapId | null; joined: number } | null

export class Room extends DurableObject<Env> {
  private meta?: Meta

  private async loadMeta(code?: string, quick = false): Promise<Meta> {
    this.meta ??= (await this.ctx.storage.get<Meta>('meta')) ?? undefined
    if (!this.meta && code) {
      this.meta = { code, quick, phase: 'gathering', voteEndsAt: null, map: null, seed: null }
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
    return { code: m.code, quick: m.quick, phase: m.phase, seats, voteEndsAt: m.voteEndsAt, map: m.map, seed: m.seed }
  }

  private broadcast() {
    const state = this.state()
    for (const { ws, a } of this.players()) send(ws, { t: 'state', state, you: a.id })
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
    await this.saveMeta()
    await this.ctx.storage.deleteAlarm()
  }

  /** Rules that run after every change: quick rooms start voting by themselves, and the vote ends once all have voted. */
  private async settle() {
    const m = this.meta!
    const players = this.players()
    if (m.phase === 'gathering' && m.quick && players.length >= QUICK_MIN_PLAYERS) await this.startVote()
    if (m.phase === 'voting' && players.length > 0 && players.every((p) => p.a.vote)) await this.closeVote()
    if (m.phase === 'voting' && players.length === 0) {
      m.phase = 'gathering'
      m.voteEndsAt = null
      await this.saveMeta()
      await this.ctx.storage.deleteAlarm()
    }
    if (m.quick) await this.report(players.length)
    this.broadcast()
  }

  private async report(count: number) {
    const m = this.meta!
    await this.env.MATCHMAKER.get(this.env.MATCHMAKER.idFromName('global')).report(m.code, count, m.phase)
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    await this.loadMeta()
    let msg: ClientMsg
    try {
      msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw))
    } catch {
      return send(ws, { t: 'error', reason: 'bad-message' })
    }
    const mine = ws.deserializeAttachment() as Attachment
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
      ws.serializeAttachment({
        id, name: cleanName(msg.name), fighter: clampFighter(msg.fighter),
        vote: old?.a.vote ?? null, joined: old?.a.joined ?? Date.now(),
      } satisfies Attachment)
    } else if (!mine) {
      return send(ws, { t: 'error', reason: 'bad-message' })
    } else if (msg.t === 'fighter') {
      ws.serializeAttachment({ ...mine, fighter: clampFighter(msg.fighter) })
    } else if (msg.t === 'vote' && isMap(msg.map) && m.phase !== 'chosen') {
      ws.serializeAttachment({ ...mine, vote: msg.map })
    } else if (msg.t === 'start' && this.players()[0]?.a.id === mine.id && m.phase === 'gathering') {
      await this.startVote()
    } else if (msg.t === 'again' && this.players()[0]?.a.id === mine.id && m.phase === 'chosen') {
      m.phase = 'gathering'
      m.map = m.seed = null
      await this.saveMeta()
      for (const p of this.players()) p.ws.serializeAttachment({ ...p.a, vote: null })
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
