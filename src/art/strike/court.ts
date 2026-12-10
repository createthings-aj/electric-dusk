import * as T from 'three'
import { celRim } from '../../celSculpt'
import { ventBank, signalWorks } from '../../level'
const solids = signalWorks.solids
import { bounds, structures, pads, exchangeSteps, cargoSteps, signalSteps } from '../../district'
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(68, 16 / 9, 0.05, 140)
function createRenderer() {
  try {
    return new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
  } catch (cause) {
    const error = new Error('Could not initialize the WebGL 2 renderer', { cause })
    error.name = 'ArenaGraphicsError'
    throw error
  }
}
const renderer = createRenderer()
document.querySelector('main')!.append(renderer.domElement)
scene.fog = new T.FogExp2(0xc19a9b, 0.014)
// Map art is built into one group per map; `target` is the group being built.
let target: T.Object3D = scene
const cube = new T.BoxGeometry(),
  v = []
for (let i = 0; i < 24; i++) {
  const n = cube.attributes.normal,
    b = n.getY(i) > 0 ? 1.32 : n.getX(i) < 0 ? 0.54 : n.getZ(i) > 0 ? 0.86 : 0.67
  v.push(b, b * 0.98, b * 1.02)
}
cube.setAttribute('color', new T.Float32BufferAttribute(v, 3))
let items: any[] = [],
  seed = 82
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const ink = '#202636',
  coral = '#ff5d61',
  mint = '#39d5c3',
  gold = '#f3d34a',
  paper = '#f3f1e8'
function box(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  c: string,
  a = 0,
  rz = 0,
  rx = 0,
) {
  let o = new T.Object3D()
  o.position.set(x, y, z)
  o.scale.set(w, h, d)
  o.rotation.set(rx, a, rz)
  o.updateMatrix()
  items.push([o.matrix, new T.Color(c)])
}
function sign(x, y, z, w, h, kind, rot = 0, flat = false) {
  let el = document.createElement('canvas')
  el.width = 1024
  el.height = Math.round((1024 * h) / w)
  let g = el.getContext('2d')!,
    H = el.height
  g.scale(1, H / 512)
  if (kind === 'art') {
    g.fillStyle = '#353549'
    g.fillRect(0, 0, 1024, 512)
    for (let j = 0; j < 3; j++) {
      g.save()
      g.translate(j * 340 - 65, 0)
      g.fillStyle = [coral, paper, mint][j]
      g.fill(
        new Path2D(
          'M0 462 L172 134 120 140 295 32 218 178 428 67 280 319 420 249 236 473 258 386 129 448 297 205 92 350 134 265 Z',
        ),
      )
      g.restore()
    }
  } else if (kind === 'court') {
    g.lineWidth = 15
    g.strokeStyle = '#f7c266'
    g.beginPath()
    g.arc(512, 256, 220, 0, 7)
    g.stroke()
    g.fillStyle = paper
    for (let i = -1; i < 2; i++) {
      g.save()
      g.translate(512, 240 + i * 48)
      g.fill(new Path2D('M-110 28 L0 -22 110 28 110 57 0 7 -110 57 Z'))
      g.restore()
    }
  } else {
    g.fillStyle = ink
    g.fillRect(0, 0, 1024, 512)
    g.fillStyle = kind === '02' ? coral : mint
    g.fillRect(0, 0, 34, 512)
    g.font = '900 italic 390px Arial'
    g.fillText(kind, 68, 392, 530)
    for (let i = 0; i < 3; i++) {
      g.save()
      g.translate(600 + i * 121, 100)
      g.fill(new Path2D('M0 0 L80 0 180 155 80 310 0 310 100 155 Z'))
      g.restore()
    }
  }
  const map = new T.CanvasTexture(el)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  let m = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  )
  m.position.set(x, y, z)
  m.rotation.y = rot
  if (flat) m.rotation.x = -Math.PI / 2
  target.add(m)
}
const signalGroup = new T.Group()
scene.add(signalGroup)
target = signalGroup
// stepped skyline and window banks
for (let k = 0; k < 3; k++)
  for (let i = -12; i < 13; i++) {
    let x = i * 5 + rand() * 3,
      z = -38 - k * 13 - rand() * 5,
      h = 6 + rand() * (14 + k * 6),
      w = 3 + rand() * 4
    box(x, h / 2 - 2, z, w, h, 5, ['#42405a', '#53506b', '#343950'][(i * i) % 3])
    box(x, h - 1.6, z, w * 0.65, 0.9, 3, ink)
    box(x + 0.6, h, z, 0.15, 4, 0.15, ink)
    for (let j = 0; j < 16; j++)
      box(
        x + ((j % 4) - 1.5) * w * 0.2,
        h - 3 - Math.floor(j / 4) * 1.4,
        z + 2.53,
        w * 0.11,
        0.65,
        0.09,
        rand() < 0.27 ? mint : rand() < 0.38 ? '#ffac75' : ink,
      )
  }
