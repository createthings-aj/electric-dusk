import { Vector3 } from 'three'
import { mass, perimeter, stairs } from './build'
import type { MapDef } from './types'

// The roof of a TV mast above the city: two raised roofs, the mast platform in the middle and hologram
// billboards for cover. At 2:00 and 1:00 left a spotlight sweeps the roof; standing in it builds Surge fast.
const bounds = { x: 20, z: 24 }
const steps = [
  ...stairs(-16, 15, 0, 1, 2.4, 2.4),
  ...stairs(-10, 1, 0, -1, 2.4, 2.4),
  ...stairs(16, -15, 0, -1, 2.4, 2.4),
  ...stairs(10, -1, 0, 1, 2.4, 2.4),
]
const masses = [
  mass('roof', -13, 8, 12, 14, 2.4),
  mass('roof', 13, -8, 12, 14, 2.4),
  mass('mast', 0, 0, 8, 8, 4.8),
  mass('antenna', 0, 0, 1.6, 1.6, 16),
  mass('billboard', -6, -14, 6, 0.5, 4.5),
  mass('billboard', 6, 14, 6, 0.5, 4.5),
  mass('billboard', -17, -12, 0.5, 6, 4.5),
  mass('billboard', 17, 12, 0.5, 6, 4.5),
  mass('tank', -15, -6, 3, 3, 3.5),
  mass('tank', 15, 6, 3, 3, 3.5),
  ...[[-4, -20], [4, 20], [-14, -20], [14, 20]].map(([x, z]) => mass('vent', x, z, 2, 1.5, 1.3)),
  mass('vent', 8, 7, 1.6, 1.6, 1.2),
  mass('vent', -8, -7, 1.6, 1.6, 1.2),
  ...steps,
  ...perimeter(bounds, 1.2, 'parapet'),
]

export const broadcastPeak: MapDef = {
  id: 'broadcast-peak',
  name: 'Broadcast Peak',
  blurb: 'The roof of a TV mast above the city. Prime Time spotlights at 2:00 and 1:00.',
  favours: 'Air',
  bounds,
  solids: masses,
  sideSteps: steps,
  spawns: [
    [-17, -20], [17, 20], [-19, 22], [19, -22], [-13, 8, 2.4], [13, -8, 2.4],
    [-10, -10], [10, 10], [0, -18], [0, 18], [-19, -6], [19, 6],
  ],
  supplies: [
    { x: 2.5, y: 4.8, z: 2.5, kind: 'charge' },
    { x: -13, y: 2.4, z: 12, kind: 'health' },
    { x: 13, y: 2.4, z: -12, kind: 'energy' },
    { x: -8, y: 0, z: -18, kind: 'health' },
    { x: 8, y: 0, z: 18, kind: 'energy' },
    { x: 18.8, y: 0, z: -21, kind: 'health' },
    { x: -12, y: 0, z: 20, kind: 'energy' },
    { x: 12, y: 0, z: -20, kind: 'energy' },
    { x: -19, y: 0, z: -1, kind: 'charge' },
    { x: -2, y: 0, z: -11, kind: 'health' },
    { x: 2, y: 0, z: 11, kind: 'energy' },
  ],
  pads: [
    { x: 0, z: 9.1, vy: 15, vz: -8, deck: 4.8, label: 'Mast lift' },
    { x: 0, z: -9.1, vy: 15, vz: 8, deck: 4.8, label: 'Mast lift' },
  ],
  start: [-4, 0, 16, Math.PI],
  lanes: [
    [[-17, 0, -20], [-13, 2.4, 8]],
    [[17, 0, 20], [13, 2.4, -8]],
    [[0, 0, -18], [19, 0, 6]],
  ],
  approach(from, d) {
    const P = (x: number, z: number, y = 0) => new Vector3(x, y, z)
    if (d.y > 4.4 && Math.abs(d.x) < 4.2 && Math.abs(d.z) < 4.2 && from.y < 4.4) return P(0, from.z >= 0 ? 9.1 : -9.1)
    if (d.y > 2.1 && d.y < 3 && d.x < -6.8 && d.z > 0.8 && d.z < 15.2 && from.y < 2.1) return from.z > 8 ? P(-16, 19.6) : P(-10, -3.6)
    if (d.y > 2.1 && d.y < 3 && d.x > 6.8 && d.z < -0.8 && d.z > -15.2 && from.y < 2.1) return from.z < -8 ? P(16, -19.6) : P(10, 3.6)
    return d
  },
  event: { kind: 'spotlight', windows: [[120, 100], [60, 40]], radius: 3.2, path: { x: 14, z: 18 } },
}
