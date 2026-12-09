// Metres in world space. Each substantial architectural mass is also a collider.
export const bounds = { x: 23, z: 29 }
type Finish = 'dynamo' | 'freight' | 'signal' | 'deck' | 'pier' | 'container' | 'wall'
function mass(kind: Finish, x: number, z: number, w: number, d: number, top: number, base = 0) {
  return { kind, x, z, w, d, top, base }
}
export const structures = [
  // Raised loop between the west power station and the old mural roof.
  mass('deck', -14, -4.2, 8.4, 6.3, 5.05, 4.58),
  mass('deck', -8.5, -4, 2.8, 2.0, 4.97, 4.54),
  mass('pier', -17, -6, 1.0, 1.0, 4.58),
  mass('pier', -11, -6, 1.0, 1.0, 4.58),
  // Turbine hall walls have three approaches and a sheltered landing underneath.
  mass('dynamo', -18.8, -1.1, 2.1, 12.3, 7.6),
  mass('dynamo', -14.45, -11.9, 1.5, 2.3, 7.8),
  mass('dynamo', -8.75, -11.9, 3.1, 2.3, 7.8),
  mass('deck', -11.6, -11.9, 4.6, 2.3, 7.8, 4.1),
  mass('dynamo', -10.6, 8.2, 2.3, 6.4, 4.15),
  mass('pier', -15.4, 13.7, 3.8, 2.3, 2.15),
  // Freight gallery connects to the east stair landing.
  mass('deck', 13.5, -6.75, 13.0, 3.25, 3, 2.62),
  mass('pier', 10.3, -7.65, 0.8, 1.0, 2.62),
  mass('pier', 18.6, -7.65, 0.8, 1.0, 2.62),
  mass('freight', 18.7, 3.2, 3.2, 9.4, 5.8),
  mass('container', 12.4, 5.6, 2.6, 6.8, 2.6),
  mass('container', 15.5, 13.1, 5.1, 2.4, 2.55),
  mass('container', 10, 21.1, 2.6, 4.7, 2.55),
  mass('container', 16.7, -21.4, 5.5, 2.5, 2.55),
  // Two passages around the north signal house, and split cover at the south entrance.
  mass('signal', 0, -16.1, 12.4, 3.2, 4.15),
  mass('signal', -9, -21.8, 4.6, 3.3, 2.9),
  mass('signal', 7.8, -21.5, 3.4, 5.5, 3.65),
  mass('signal', -4.9, 16.7, 4.15, 4.2, 3.55),
  mass('signal', 3.4, 18.1, 3.0, 5.6, 3.1),
  mass('pier', -12.7, 21, 3.2, 2.0, 1.7),
  mass('deck', -0.5, 16.7, 13, 3.2, 3.72, 3.36),
  // Freight crane feet flank the drop lane. The high truss stays clear of the lift arc.
  mass('pier', 8.4, 11.9, 0.78, 1.25, 7.9),
  mass('pier', 19.7, 11.9, 0.78, 1.25, 7.9),
  mass('deck', 14.05, 11.9, 12.15, 1.24, 8.52, 7.9),
  // Short cover islands leave two entrances to each outer running lane.
  mass('container', 15.6, 24.6, 4.9, 1.85, 2.25),
  mass('signal', -15.2, -23.7, 4.2, 1.65, 2.55),
  mass('pier', -19.4, 17.5, 1.5, 3.8, 2.2),
  mass('wall', -bounds.x-.4, 0, .8, 2*bounds.z, 3.6),
  mass('wall', bounds.x+.4, 0, .8, 2*bounds.z, 3.6),
  mass('wall', 0, -bounds.z-.4, 2*bounds.x+.8, .8, 4.5),
  mass('wall', 0, bounds.z+.4, 2*bounds.x+.8, .8, 4.5),
]
export const exchangeSteps = Array.from({ length: 22 }, (_, i) => ({
  x: -6.3,
  z: 25.55 - i * 0.36,
  w: 2.35,
  d: 0.37,
  base: 0,
  top: ((i + 1) * 3.72) / 22,
}))
// Cargo can reach the Exchange balcony from the east, and Signal can climb
// directly onto the Freight gallery from the north side of the rail viaduct.
export const cargoSteps = Array.from({ length: 22 }, (_, i) => ({
  x: 14.9 - i * 0.42, z: 16.7, w: 0.43, d: 2.25, base: 0, top: (i + 1) * 3.72 / 22,
}))
export const signalSteps = Array.from({ length: 18 }, (_, i) => ({
  x: 15.1, z: -16.0 + i * 0.45, w: 2.4, d: 0.46, base: 0, top: (i + 1) / 6,
}))
export const pads = [
  { x: -14, z: 4.0, vy: 15, vz: -8.0, deck: 5.05, label: 'Dynamo lift' },
  { x: 15, z: 3.2, vy: 13.6, vz: -8.5, deck: 3, label: 'Freight lift' },
]
export function areaName(x: number, y: number, z: number) {
  if (x < -8) return y > 4.4 ? 'Turbine gallery' : 'Dynamo hall'
  if (x > 8) return y > 2.5 ? 'Freight gallery' : 'Freight yard'
  if (z < -12) return 'Signal yard'
  if (z > 12) return y > 3 ? 'Exchange balcony' : 'South exchange'
  return y > 2.5 ? 'Upper crossing' : 'Transit court'
}