for (let i = -Math.ceil(bounds.x/2); i <= Math.ceil(bounds.x/2); i++)
  for (let j = -Math.ceil(bounds.z/2); j <= Math.ceil(bounds.z/2); j++)
    box(
      i * 2,
      -0.17,
      j * 2,
      1.988,
      0.34,
      1.988,
      (i < -4
        ? ['#637277', '#67777a', '#657275']
        : i > 4
          ? ['#897777', '#867579', '#827479']
          : ['#81808b', '#87818a', '#817d86'])[Math.floor(rand() * 3)],
    )
sign(0, 0.014, 1, 10, 10, 'court', 0, true)
for (let s of [-1, 1]) {
  for (let i = -6; i < 8; i++) box(s * 5, 0.008, i * 2, 0.105, 0.01, 1.93, '#fac680')
}
// transit viaduct
for (let x of [-13, -6, 6, 13]) {
  box(x, 3.1, -10, 1.45, 6.2, 2, '#504d60')
  box(x, 5.5, -10, 2.4, 1, 2.3, ink)
  box(x, 5.96, -10, 3.6, 0.45, 2.5, '#777381')
  for (let i = 0; i < 4; i++) box(x - 0.4 + i * 0.26, 2.7, -8.97, 0.09, 4, 0.1, ink)
}
box(0, 6.4, -10, 48, 0.95, 3.2, ink)
for (let i = -9; i <= 9; i++) {
  box(i * 2.6, 6.5, -8.36, 2.56, 0.6, 0.12, '#686576')
  box(i * 2.6, 6.17, -8.28, 2.55, 0.065, 0.15, coral)
}
for (let i = -2; i < 3; i++) {
  const x = i * 7.4 + 1
  box(x, 8.36, -10, 7.22, 2.42, 2.24, '#332f46')
  box(x, 9.61, -10, 6.8, 0.2, 2, '#777182')
  box(x, 7.68, -8.85, 7.2, 0.32, 0.1, coral)
  for (let j = -3; j <= 3; j++) box(x + j * 0.94, 8.74, -8.84, 0.72, 1.01, 0.13, j % 3 ? mint : '#a5efe0')
  for (let j of [-1, 1]) {
    box(x + j * 2.6, 7.04, -10, 1.1, 0.36, 1.9, ink)
    box(x + j * 3.52, 8.36, -8.85, 0.09, 2.3, 0.12, ink)
  }
}
for (let x of [-12, -3, 9, 16]) {
  box(x, 9.2, -8.5, 0.14, 5, 0.17, ink)
  box(x, 11.6, -9.4, 0.2, 0.16, 2.5, ink)
}
box(0, 11.38, -9, 50, 0.045, 0.05, ink)
box(0, 11.05, -9, 50, 0.04, 0.05, ink)
box(-5, 2.35, -4, 5, 4.7, 4, '#504f62')
box(-5, 4.7, -4, 5.32, 0.22, 4.3, ink)
sign(-5, 2.48, -1.98, 4.95, 3.9, 'art')
box(-5, 4.54, -1.92, 5, 0.08, 0.12, coral)
for (let j = 0; j < 3; j++) {
  box(-5.9 + j, 5.24, -4, 0.88, 1, 0.96, '#827987')
  for (let i = 0; i < 4; i++) box(-5.9 + j, 5 + i * 0.14, -3.5, 0.68, 0.08, 0.04, ink)
}
sign(0, 5.68, -8.12, 3.5, 1.4, '02')
box(0, 5.7, -8.35, 3.7, 1.6, 0.35, ink)

