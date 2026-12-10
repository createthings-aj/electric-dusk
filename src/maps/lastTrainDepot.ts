import { Vector3 } from 'three'
import { mass, perimeter, stairs } from './build'
import type { MapDef } from './types'

// An abandoned subway terminal turned underground fight club. A ghost train crosses the central track
// every 45 seconds; platforms and pillars on either side, a ticket hall to the north and a forge to the south.
const bounds = { x: 22, z: 24 }
const platformSteps = [-4.2, 4.2].flatMap((z) => [
  ...stairs(-17, z, -1, 0, 1.0, 3.6),
  ...stairs(17, z, 1, 0, 1.0, 3.6),
])
const mezzanineSteps = stairs(15, -21.5, 1, 0, 3.2, 3.6)
const gantrySteps = stairs(8, 15, -1, 0, 3.0, 2.2)
const masses = [
  mass('platform', 0, -4.2, 34, 3.6, 1.0),
  mass('platform', 0, 4.2, 34, 3.6, 1.0),
  ...[-12, -4, 4, 12].flatMap((x) => [mass('column', x, -4.2, 0.9, 0.9, 6.5), mass('column', x, 4.2, 0.9, 0.9, 6.5)]),
  // Ticket hall: the shuttered booth, two turnstile rows and a mezzanine along the north wall.
  mass('booth', 0, -13, 6, 3, 3.0),
  mass('turnstile', -10, -10, 6, 0.5, 1.1),
  mass('turnstile', 10, -10, 6, 0.5, 1.1),
  mass('deck', -2, -21.5, 34, 3.6, 3.2, 2.85),
  ...[-15, -5, 5].map((x) => mass('pier', x, -21.5, 0.9, 0.9, 2.85)),
  mass('crate', -15, -9, 2, 2, 1.3),
  mass('crate', 16, -14, 2, 2, 1.3),
  // Maintenance shop: the forge and a gantry over the east yard.
  mass('forge', -11, 16, 7, 5, 4.5),
  mass('deck', 12, 15, 8, 10, 3.0, 2.65),
  ...[[8.5, 10.5], [15.5, 10.5], [8.5, 19.5], [15.5, 19.5]].map(([x, z]) => mass('pier', x, z, 0.8, 0.8, 2.65)),
  mass('crate', -3, 10, 2, 2, 1.3),
  mass('crate', 3, 21, 2.4, 1.6, 1.3),
  mass('crate', -18, 9, 2, 3, 1.4),
  ...platformSteps,
  ...mezzanineSteps,
  ...gantrySteps,
  ...perimeter(bounds, 5),
]

export const lastTrainDepot: MapDef = {
  id: 'last-train-depot',
  name: 'Last Train Depot',
  blurb: 'An abandoned subway terminal. Clear the tracks when the horn sounds.',
  favours: 'Fire and Earth',
  bounds,
  solids: masses,
  sideSteps: [...platformSteps, ...mezzanineSteps, ...gantrySteps],
  spawns: [
    [-20, -16], [20, -12], [-8, -4.2, 1], [8, 4.2, 1], [-19, 20], [19, 22],
    [0, -17], [0, 13], [-8, 22], [10, -21.5, 3.2], [-20, 10], [20, 8],
  ],
  supplies: [
    { x: -6, y: 0, z: -17, kind: 'health' },
    { x: 6, y: 0, z: -17, kind: 'energy' },
    { x: 0, y: 1, z: -4.2, kind: 'health' },
    { x: 0, y: 1, z: 4.2, kind: 'energy' },
    { x: 0, y: 0, z: 0, kind: 'charge' },
    { x: -11, y: 0, z: 21.5, kind: 'health' },
    { x: 12, y: 3, z: 15, kind: 'energy' },
    { x: -2, y: 3.2, z: -21.5, kind: 'charge' },
    { x: -20, y: 0, z: 0, kind: 'energy' },
    { x: 20, y: 0, z: 0, kind: 'health' },
    { x: -8, y: 0, z: -8, kind: 'energy' },
    { x: 16, y: 0, z: 23, kind: 'health' },
  ],
  pads: [{ x: -17, z: -14, vy: 13.6, vz: -6.5, deck: 3.2, label: 'Depot lift' }],
  start: [0, 0, 7.5, Math.PI],
  lanes: [
    [[-19, 0, -16], [-8, 1, -4.2]],
    [[19, 0, -12], [8, 1, 4.2]],
    [[-19, 0, 20], [10, 3.2, -21.5]],
  ],
  approach(from, d) {
    const P = (x: number, z: number, y = 0) => new Vector3(x, y, z)
    if (d.y > 2.7 && d.z < -19 && from.y < 2.7) return from.x < -2 ? P(-17, -14) : P(21.2, -21.5)
    if (d.y > 2.5 && d.x > 7.5 && d.z > 9.5 && d.z < 20.5 && from.y < 2.5) return P(2.0, 15)
    if (d.y > 0.8 && d.y < 1.3 && Math.abs(Math.abs(d.z) - 4.2) < 1.9 && from.y < 0.8)
      return P(from.x < 0 ? -18.9 : 18.9, Math.sign(d.z) * 4.2)
    return d
  },
  event: { kind: 'express', z: 0, half: 1.9, period: 45, warn: 3, pass: 1.6, first: 25, damage: 45 },
}
