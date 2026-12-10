// Whole-match snapshots for online play. The server sends one ~20 times a second; the client loads it
// into its own Match and replays the inputs the server has not seen yet (prediction).
//
// The match state is a graph: a fighter's rail can point at an Earth wall the match also lists, a
// rider's goal can be a map solid. The encoder keeps those links: each object is written once with
// an id and later references point at it; map solids, which both sides already have, are sent by index.
import { Vector3 } from 'three'
import { Fighter, Match } from '../sim'
import { solids } from '../level'

/** Match fields that are not state: fixed for the match, or per-tick output. */
const SKIP = new Set(['events', 'anchors', 'player', 'difficulty', 'limit'])

type Enc = unknown
export function encodeMatch(match: Match): Record<string, Enc> {
  const ids = new Map<object, number>()
  const statics = new Map<object, number>(solids.map((s, i) => [s, i]))
  const enc = (x: unknown): Enc => {
    // JSON cannot carry Infinity or -0 (and atan2 tells -0 from 0).
    if (typeof x === 'number') return Object.is(x, -0) ? { $n: '-0' } : Number.isFinite(x) ? x : { $n: String(x) }
    if (x === null || typeof x !== 'object') return x === undefined ? { $u: 1 } : x
    if (x instanceof Vector3) return { $v: [enc(x.x), enc(x.y), enc(x.z)] }
    const s = statics.get(x)
    if (s !== undefined) return { $s: s }
    const seen = ids.get(x)
    if (seen !== undefined) return { $r: seen }
    const id = ids.size
    ids.set(x, id)
    if (x instanceof Set) return { $id: id, $set: [...x].map(enc) }
    if (Array.isArray(x)) return { $id: id, $a: x.map(enc) }
    const out: Record<string, Enc> = { $id: id }
    if (x instanceof Fighter) out.$f = 1
    for (const k of Object.keys(x)) out[k] = enc((x as Record<string, unknown>)[k])
    return out
  }
  const out: Record<string, Enc> = {}
  for (const k of Object.keys(match)) if (!SKIP.has(k)) out[k] = enc((match as unknown as Record<string, unknown>)[k])
  return out
}

/** Load a snapshot into `match`, replacing its state. */
export function applyMatch(match: Match, data: Record<string, Enc>) {
  const objects: unknown[] = []
  const dec = (x: Enc): unknown => {
    if (x === null || typeof x !== 'object') return x
    const o = x as Record<string, unknown>
    if ('$n' in o) return Number(o.$n)
    if ('$u' in o) return undefined
    if ('$v' in o) {
      const [a, b, c] = (o.$v as Enc[]).map(dec) as number[]
      return new Vector3(a, b, c)
    }
    if ('$s' in o) return solids[o.$s as number]
    if ('$r' in o) return objects[o.$r as number]
    const id = o.$id as number
    if ('$set' in o) {
      const set = new Set()
      objects[id] = set
      for (const v of o.$set as Enc[]) set.add(dec(v))
      return set
    }
    if ('$a' in o) {
      const arr: unknown[] = []
      objects[id] = arr
      for (const v of o.$a as Enc[]) arr.push(dec(v))
      return arr
    }
    const target: Record<string, unknown> = o.$f ? (new Fighter(o.id as number) as unknown as Record<string, unknown>) : {}
    objects[id] = target
    for (const k of Object.keys(o)) if (k !== '$id' && k !== '$f') target[k] = dec(o[k])
    return target
  }
  for (const k of Object.keys(data)) (match as unknown as Record<string, unknown>)[k] = dec(data[k])
}

// Inputs travel as [seq, x, z, buttons, yaw, pitch] to keep messages small.
import { empty, type Input } from '../sim'
const BUTTONS = ['jump', 'sprint', 'slide', 'dodge', 'mobility', 'ultimate', 'guard', 'signature', 'quick', 'melee'] as const
import type { NetInput } from './protocol'
export function packInput(seq: number, c: Input, yaw: number, pitch: number): NetInput {
  let b = 0
  BUTTONS.forEach((k, i) => { if (c[k]) b |= 1 << i })
  return [seq, c.x, c.z, b, yaw, pitch]
}
export function unpackInput(n: NetInput): Input {
  const c = empty()
  c.x = Math.max(-1, Math.min(1, Number(n[1]) || 0))
  c.z = Math.max(-1, Math.min(1, Number(n[2]) || 0))
  BUTTONS.forEach((k, i) => { c[k] = ((n[3] | 0) & (1 << i)) !== 0 })
  return c
}
