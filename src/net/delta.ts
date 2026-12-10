// Lossless deltas between two encoded snapshots (plain JSON trees from encodeMatch).
// WebSocket messages arrive complete and in order, so each delta is taken against the previous
// snapshot sent on the same connection; a new or rejoining connection gets a whole snapshot first.
//
// Patch format, per value:
//   a number, string, boolean or null   the new value
//   { "$=": v }                         replace with v (any JSON value)
//   { k: patch, ..., "$-": [k, ...] }   change some keys of an object, drop the keys in "$-"
//   { "$L": n, "$i": { idx: patch } }   change some items of an array, then cut or grow it to n
type J = unknown
const isObj = (x: J): x is Record<string, J> => x !== null && typeof x === 'object' && !Array.isArray(x)

/** Changed numbers go here (when given) as XOR of their float64 bits with the old value; the patch holds { "$x": 1 }. */
export type Bits = number[]
const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer)
/** The patch that turns `a` into `b`, or undefined when they are equal. */
export function diff(a: J, b: J, bits?: Bits): J | undefined {
  if (a === b) return undefined
  if (bits && typeof a === 'number' && typeof b === 'number') {
    f64[0] = a; const l = u32[0], h = u32[1]
    f64[0] = b; bits.push((u32[0] ^ l) >>> 0, (u32[1] ^ h) >>> 0)
    return X
  }
  if (b === null || typeof b !== 'object') return b
  if (Array.isArray(b)) {
    if (!Array.isArray(a)) return { '$=': b }
    const items: Record<string, J> = {}
    let n = 0
    for (let i = 0; i < b.length; i++) {
      const d = i < a.length ? diff(a[i], b[i], bits) : wrap(b[i])
      if (d !== undefined) { items[i] = d; n++ }
    }
    if (!n && a.length === b.length) return undefined
    return { $L: b.length, $i: items }
  }
  if (!isObj(a)) return { '$=': b }
  const out: Record<string, J> = {}
  let n = 0
  for (const k in b) {
    const d = k in a ? diff(a[k], b[k], bits) : wrap(b[k])
    if (d !== undefined) { out[k] = d; n++ }
  }
  const gone: string[] = []
  for (const k in a) if (!(k in b)) gone.push(k)
  if (gone.length) { out['$-'] = gone; n++ }
  return n ? out : undefined
}
const wrap = (v: J): J => (v !== null && typeof v === 'object' ? { '$=': v } : v)
const X = { $x: 1 }

/** Applies a patch from `diff` to `a`, returning the new value. `a` itself is changed where it can be.
 * `bits` and `at` are the XOR words from diff, read in the same order. */
export function patch(a: J, d: J, bits?: ArrayLike<number>, at = { i: 0 }): J {
  if (d === null || typeof d !== 'object') return d
  const p = d as Record<string, J>
  if ('$x' in p) {
    f64[0] = a as number
    u32[0] ^= bits![at.i++]; u32[1] ^= bits![at.i++]
    return f64[0]
  }
  if ('$=' in p) return p['$=']
  if ('$L' in p) {
    const arr = Array.isArray(a) ? a : []
    const items = p.$i as Record<string, J>
    for (const k in items) { const i = +k; arr[i] = patch(arr[i], items[k], bits, at) }
    arr.length = p.$L as number
    return arr
  }
  const obj = isObj(a) ? a : {}
  for (const k in p) if (k !== '$-') obj[k] = patch(obj[k], p[k], bits, at)
  for (const k of (p['$-'] as string[] | undefined) ?? []) delete obj[k]
  return obj
}

/** Rounds the centreline and widths of Air, Water and Fire forms to 1 mm on the wire. The sim rebuilds them
 * every tick before reading them (techniques.ts shape), so this only touches what is drawn until that next
 * tick. Earth's lines (style 2) are real state and stay exact. Works on an encodeMatch tree, in place. */
export function roundDerived(snap: Record<string, J>) {
  const forms = (snap.forms as { $a?: Record<string, any>[] } | undefined)?.$a
  if (!forms) return snap
  const r = (x: J) => (typeof x === 'number' ? Math.round(x * 1000) / 1000 || 0 : x)
  for (const f of forms) {
    if (!f || f.style === 2) continue
    for (const p of f.points?.$a ?? []) if (p?.$v) p.$v = p.$v.map(r)
    if (f.size?.$a) f.size.$a = f.size.$a.map(r)
  }
  return snap
}