for (let i = 0; i < 24; i++) {
  let h = (i + 1) * 0.125
  box(5.55, h / 2, 5 - i * 0.45, 3.1, h, 0.45, '#85808b')
  box(7.06, h / 2 + 0.15, 5 - i * 0.45, 0.21, h + 0.3, 0.45, ink)
  box(4.07, h + 0.009, 5 - i * 0.45, 0.15, 0.018, 0.45, gold)
}
box(5.55, 1.5, -7, 3.1, 3, 3, '#535368')
sign(6, 4.55, -8.91, 2.25, 1.1, '03')
for (let [x, z] of [
  [-5.6, 5],
  [2.7, -4],
  [-6, 1],
  [7, 8],
  [-3, -10],
]) {
  box(x, 0.78, z, 2, 1.56, 1.75, ink)
  box(x, 0.78, z, 2.06, 1.38, 1.8, '#948995')
  box(x, 1.57, z, 2.09, 0.1, 1.88, '#aea0a0')
  for (let i = 0; i < 6; i++) box(x, 0.45 + i * 0.13, z + 0.91, 1.47, 0.08, 0.04, ink)
  for (let a of [-1, 1]) box(x + a * 0.91, 1.17, z + 0.92, 0.14, 0.61, 0.06, gold)
}

// Yellow edges and forward chevrons read from the court at running speed.
for (const [i, b] of ventBank.entries()) {
  box(b.x, b.top / 2, b.z, b.w, b.top, b.d, i % 2 ? '#68616b' : '#716a72')
  for (const side of [-1, 1]) {
    box(b.x + side * 0.78, b.top + 0.008, b.z, 0.07, 0.012, b.d, gold)
    if (i % 3 === 1) box(b.x + side * 0.17, b.top + 0.016, b.z, 0.4, 0.016, 0.074, gold, -side * 0.4)
  }
}
for (const side of [-1, 1]) box(2.7 + side * 0.19, 1.643, -4.39, 0.49, 0.02, 0.1, gold, -side * 0.4)
// The crossing links the stair landing to the mural roof above the central lane.
box(1.25, 2.86, -6.75, 6.0, 0.28, 1.65, '#575768')
box(1.25, 3.012, -7.5, 6, 0.024, 0.1, gold)
for (let k = 0; k < 10; k++) {
  let x = -1.84 - k * 0.24,
    h = 3.17 + k * 0.17
  box(x, h - 0.14, -6.75, 0.245, 0.28, 1.65, '#797783')
}
box(-4.74, 4.56, -6.74, 1.75, 0.28, 2.0, '#696575')
// Sector architecture uses the collision masses as its construction drawings.
for (const b of structures) {
  const { kind, x, z, w, d, base, top } = b,
    h = top - base,
    mid = base + h / 2
  const coat = {
    dynamo: '#35565d',
    freight: '#77535d',
    signal: '#77627c',
    deck: '#565465',
    pier: '#645d70',
    container: '#a75b55',
    wall: '#837582',
  }[kind]
  const trim = kind === 'dynamo' ? mint : kind === 'container' || kind === 'freight' ? coral : gold
  box(x, mid, z, w, h, d, coat)
  box(x, top - 0.08, z, w + 0.045, 0.15, d + 0.045, kind === 'wall' ? '#c5a6a4' : '#cab1a4')
  if (kind === 'deck') {
    for (const side of [-1, 1]) {
      box(x, mid, z + side * d * 0.5, w, 0.16, 0.055, ink)
      box(x, top + 0.009, z + side * (d * 0.5 - 0.1), w - 0.1, 0.015, 0.075, gold)
    }
    for (let i = -w * 0.5 + 0.35; i < w * 0.5 - 0.15; i += 1.5)
      box(x + i, mid, z + d * 0.5 + 0.032, 0.14, h, 0.06, '#d9aa88')
  } else if (kind === 'wall') {
    const across = w > d,
      length = Math.max(w, d)
    for (let i = -length / 2 + 0.5; i < length / 2; i += 4) {
      box(
        x + (across ? i : 0),
        mid,
        z + (across ? 0 : i),
        across ? 0.34 : w + 0.13,
        h,
        across ? d + 0.13 : 0.34,
        '#615568',
      )
    }
    box(x, top - 0.45, z, w + 0.08, 0.13, d + 0.08, ink)
  } else if (kind === 'container') {
    for (let k = -w / 2 + 0.15; k < w / 2; k += 0.46) box(x + k, mid, z, 0.07, h - 0.24, d + 0.09, '#855054')
    for (let k = -d / 2 + 0.15; k < d / 2; k += 0.46) box(x, mid, z + k, w + 0.09, h - 0.24, 0.07, '#95575a')
    for (const side of [-1, 1]) box(x + side * (w * 0.5 - 0.17), mid, z, 0.17, h, d + 0.11, '#c99b86')
    box(x - w * 0.2, top - 0.51, z + d * 0.5 + 0.06, 0.62, 0.35, 0.045, paper)
  } else {
    box(x, base + 0.15, z, w + 0.06, 0.3, d + 0.06, '#373544')
    box(x, top - 0.75, z, w + 0.06, 0.16, d + 0.06, trim)
    for (let k = -w / 2 + 0.29; k < w / 2 - 0.15; k += 1.1) {
      box(x + k, mid, z + d * 0.5 + 0.02, 0.075, Math.max(0.4, h - 0.75), 0.04, '#514559')
    }
    if (kind !== 'pier')
      for (const side of [-1, 1]) {
        box(x + side * (w * 0.5 - 0.15), mid, z, 0.2, h, d + 0.065, '#4c4556')
      }
  }
}

