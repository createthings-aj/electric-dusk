// Drops fighter triangles that never show on screen (inside sleeves, under jackets, behind hair), found by
// tools/audit/visibility.cjs, which renders every triangle in its own colour through the fighters' moves from
// many angles. Only the index changes: shape, outline, rig and first-person arms are untouched.
// Each list is tied to a fingerprint of the geometry it was made for. If a sculpt changes, the fingerprint no
// longer matches and nothing is dropped until
// `node tools/audit/visibility.cjs write` is run again (a console warning says so, which the browser audits report).
import type { BufferGeometry } from 'three'
import lists from './art/fighterCull.json'

type List = { hash: string; tris: number; drop: number[] }
const data = lists as Record<string, List>

/** FNV-1a over positions rounded to 0.5 mm: the fingerprint of a sculpt. Rounded because Safari's and
 * Chrome's maths functions differ in the last bits, which would otherwise give each browser its own sculpt. */
export function geometryHash(g: BufferGeometry) {
  const p = g.getAttribute('position').array as Float32Array
  let h = 0x811c9dc5
  for (let i = 0; i < p.length; i++) h = Math.imul(h ^ Math.round(p[i] * 2000), 0x01000193)
  return (h >>> 0).toString(16) + ':' + p.length
}

/** fighter: 0-3 for the full models, 4-7 for the far versions. Returns true when the list matched and hidden triangles were dropped from `g`'s index. */
export function cullHidden(g: BufferGeometry, fighter: number) {
  const list = data[fighter]
  if (!list || (globalThis as Record<string, unknown>).__noCull) return false
  const index = g.index
  if (!index || index.count !== list.tris * 3 || geometryHash(g) !== list.hash) {
    console.warn('Fighter ' + fighter + ' changed shape: hidden-triangle list is stale, run node tools/audit/visibility.cjs write')
    return false
  }
  // drop holds runs: [start, length, start, length, ...] in triangles.
  const gone = new Uint8Array(list.tris)
  for (let k = 0; k < list.drop.length; k += 2) gone.fill(1, list.drop[k], list.drop[k] + list.drop[k + 1])
  const keep: number[] = []
  for (let t = 0; t < list.tris; t++) if (!gone[t]) keep.push(index.getX(t * 3), index.getX(t * 3 + 1), index.getX(t * 3 + 2))
  g.setIndex(keep)
  return true
}
