import { Vector3 as Vec } from 'three'
import { bounds as signalBounds, structures, exchangeSteps, cargoSteps, signalSteps, pads as signalPads } from './district'
import type { MapDef, Solid, Supply } from './maps/types'
export type { Solid } from './maps/types'
const block = (x: number, z: number, w: number, d: number, top: number, base = 0): Solid => ({
  x,
  z,
  w,
  d,
  top,
  base,
})

// Low risers form a runnable bank up the south face of the central vent.
export const ventBank = Array.from({ length: 10 }, (_, i) =>
  block(2.7, 0.23 - i * 0.35, 1.82, 0.36, (i + 1) * 0.161),
)
const signalSolids: Solid[] = [
  ...ventBank,
  ...exchangeSteps,
  ...cargoSteps,
  ...signalSteps,
  ...structures,
  block(-5, -4, 5.2, 4.18, 4.81),
  block(5.55, -7, 3.1, 3, 3),
  block(1.25, -6.75, 6, 1.65, 3, 2.72),
  block(-4.74, -6.74, 1.75, 2, 4.7, 4.4),
  ...Array.from({ length: 10 }, (_, k) =>
    block(-1.84 - k * 0.24, -6.75, 0.245, 1.65, 3.17 + k * 0.17, 2.89 + k * 0.17),
  ),
  ...Array.from({ length: 24 }, (_, k) => block(5.55, 5 - k * 0.45, 3.1, 0.45, (k + 1) * 0.125)),
  ...[
    [-5.6, 5],
    [2.7, -4],
    [-6, 1],
    [7, 8],
    [-3, -10],
  ].map(([x, z]) => block(x, z, 2.09, 1.87, 1.63)),
  ...[-5.9, -4.9, -3.9].map((x) => block(x, -4, 0.88, 0.96, 5.74, 4.81)),
  ...[-13, -6, 6, 13].map((x) => block(x, -10, 1.5, 2.1, 6.2)),
  block(0, -10, 48, 3.2, 6.875, 5.925),
  ...[-2, -1, 0, 1, 2].map((i) => block(i * 7.4 + 1, -10, 7.22, 2.24, 9.71, 6.875)),
]
const signalSpawns = [
  [-21.7, 10.8],
  [13, 20],
  [-5, -27.5],
  [1, 22],
  [15, -6.75, 3],
  [-14, -4, 5.05],
  [-11.5, -16.5],
  [12.5, -18.0],
  [7.2, 27.4],
  [21.5, 16.5],
  [0, 16.7, 3.72],
  [7.7, 0.8],

]
const signalSupplies: Supply[] = [
  { x: -3, y: 0, z: 20.5, kind: 'health' },
  { x: 4.2, y: 0, z: -20.1, kind: 'health' },
  { x: -3.8, y: 0, z: 9, kind: 'energy' },
  { x: 1.3, y: 0, z: -10.9, kind: 'energy' },
  { x: -14, y: 5.05, z: -4, kind: 'health' },
  { x: 16, y: 3, z: -6.75, kind: 'energy' },
  { x: 0, y: 0, z: -23, kind: 'energy' },
  { x: -12, y: 0, z: 15, kind: 'energy' },
  { x: 15, y: 0, z: 9.5, kind: 'health' },
  { x: -4, y: 3.72, z: 16.7, kind: 'energy' },
  { x: -14, y: 5.05, z: -5.85, kind: 'charge' },
  { x: 16.8, y: 3, z: -7.2, kind: 'charge' },
  { x: 0, y: 0, z: -20.4, kind: 'charge' },
  { x: 0.4, y: 3.72, z: 16.7, kind: 'charge' },
  { x: -21.6, y: 0, z: -3.4, kind: 'health' },
  { x: 21.6, y: 0, z: 5, kind: 'energy' },
  { x: -14.4, y: 0, z: -27.5, kind: 'energy' },
  { x: 14.7, y: 0, z: 27.6, kind: 'health' },
]
// Commit to the mouth of an approach until the fighter is on its steps. Aiming
// at the top from below sends ground agents into the side of the same platform.
function signalApproach(from: Vec, destination: Vec) {
  const point = (x: number, z: number, y = 0) => new Vec(x, y, z)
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

export const signalWorks: MapDef = {
  id: 'signal-works',
  name: 'Signal Works',
  blurb: 'A rail yard and power station at dusk',
  favours: 'Every element',
  bounds: { ...signalBounds },
  solids: signalSolids,
  sideSteps: [...exchangeSteps, ...cargoSteps, ...signalSteps],
  spawns: signalSpawns,
  supplies: signalSupplies,
  pads: signalPads,
  start: [-1.7, 0, 7.9, Math.PI],
  lanes: [
    [[-16, 0, 6], [-12, 0, -1]],
    [[14, 0, 0], [9.8, 0, 9]],
    [[1, 3, -6.75], [15, 3, -6.75]],
  ],
  approach: signalApproach,
}

// The map in play. These are live bindings: every module that imports them sees the current map.
export let map: MapDef = signalWorks
export let solids = map.solids
export let spawns = map.spawns
export let supplies = map.supplies
export let pads = map.pads
export let sideSteps = new Set<Solid>(map.sideSteps)
export const bounds = { ...map.bounds }
/** Switch maps between matches (never during one). */
export function useMap(next: MapDef) {
  if (next === map) return
  map = next
  solids = next.solids
  spawns = next.spawns
  supplies = next.supplies
  pads = next.pads
  sideSteps = new Set<Solid>(next.sideSteps)
  bounds.x = next.bounds.x
  bounds.z = next.bounds.z
}

export function contains(b: Solid, x: number, z: number, r = 0) {
  return Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r
}
// First segment parameter in [0,1] entering the box, or Infinity for a miss.
export function segmentBox(a: Vec, b: Vec, s: Solid, pad = 0) {
  let near = 0,
    far = 1
  for (const [start, end, lo, hi] of [
    [a.x, b.x, s.x - s.w / 2 - pad, s.x + s.w / 2 + pad],
    [a.y, b.y, s.base - pad, s.top + pad],
    [a.z, b.z, s.z - s.d / 2 - pad, s.z + s.d / 2 + pad],
  ]) {
    const d = end - start
    if (Math.abs(d) < 1e-8) {
      if (start < lo || start > hi) return Infinity
      continue
    }
    let t0 = (lo - start) / d,
      t1 = (hi - start) / d
    if (t0 > t1) [t0, t1] = [t1, t0]
    near = Math.max(near, t0)
    far = Math.min(far, t1)
    if (near > far) return Infinity
  }
  return near
}
export function coverFraction(a: Vec, b: Vec, extra: Solid[] = []) {
  let near = Infinity
  const minX = Math.min(a.x, b.x),
    maxX = Math.max(a.x, b.x),
    minZ = Math.min(a.z, b.z),
    maxZ = Math.max(a.z, b.z)
  for (const s of solids) {
    if (s.x + s.w * 0.5 < minX || s.x - s.w * 0.5 > maxX || s.z + s.d * 0.5 < minZ || s.z - s.d * 0.5 > maxZ)
      continue
    near = Math.min(near, segmentBox(a, b, s))
  }
  for (const s of extra) near = Math.min(near, segmentBox(a, b, s))
  return near
}