// Pedestrian cut-through under the south balcony and its accessible approach.
for (const [i, b] of exchangeSteps.entries()) {
  box(b.x, b.top / 2, b.z, b.w, b.top, b.d, i % 2 ? '#8b7e85' : '#83797e')
  box(b.x + 0.98, b.top + 0.012, b.z, 0.1, 0.02, b.d, gold)
}
for (const step of [...signalSteps, ...cargoSteps]) {
  const { x, z, top, w, d } = step
  box(x, top / 2, z, w, top, d, '#665d70')
  if (w > d) box(x + w * 0.40, top + 0.012, z, 0.10, 0.02, d, mint)
  else box(x, top + 0.012, z - d * 0.40, w, 0.02, 0.10, coral)
}
for (let i = 0; i < 9; i++) {
  const x = -5.8 + i * 1.36
  box(x, 3.32, 16.7, 0.19, 0.09, 3.1, ink)
  box(x, 3.26, 16.7, 0.1, 0.035, 0.86, '#ffce93')
}
// Lattice steel, hoist trolley and reeved cable above the freight lane.
for (let k = 0; k < 9; k++) {
  const x = 8.75 + k * 1.32
  box(x, 8.98, 11.9, 1.73, 0.12, 0.18, '#e6aa78', 0, k % 2 ? 0.55 : -0.55)
  for (const z of [11.38, 12.42]) box(x, 9.45, z, 1.38, 0.17, 0.16, '#b87f63')
}
box(15, 8.78, 11.9, 1.34, 0.58, 1.55, ink)
box(15, 6.18, 11.9, 0.08, 4.38, 0.08, '#534650')
box(15, 3.96, 11.9, 0.68, 0.21, 0.45, '#d5a572')
// World ground and lower stories ground the distant skyline beyond the playable walls.
box(0, -4.0, 0, 195, 0.8, 195, '#675e71')
for (const s of [-1, 1])
  for (let k = -3; k <= 3; k++) {
    box(k * 7, -0.93, s * 31, 5.8, 4.3, 4, '#7c6b78')
    box(s * 25.5, -0.93, k * 7, 4, 4.3, 5.8, '#71616f')
  }
