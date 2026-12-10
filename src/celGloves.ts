import * as T from 'three'
import type { celSculpt } from './celSculpt'

// Padded snowboard gloves, shared by every fighter. Built on the existing hand and finger bones, so every clip,
// guard pose and signature drives them exactly as it drove the bare hands. Design units, palms down in bind pose
// (the back of the hand faces +y), fingers along the arm axis.

type Sculpt = ReturnType<typeof celSculpt>
export type GlovePalette = { shell: string; cuff: string; strap: string; palm: string; tip: string }

/** Vibrant glove colours per fighter, picked from each outfit's own palette. */
export const gloves: GlovePalette[] = [
  // Air: mint shell against the white jacket, white gauntlet, sky-blue strap.
  { shell: '#2fe0b8', cuff: '#f4f0f6', strap: '#6fa8ff', palm: '#25303f', tip: '#1a9c86' },
  // Water: electric violet against the cyan sleeves, deep-sea gauntlet, seafoam strap.
  { shell: '#7c6cff', cuff: '#1c3141', strap: '#75dbb6', palm: '#172433', tip: '#4b3fd1' },
  // Earth: acid lime against the amber vest, charcoal gauntlet, amber strap.
  { shell: '#a7e22e', cuff: '#40394b', strap: '#ffb01f', palm: '#2c2733', tip: '#5f9a1c' },
  // Fire: flare yellow against the red jacket, black gauntlet, orange strap and tips.
  { shell: '#ffbf1f', cuff: '#1f1a24', strap: '#ff5a1f', palm: '#221c26', tip: '#ff5a1f' },
]

/** A tapered tube along a curve with a slightly flattened section, capped at both ends. */
function tube(points: number[][], radii: number[], flat: number, sides = 4, dome = 0) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
  const rows = 6,
    pos: number[] = [],
    index: number[] = []
  const up = new T.Vector3(0, 1, 0),
    side = new T.Vector3(),
    norm = new T.Vector3()
  for (let i = 0; i <= rows; i++) {
    const u = i / rows,
      c = curve.getPointAt(u),
      t = curve.getTangentAt(u)
    side.crossVectors(t, up).normalize()
    norm.crossVectors(side, t).normalize()
    const k = u * (radii.length - 1),
      j = Math.min(radii.length - 2, Math.floor(k)),
      r = radii[j] + (radii[j + 1] - radii[j]) * (k - j)
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + Math.PI / sides
      pos.push(
        c.x + r * (Math.cos(a) * side.x + flat * Math.sin(a) * norm.x),
        c.y + r * (Math.cos(a) * side.y + flat * Math.sin(a) * norm.y),
        c.z + r * (Math.cos(a) * side.z + flat * Math.sin(a) * norm.z),
      )
    }
    if (i)
      for (let s = 0; s < sides; s++) {
        const a = (i - 1) * sides + s,
          b = (i - 1) * sides + ((s + 1) % sides)
        index.push(a, a + sides, b, b, a + sides, b + sides)
      }
  }
  // Caps: a fan at each end, the far one domed slightly outward like a padded fingertip.
  const first = pos.length / 3
  const s0 = curve.getPointAt(0),
    s1 = curve.getPointAt(1).addScaledVector(curve.getTangentAt(1), radii.at(-1)! * dome)
  pos.push(s0.x, s0.y, s0.z, s1.x, s1.y, s1.z)
  const last = rows * sides
  for (let s = 0; s < sides; s++) {
    index.push(first, s, (s + 1) % sides)
    index.push(first + 1, last + ((s + 1) % sides), last + s)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/**
 * One gloved hand. \`wrist\` is the wrist's distance along the arm, \`h\` the arm's height, \`s\` the side (+1 left),
 * \`palm\` a size factor (Earth's hands are larger). The caller sets the oversized-hand zone around it.
 */
export function glove(sculpt: Sculpt, side: 'L' | 'R', s: number, wrist: number, h: number, palm: number, c: GlovePalette) {
  const { add, bind, box } = sculpt
  const p = palm
  bind('Hand_' + side)
  // Gauntlet: two stacked blocks, the outer one wider so the cuff steps out over the sleeve, with a strap.
  box([s * (wrist - 1.15), h, 0], [1.7 * p, 2.85 * p, 2.85 * p], c.cuff)
  box([s * (wrist + 0.05), h, 0], [0.7 * p, 2.25 * p, 2.45 * p], c.cuff)
  box([s * (wrist - 1.15), h + 1.44 * p, 0], [0.75 * p, 0.18 * p, 2.95 * p], c.strap)
  box([s * (wrist - 1.15), h + 1.57 * p, 0.85 * p], [0.45 * p, 0.1 * p, 0.55 * p], c.cuff)
  // Back of the hand: a padded block with a raised panel and one quilting groove; a dark grip block under it.
  const mid = wrist + 1.55 * p
  box([s * mid, h + 0.05 * p, 0], [2.95 * p, 1.2 * p, 2.95 * p], c.shell)
  box([s * (mid - 0.15 * p), h + 0.68 * p, 0], [2.05 * p, 0.24 * p, 2.15 * p], c.strap)
  box([s * (mid - 0.15 * p), h + 0.81 * p, 0], [0.16 * p, 0.06 * p, 2.15 * p], c.tip)
  box([s * mid, h - 0.5 * p, 0], [2.6 * p, 0.34 * p, 2.6 * p], c.palm)
  // Fingers: square sections, shell colour to the second knuckle, then a reinforced block tip.
  for (const [j, name] of ['Index', 'Middle', 'Ring', 'Little', 'Thumb'].entries()) {
    bind(name + '_' + side)
    const thumb = j === 4,
      base = wrist + (thumb ? 0.78 : 2.52) * p,
      z = (thumb ? 1.48 : 1.42 - j * 0.94) * p
    const length = [2.65, 2.91, 2.5, 1.97, 1.95][j] * p
    const end = [s * (base + length), h - 0.3 * p, z + (thumb ? 1.5 : (1.3 - j) * 0.23) * p]
    const knuckle = [s * (base + 0.6 * length), h - 0.1 * p, z + (thumb ? 1.0 : (1.3 - j) * 0.12) * p]
    const r = (thumb ? 0.52 : 0.47) * p
    add(tube([[s * (base - 0.3 * p), h, z], [s * (base + 0.3 * length), h - 0.02 * p, z + (thumb ? 0.55 : 0)], knuckle], [r, r, r], 0.86), c.shell)
    add(tube([knuckle, [s * (base + 0.8 * length), h - 0.2 * p, (knuckle[2] + end[2]) / 2], end], [r * 1.04, r, r * 0.92], 0.86), c.tip)
  }
}
