import { Vector3 } from 'three'
import { mass, perimeter, stairs } from './build'
import type { MapDef } from './types'

// A night market on stilts over a flooded canal in a typhoon. Every minute the Surge Tide floods the canal and
// two low courtyards for 15 seconds: Water wades faster, everyone else slower.
const bounds = { x: 22, z: 26 }
const westSteps = stairs(-13.8, -2.5, 0, 1, 3.4, 2.4)
const eastSteps = stairs(13.8, 2.5, 0, -1, 3.4, 2.4)
const masses = [
  // Footbridges arch over the canal; fighters run underneath.
  mass('bridge', 0, -9, 7, 2.2, 2.6, 2.3),
  mass('bridge', 0, 9, 7, 2.2, 2.6, 2.3),
  // Noodle and lantern stalls line both banks.
  ...[[-6.5, -18], [-6.5, -4], [6.5, 4], [6.5, 18], [-6.5, 14], [6.5, -14]].map(([x, z]) => mass('stall', x, z, 2.2, 1.6, 1.2)),
  // Stilt houses: a veranda in front of each house, stairs down to the market.
  mass('veranda', -16, -6, 8, 7, 3.4, 3.0),
  mass('house', -18, -6, 4, 7, 6.6, 3.4),
  ...[[-19.5, -9], [-19.5, -3], [-12.5, -9], [-12.5, -3]].map(([x, z]) => mass('stilt', x, z, 0.6, 0.6, 3.0)),
  mass('veranda', 16, 6, 8, 7, 3.4, 3.0),
  mass('house', 18, 6, 4, 7, 6.6, 3.4),
  ...[[19.5, 9], [19.5, 3], [12.5, 9], [12.5, 3]].map(([x, z]) => mass('stilt', x, z, 0.6, 0.6, 3.0)),
  // Lantern gates span the canal at both ends, reached by the gate lifts.
  mass('gate', 0, -22, 12, 3, 4.2, 3.8),
  mass('tower', -7.5, -22, 3, 3, 7),
  mass('tower', 7.5, -22, 3, 3, 7),
  mass('gate', 0, 22, 12, 3, 4.2, 3.8),
  mass('tower', -7.5, 22, 3, 3, 7),
  mass('tower', 7.5, 22, 3, 3, 7),
  mass('crate', -14, -18, 3, 1.5, 1.3),
  mass('crate', 14, 18, 3, 1.5, 1.3),
  mass('crate', -12, 12, 2, 2, 1.4),
  mass('crate', 12, -12, 2, 2, 1.4),
  ...westSteps,
  ...eastSteps,
  ...perimeter(bounds, 4),
]

export const monsoonMarket: MapDef = {
  id: 'monsoon-market',
  name: 'Monsoon Market',
  blurb: 'A night market on stilts in a typhoon. The canal floods every minute.',
  favours: 'Water and Air',
  bounds,
  solids: masses,
  sideSteps: [...westSteps, ...eastSteps],
  spawns: [
    [-19, -22], [19, 22], [-19, 14], [19, -14], [-10, 10], [10, -10],
    [-14, -6, 3.4], [14, 6, 3.4], [-11, -24], [11, 24], [-20, 0], [20, 0],
  ],
  supplies: [
    { x: -6.5, y: 0, z: 0, kind: 'health' },
    { x: 6.5, y: 0, z: 0, kind: 'energy' },
    { x: 0, y: 0, z: 0, kind: 'charge' },
    { x: -14, y: 0, z: -13, kind: 'health' },
    { x: 14, y: 0, z: 13, kind: 'energy' },
    { x: 0, y: 4.2, z: -22, kind: 'charge' },
    { x: 0, y: 4.2, z: 22, kind: 'energy' },
    { x: -14, y: 3.4, z: -8, kind: 'health' },
    { x: 14, y: 3.4, z: 8, kind: 'energy' },
    { x: 19, y: 0, z: -22, kind: 'health' },
    { x: -19, y: 0, z: 22, kind: 'energy' },
    { x: -20, y: 0, z: 6, kind: 'health' },
  ],
  pads: [
    { x: 0, z: -13.7, vy: 13.6, vz: -8.5, deck: 4.2, label: 'Gate lift' },
    { x: 0, z: 13.7, vy: 13.6, vz: 8.5, deck: 4.2, label: 'Gate lift' },
  ],
  start: [-8, 0, 18, Math.PI],
  lanes: [
    [[-19, 0, -22], [-14, 3.4, -6]],
    [[19, 0, 22], [14, 3.4, 6]],
    [[19, 0, -14], [-19, 0, 14]],
  ],
  approach(from, d) {
    const P = (x: number, z: number, y = 0) => new Vector3(x, y, z)
    if (d.y > 3 && d.x < -11.5 && d.z > -9.6 && d.z < -2.4 && from.y < 3) return P(-13.8, 4.4)
    if (d.y > 3 && d.x > 11.5 && d.z < 9.6 && d.z > 2.4 && from.y < 3) return P(13.8, -4.4)
    if (d.y > 3.5 && Math.abs(d.x) < 6 && Math.abs(Math.abs(d.z) - 22) < 1.6 && from.y < 3.5) return P(0, Math.sign(d.z) * 13.7)
    return d
  },
  event: {
    kind: 'tide',
    zones: [{ x: 0, z: 0, w: 6, d: 52 }, { x: -14, z: -18, w: 12, d: 12 }, { x: 14, z: 18, w: 12, d: 12 }],
    period: 60, rise: 15, first: 30, depth: 0.6,
  },
}