// West generator. Its circular silhouette can be read from the opposite yard.
const rotor = new T.Group()
rotor.position.set(-11.2, 4.05, -10.64)
target.add(rotor)
function wheel(parent: T.Object3D, geometry: T.BufferGeometry, color: string, z: number) {
  const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ color }))
  mesh.position.z = z
  parent.add(mesh)
  return mesh
}
wheel(rotor, new T.CircleGeometry(3.28, 32), ink, 0)
wheel(rotor, new T.RingGeometry(2.98, 3.18, 32), '#d29270', 0.02)
wheel(rotor, new T.RingGeometry(2.76, 2.87, 32), mint, 0.03)
const blades = new T.Group()
rotor.add(blades)
for (let n = 0; n < 9; n++) {
  const a = (n * Math.PI * 2) / 9,
    blade = wheel(blades, new T.CircleGeometry(1, 5), '#749899', 0.045)
  blade.scale.set(0.43, 1.09, 1)
  blade.position.x = Math.sin(a) * 1.65
  blade.position.y = Math.cos(a) * 1.65
  blade.rotation.z = -a - 0.39
}
wheel(rotor, new T.CircleGeometry(0.72, 12), '#c0ad93', 0.06)
wheel(rotor, new T.CircleGeometry(0.41, 12), '#43565c', 0.075)
for (let n = 0; n < 3; n++) {
  box(-18.8, 8, -4 + n * 3, 0.83, 2.7, 1.0, '#414051')
  box(-18.8, 9.42, -4 + n * 3, 0.95, 0.29, 1.14, '#ac836e')
}
function fascia(
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  title: string,
  code: string,
  color: string,
  rot = 0,
) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 224
  const g = canvas.getContext('2d')!
  g.fillStyle = ink
  g.fillRect(0, 0, 1024, 224)
  g.fillStyle = color
  g.fillRect(0, 0, 158, 224)
  g.fillStyle = ink
  g.font = 'bold 98px monospace'
  g.fillText(code, 18, 145, 129)
  g.fillStyle = paper
  g.font = 'italic 900 114px Arial'
  g.fillText(title, 190, 147, 805)
  g.fillStyle = color
  g.fillRect(190, 173, 770, 7)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const face = new T.Mesh(new T.PlaneGeometry(width, height), new T.MeshBasicMaterial({ map }))
  face.position.set(x, y, z)
  face.rotation.y = rot
  target.add(face)
}
fascia(-11.55, 4.52, -10.72, 3.8, 0.70, 'SIGNAL CUT', '04', mint)
fascia(-11.55, 4.52, -13.08, 3.8, 0.70, 'DYNAMO', '01', mint, Math.PI)
fascia(-0.5, 3.45, 18.35, 4.0, 0.4, 'BALCONY', '05', gold)
fascia(14.05, 8.17, 12.54, 5.5, 0.58, 'FREIGHT', '03', coral)
fascia(-11.2, 7.2, -10.72, 7.7, 1.05, 'DYNAMO', '01', mint)
fascia(17.05, 4.15, 3.2, 7.6, 1.25, 'FREIGHT', '03', coral, -Math.PI / 2)
fascia(0, 2.85, -14.46, 9.5, 1.35, 'SIGNAL WORKS', '04', gold)
fascia(0, 2.8, -17.74, 9.5, 1.35, 'NORTH LINE', '04', gold, Math.PI)
fascia(-4.9, 2.46, 18.84, 3.83, 0.83, 'EXCHANGE', '05', gold)
fascia(0, 3.2, (bounds.z-.06), 12, 1.9, 'SOUTH EXCHANGE', '05', gold, Math.PI)
fascia(0, 3.0, -(bounds.z-.06), 13, 2.0, 'NORTH SIGNAL', '04', gold)
fascia(-(bounds.x-.05), 2.3, 12, 9, 1.55, 'TURBINE HALL', '01', mint, Math.PI / 2)
fascia((bounds.x-.05), 2.3, 16, 9, 1.55, 'CARGO LOOP', '03', coral, -Math.PI / 2)

// Cast shadows are printed once onto the concrete. Movers retain their contact discs.
// They fall away from the same light the fighters are shaded by, (.40, .80, .50): per metre of height, half a
// metre toward -x and 0.625 m toward -z (owner decision, Dec 10; they used to fall the other way).
const SHADOW = [-0.40 / 0.80, -0.50 / 0.80]
/** Adds the shadow of a box (footprint x,z,w,d; height top) to the current path: the convex hull of its footprint
 * and the footprint moved along the light. */
