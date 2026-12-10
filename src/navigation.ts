import { Vector3 } from 'three'
import { bounds, solids, contains } from './level'

// The ground graph uses body clearance and allows passage under elevated galleries.
// Cache a shortest-path field per destination. Temporary Earth walls use the local steering probes.
const stride = 2 * bounds.x + 1,
  rows = 2 * bounds.z + 1,
  cells = stride * rows
const index = (x: number, z: number) => (z + bounds.z) * stride + x + bounds.x
const coords = (i: number) => [(i % stride) - bounds.x, Math.floor(i / stride) - bounds.z]
const open = new Uint8Array(cells)
for (let z = -bounds.z + 1; z < bounds.z; z++)
  for (let x = -bounds.x + 1; x < bounds.x; x++)
    open[index(x, z)] = Number(!solids.some((s) => s.base < 1.65 && s.top > 0.23 && contains(s, x, z, 0.38)))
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

// Commit to the mouth of an approach until the fighter is on its steps. Aiming
// at the top from below sends ground agents into the side of the same platform.
export function approach(from: Vector3, destination: Vector3) {
  const point = (x: number, z: number, y = 0) => new Vector3(x, y, z)
  const onSouth = Math.abs(destination.x + 0.5) <= 6.65 && Math.abs(destination.z - 16.7) < 1.7 && destination.y >= 3.5
  if (onSouth && from.y < 3.6) {
    const east = from.x > 3
    if (east) return (from.y > 0.10 || from.x >= 14.65) && from.x <= 15.75 && from.x >= 5.7 && Math.abs(from.z - 16.7) < 0.98
      ? point(5.9, 16.7, 3.72) : point(15.6, 16.7)
    return Math.abs(from.x + 6.3) < 1.06 && from.z > 16.8 && (from.y > 0.1 || from.z >= 25.35)
      ? point(-6.3, 16.7, 3.72) : point(-6.3, 25.9)
  }
  if (destination.x > 7 && Math.abs(destination.z + 6.75) < 1.8 && destination.y >= 2.9 && from.y < 2.9) {
    if (from.z < -9 || (from.z < -8 && from.y > 0.2)) {
      return Math.abs(from.x - 15.1) < 1.05 && from.z >= -16.75 && from.z < -7.9 && (from.y > 0.1 || from.z < -15.8)
        ? point(15.1, -7.8, 3) : point(15.1, -16.6)
    }
    return point(15, 3.2)
  }
  if (destination.x < -8 && Math.abs(destination.z + 4.2) < 3.4 && destination.y > 4.4 && from.y < 4.45) return point(-14, 4)
  if (destination.y > from.y + 1.1 && from.y < 2.75 && Math.abs(destination.x) < 8 && Math.abs(destination.z) < 12)
    return from.x < 3.85 || from.z > 5.4 ? point(5.5, 5.7) : point(5.55, -6.5, 3)
  return destination
}
