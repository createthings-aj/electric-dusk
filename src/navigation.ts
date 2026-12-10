import { Vector3 } from 'three'
import { bounds, solids, contains, map } from './level'

// The ground graph uses body clearance and allows passage under elevated galleries.
// Cache a shortest-path field per destination. Temporary Earth walls use the local steering probes.
// The grid is rebuilt when the map changes.
let stride = 0,
  rows = 0,
  cells = 0,
  open = new Uint8Array(0),
  builtFor: unknown = null
const index = (x: number, z: number) => (z + bounds.z) * stride + x + bounds.x
const coords = (i: number) => [(i % stride) - bounds.x, Math.floor(i / stride) - bounds.z]
// Each map's grid is kept, so a server running rooms on different maps switches between them cheaply.
const grids = new Map<unknown, { stride: number; rows: number; cells: number; open: Uint8Array; fields: Map<number, Int16Array> }>()
function build() {
  if (builtFor === map) return
  if (builtFor) grids.set(builtFor, { stride, rows, cells, open, fields: new Map(fields) })
  builtFor = map
  const kept = grids.get(map)
  if (kept) {
    ;({ stride, rows, cells, open } = kept)
    fields.clear()
    for (const [k, f] of kept.fields) fields.set(k, f)
    return
  }
  stride = 2 * bounds.x + 1
  rows = 2 * bounds.z + 1
  cells = stride * rows
  open = new Uint8Array(cells)
  fields.clear()
  for (let z = -bounds.z + 1; z < bounds.z; z++)
    for (let x = -bounds.x + 1; x < bounds.x; x++)
      open[index(x, z)] = Number(!solids.some((s) => s.base < 1.65 && s.top > 0.23 && contains(s, x, z, 0.38)))
}
const fields = new Map<number, Int16Array>()
function nearest(x: number, z: number) {
  let best = -1,
    min = Infinity
  for (let dz = -3; dz <= 3; dz++)
    for (let dx = -3; dx <= 3; dx++) {
      const px = Math.round(x) + dx,
        pz = Math.round(z) + dz
      if (Math.abs(px) >= bounds.x || Math.abs(pz) >= bounds.z) continue
      const i = index(px, pz),
        d = (px - x) ** 2 + (pz - z) ** 2
      if (open[i] && d < min) {
        best = i
        min = d
      }
    }
  return best
}
export function groundWaypoint(from: Vector3, to: Vector3) {
  build()
  const end = nearest(to.x, to.z),
    start = nearest(from.x, from.z)
  if (start < 0 || end < 0 || start === end) return to
  let field = fields.get(end)
  if (!field) {
    field = new Int16Array(cells).fill(-1)
    field[end] = 0
    const q = [end]
    for (let k = 0; k < q.length; k++) {
      const cur = q[k]
      for (const n of [cur - 1, cur + 1, cur - stride, cur + stride]) {
        if (open[n] && field[n] === -1) {
          field[n] = field[cur] + 1
          q.push(n)
        }
      }
    }
    if (fields.size >= 32) fields.delete(fields.keys().next().value!)
    fields.set(end, field)
  }
  // No ground route from here (for example, standing on a platform): head straight for the goal.
  if (field[start] < 0) return to
  let cur = start
  for (let k = 0; k < 2; k++) {
    const best = [cur - 1, cur + 1, cur - stride, cur + stride].find(
      (i) => field![i] >= 0 && field![i] < field![cur],
    )
    if (best === undefined) break
    cur = best
  }
  const [x, z] = coords(cur)
  return new Vector3(x, 0, z)
}

// Commit to the mouth of an approach until the fighter is on its steps (each map gives its own).
export function approach(from: Vector3, destination: Vector3) {
  return map.approach ? map.approach(from, destination) : destination
}