function castShadow(g: CanvasRenderingContext2D, x: number, z: number, w: number, d: number, top: number) {
  const dx = top * SHADOW[0], dz = top * SHADOW[1], pts: [number, number][] = []
  for (const [ox, oz] of [[0, 0], [dx, dz]]) pts.push([x + ox, z + oz], [x + w + ox, z + oz], [x + w + ox, z + d + oz], [x + ox, z + d + oz])
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: [number, number][]) => { const h: [number, number][] = []; for (const p of list) { while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p) } h.pop(); return h }
  const hull = [...half(pts), ...half([...pts].reverse())]
  g.moveTo(hull[0][0], hull[0][1])
  for (const p of hull.slice(1)) g.lineTo(p[0], p[1])
  g.closePath()
}
const shadowCanvas = document.createElement('canvas')
shadowCanvas.width = 40*bounds.x
shadowCanvas.height = 40*bounds.z
const sc = shadowCanvas.getContext('2d')!
sc.scale(20, 20)
sc.translate(bounds.x, bounds.z)
sc.beginPath()
for (const b of solids) {
  if (b.top < 0.5 || b.top - b.base < 0.15) continue
  castShadow(sc, b.x - b.w / 2, b.z - b.d / 2, b.w, b.d, b.top)
}
sc.fillStyle = 'rgba(34,30,61,.34)'
sc.fill()
const shadeMap = new T.CanvasTexture(shadowCanvas)
shadeMap.colorSpace = T.SRGBColorSpace
const shadowSheet = new T.Mesh(
  new T.PlaneGeometry(2*bounds.x, 2*bounds.z),
  new T.MeshBasicMaterial({ map: shadeMap, transparent: true, depthWrite: false }),
)
shadowSheet.rotation.x = -Math.PI / 2
shadowSheet.position.y = 0.006
shadowSheet.renderOrder = -2
target.add(shadowSheet)
for (const p of pads) {
  const c = p.x < 0 ? mint : coral,
    sign = Math.sign(p.vz)
  box(p.x, 0.036, p.z, 2.25, 0.065, 2.65, ink)
  box(p.x, 0.08, p.z, 1.94, 0.03, 2.35, '#485561')
  for (const side of [-1, 1]) {
    box(p.x + side * 1.04, 0.094, p.z, 0.1, 0.045, 2.6, c)
    for (let j = -1; j <= 1; j++)
      box(p.x + side * 0.21, 0.111, p.z + j * 0.53, 0.56, 0.035, 0.105, paper, side * sign * 0.52)
  }
  for (let i = 0; i < 4; i++) box(p.x, 0.018, p.z - sign * (2 + i * 0.53), 1.7 - i * 0.2, 0.02, 0.09, c)
}
for (const x of [11, 11.32, 18.9, 19.22]) box(x, 0.015, 8, 0.062, 0.026, 32, '#c29b87')
for (let z = -24; z <= 24; z += 3)
  for (const x of [-19.7, 19.7]) {
    box(x, 0.022, z, 0.54, 0.035, 0.77, '#48434e')
    for (let k = -1; k <= 1; k++) box(x, 0.047, z + k * 0.2, 0.42, 0.015, 0.055, '#a08e91')
  }
// A continuous dusk horizon keeps the four compass directions visually anchored.
const sky = new T.Mesh(
  new T.SphereGeometry(115, 40, 20),
  new T.ShaderMaterial({
    uniforms: { low: { value: new T.Color(0.96, 0.46, 0.27) }, high: { value: new T.Color(0.19, 0.2, 0.39) }, glow: { value: 1 } },
    side: T.BackSide,
    depthWrite: false,
    vertexShader:
      'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 low;uniform vec3 high;uniform float glow;varying vec3 ray;void main(){
    vec3 d=normalize(ray);float t=smoothstep(-.035,.64,d.y);
    vec3 col=mix(low,high,t);
    float sun=distance(d,normalize(vec3(-.49,.23,-.84)));
    col+=glow*vec3(.52,.42,.21)*(1.-smoothstep(.050,.054,sun));
    col+=glow*vec3(.16,.058,.017)*exp(-sun*5.);
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
  }`,
  }),
)
sky.renderOrder = -10
scene.add(sky)
target = signalGroup
for (let side = 0; side < 4; side++) {
  for (let i = -5; i <= 5; i++) {
    const along = i * 7.4 + rand() * 2,
      away = 34 + rand() * 7,
      h = 6 + rand() * 13,
      w = 4 + rand() * 3
    const x = side < 2 ? along : side === 2 ? -away : away,
      z = side < 2 ? (side === 0 ? -away : away) : along
    box(x, h * 0.5, z, w, h, 5.4, '#675c71')
    box(x, h + 0.48, z, w * 0.7, 0.95, 4, '#574e66')
    for (let q = 0; q < 4; q++)
      for (let row = 0; row < 3; row++) {
        const window = (q + row + i) % 4 === 0 ? '#dbad83' : '#63566a'
        if (side < 2)
          box(
            x + (q - 1.5) * w * 0.2,
            h - 2 - row * 1.4,
            z + (side === 0 ? 2.72 : -2.72),
            w * 0.12,
            0.6,
            0.06,
            window,
          )
        else
          box(
            x + (side === 2 ? 1 : -1) * w * 0.506,
            h - 2 - row * 1.4,
            z + (q - 1.5) * 1.12,
            0.07,
            0.6,
            0.77,
            window,
          )
      }
  }
}
/** Bakes the boxes drawn since the last flush into one instanced mesh in the current group. */
function flush() {
  const batch = new T.InstancedMesh(cube, new T.MeshBasicMaterial({ vertexColors: true }), items.length)
  items.forEach(([m, c], i) => {
    batch.setMatrixAt(i, m)
    batch.setColorAt(i, c)
  })
  target.add(batch)
  items = []
}
flush()
scene.background = new T.Color('#ffae8b')
/** Sky colours are the shader's own values (linear), as [r, g, b]. */
const signalLook = { low: [0.96, 0.46, 0.27], high: [0.19, 0.2, 0.39], glow: 1, fog: 0xc19a9b, density: 0.014, background: '#ffae8b' }

/** Paints the cast shadows of a map's solids onto its ground once. */
function shadows(list: { x: number; z: number; w: number; d: number; top: number; base: number }[], b: { x: number; z: number }) {
  const canvas = document.createElement('canvas')
  canvas.width = 40 * b.x
  canvas.height = 40 * b.z
  const g = canvas.getContext('2d')!
  g.scale(20, 20)
  g.translate(b.x, b.z)
  g.beginPath()
  for (const s of list) {
    if (s.top < 0.5 || s.top - s.base < 0.15 || s.base > 4) continue
    castShadow(g, s.x - s.w / 2, s.z - s.d / 2, s.w, s.d, s.top)
  }
  g.fillStyle = 'rgba(34,30,61,.34)'
  g.fill()
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const sheet = new T.Mesh(new T.PlaneGeometry(2 * b.x, 2 * b.z), new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }))
  sheet.rotation.x = -Math.PI / 2
  sheet.position.y = 0.006
  sheet.renderOrder = -2
  target.add(sheet)
}
type Look = typeof signalLook
/** Sets the sky, fog and clear colour for a map. */
function look(l: Look) {
  const m = sky.material as T.ShaderMaterial
  ;(m.uniforms.low.value as T.Color).setRGB(l.low[0], l.low[1], l.low[2], T.LinearSRGBColorSpace)
  ;(m.uniforms.high.value as T.Color).setRGB(l.high[0], l.high[1], l.high[2], T.LinearSRGBColorSpace)
  m.uniforms.glow.value = l.glow
  ;(scene.fog as T.FogExp2).color.set(l.fog)
  ;(scene.fog as T.FogExp2).density = l.density
  ;(scene.background as T.Color).set(l.background)
  // Fighters' rim light takes the horizon glow, lifted toward white.
  celRim.value.set(l.low[0] * 0.65 + 0.35, l.low[1] * 0.65 + 0.35, l.low[2] * 0.65 + 0.35, celRim.value.w)
}
/** Drawing tools for the other maps' art (src/art/strike/arenas.ts). */
export const kit = {
  box, sign, fascia, flush, shadows, look, rand, signalGroup, signalLook,
  colors: { ink, coral, mint, gold, paper },
  begin(group: T.Object3D) {
    target = group
    items = []
  },
}
export function updateTurbine(time: number) {
  blades.rotation.z = time * 0.53
}
export { scene, camera, renderer }
