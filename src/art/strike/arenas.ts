import * as T from 'three'
import { scene, kit } from './court'
import type { MapDef } from '../../maps/types'
import type { Mass } from '../../maps/build'
import type { Match } from '../../sim'

// Art for the maps after Signal Works. Each map is built the first time it is shown, from the same masses
// that stop the fighters, then dressed with its set pieces. Signal Works keeps its own hand-built art (court.ts).
const { box, fascia, sign, flush, shadows, look, rand } = kit
const { ink, coral, mint, gold, paper } = kit.colors
type Look = typeof kit.signalLook
type Arena = { group: T.Group; look: Look; update?: (match: Match | undefined, time: number) => void }
const arenas = new Map<string, Arena>()
let shown = 'signal-works'

const basic = (color: string, opacity = 1) =>
  new T.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 })
function solid(group: T.Object3D, w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, opacity = 1) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), basic(color, opacity))
  m.position.set(x, y, z)
  group.add(m)
  return m
}

/** Tiles the playable ground and lays a plain apron out to the horizon. */
function ground(b: { x: number; z: number }, tiles: string[], apron: string, size = 2) {
  for (let i = -Math.ceil(b.x / size); i <= Math.ceil(b.x / size); i++)
    for (let j = -Math.ceil(b.z / size); j <= Math.ceil(b.z / size); j++)
      box(i * size, -0.17, j * size, size - 0.012, 0.34, size - 0.012, tiles[Math.floor(rand() * tiles.length)])
  box(0, -4.0, 0, 195, 0.8, 195, apron)
}
/** A ring of lit towers beyond the walls; `drop` sinks them below the arena to sell height. */
function skyline(b: { x: number; z: number }, colors: string[], lit: string, drop = 0, rings = 2) {
  for (let k = 0; k < rings; k++)
    for (let side = 0; side < 4; side++)
      for (let i = -6; i <= 6; i++) {
        const along = i * 7.2 + rand() * 2,
          away = (side < 2 ? b.z : b.x) + 9 + k * 14 + rand() * 6,
          h = 8 + rand() * (12 + k * 10),
          w = 4 + rand() * 3,
          x = side < 2 ? along : side === 2 ? -away : away,
          z = side < 2 ? (side === 0 ? -away : away) : along,
          base = -drop - 2
        box(x, base + h / 2, z, w, h, w, colors[(i + k + side) % colors.length])
        box(x, base + h + 0.4, z, w * 0.7, 0.8, w * 0.7, ink)
        for (let row = 0; row < 4; row++)
          for (let q = 0; q < 3; q++) {
            if ((q + row + i + k) % 3) continue
            const y = base + h - 1.6 - row * 1.5,
              off = (q - 1) * w * 0.28
            if (side < 2) box(x + off, y, z + (side === 0 ? w / 2 + 0.03 : -w / 2 - 0.03), w * 0.16, 0.6, 0.06, lit)
            else box(x + (side === 2 ? w / 2 + 0.03 : -w / 2 - 0.03), y, z + off, 0.06, 0.6, w * 0.16, lit)
          }
      }
}
/** The default dressing for a mass: a coat, a capping trim and a dark plinth. */
function dress(m: Mass, coat: string, trim: string, cap = '#cab1a4') {
  const h = m.top - m.base,
    mid = m.base + h / 2
  box(m.x, mid, m.z, m.w, h, m.d, coat)
  // The cap stands 1 cm proud of the coat: equal tops fight for the same pixels and strobe.
  box(m.x, m.top - 0.05, m.z, m.w + 0.05, 0.12, m.d + 0.05, cap)
  if (h > 1.4) box(m.x, m.top - 0.5, m.z, m.w + 0.04, 0.1, m.d + 0.04, trim)
  if (m.base < 0.1 && h > 0.6) box(m.x, 0.12, m.z, m.w + 0.05, 0.24, m.d + 0.05, '#373544')
}
function stairsArt(steps: Mass[], coat: string, nose: string) {
  for (const [i, s] of steps.entries()) {
    box(s.x, s.top / 2, s.z, s.w, s.top, s.d, i % 2 ? coat : '#6f6878')
    box(s.x, s.top + 0.01, s.z, s.w * (s.w > s.d ? 1 : 0.94), 0.02, s.d * (s.w > s.d ? 0.94 : 1), nose)
  }
}
function padArt(def: MapDef, color: string) {
  for (const p of def.pads) {
    const sign = Math.sign(p.vz)
    box(p.x, 0.036, p.z, 2.25, 0.065, 2.65, ink)
    box(p.x, 0.08, p.z, 1.94, 0.03, 2.35, '#485561')
    for (const side of [-1, 1]) {
      box(p.x + side * 1.04, 0.094, p.z, 0.1, 0.045, 2.6, color)
      for (let j = -1; j <= 1; j++) box(p.x + side * 0.21, 0.111, p.z + j * 0.53, 0.56, 0.035, 0.105, paper, side * sign * 0.52)
    }
    for (let i = 0; i < 4; i++) box(p.x, 0.018, p.z - sign * (2 + i * 0.53), 1.7 - i * 0.2, 0.02, 0.09, color)
  }
}
const masses = (def: MapDef) => def.solids as Mass[]

// ── Last Train Depot ──────────────────────────────────────────────────────────
function depot(def: MapDef): Arena {
  const group = new T.Group()
  kit.begin(group)
  ground(def.bounds, ['#4a4658', '#4e4a5c', '#47435a'], '#2c2938')
  skyline(def.bounds, ['#2b2a3d', '#34314a', '#25283a'], '#f2a65a')
  // The track bed, sleepers and rails along z = 0.
  box(0, 0.01, 0, 2 * def.bounds.x, 0.02, 4.6, '#3a3640')
  for (let x = -def.bounds.x + 0.4; x < def.bounds.x; x += 0.9) box(x, 0.04, 0, 0.32, 0.05, 2.6, '#5a4a40')
  for (const z of [-0.72, 0.72]) box(0, 0.11, z, 2 * def.bounds.x, 0.12, 0.1, '#b9b4bd')
  const coats: Record<string, [string, string]> = {
    platform: ['#77707e', gold], column: ['#3d4a5a', mint], booth: ['#a75b55', gold], turnstile: ['#9aa0aa', coral],
    deck: ['#565465', gold], pier: ['#645d70', gold], crate: ['#9c6a46', coral], forge: ['#5a3c3c', coral],
    wall: ['#5f6d78', mint], stair: ['#6a6474', gold],
  }
  for (const m of masses(def)) {
    if (m.kind === 'stair') continue
    const [coat, trim] = coats[m.kind] ?? ['#666', gold]
    dress(m, coat, trim, m.kind === 'wall' ? '#8fa0a8' : '#cab1a4')
    if (m.kind === 'platform') {
      // Yellow safety line and tactile strip at the track edge.
      const edge = m.z + (m.z < 0 ? m.d / 2 - 0.18 : -m.d / 2 + 0.18)
      box(m.x, m.top + 0.012, edge, m.w, 0.02, 0.16, gold)
      box(m.x, m.top + 0.012, edge + (m.z < 0 ? -0.32 : 0.32), m.w, 0.015, 0.3, '#d9cdb0')
    } else if (m.kind === 'column') {
      for (const y of [1.6, 3.2, 4.8]) box(m.x, y, m.z, m.w + 0.06, 0.12, m.d + 0.06, mint)
    } else if (m.kind === 'wall') {
      // Subway tile courses.
      const across = m.w > m.d
      for (let y = 0.6; y < m.top; y += 0.6) box(m.x, y, m.z, across ? m.w : m.w + 0.02, 0.03, across ? m.d + 0.02 : m.d, '#8fa0a8')
    } else if (m.kind === 'forge') {
      box(m.x, 1.3, m.z - m.d / 2 - 0.02, 3.2, 1.8, 0.05, '#ff8a3c')
      box(m.x, 1.3, m.z - m.d / 2 - 0.04, 2.4, 1.2, 0.05, '#ffd27a')
      box(m.x + 1.6, m.top + 2.5, m.z + 0.8, 1.6, 5, 1.6, '#4a3434')
      box(m.x + 1.6, m.top + 5.05, m.z + 0.8, 1.8, 0.2, 1.8, coral)
    } else if (m.kind === 'booth') {
      for (let k = 0; k < 9; k++) box(m.x - 2.6 + k * 0.65, 1.3, m.z + m.d / 2 + 0.03, 0.5, 2.2, 0.04, '#c99b86')
    } else if (m.kind === 'crate') {
      for (const side of [-1, 1]) box(m.x + side * (m.w / 2 - 0.12), m.top / 2, m.z, 0.14, m.top, m.d + 0.06, '#c99b86')
    }
  }
  stairsArt(masses(def).filter((m) => m.kind === 'stair'), '#6a6474', gold)
  padArt(def, mint)
  fascia(0, 4.3, -def.bounds.z + 0.06, 13, 2.0, 'LAST TRAIN DEPOT', '06', coral)
  fascia(0, 3.4, def.bounds.z - 0.06, 11, 1.7, 'MAINTENANCE', '06', gold, Math.PI)
  fascia(0, 2.2, -11.48, 5.6, 0.8, 'TICKETS', '06', mint)
  fascia(-def.bounds.x + 0.06, 2.6, 0, 7, 1.3, 'NORTHBOUND', '06', coral, Math.PI / 2)
  fascia(def.bounds.x - 0.06, 2.6, 0, 7, 1.3, 'SOUTHBOUND', '06', coral, -Math.PI / 2)
  sign(-11, 4.0, 13.46, 4, 1.6, '06', Math.PI)
  flush()
  shadows(def.solids, def.bounds)

  // The ghost train: two cars, lit windows and a headlight, plus warning lamps along both platform edges.
  const train = new T.Group()
  for (const [i, x] of [-3.15, 3.15].entries()) {
    solid(train, 6.1, 2.6, 2.7, '#2f3a4c', x, 1.55, 0)
    solid(train, 6.12, 0.35, 2.72, i ? mint : coral, x, 0.55, 0)
    solid(train, 6.0, 0.25, 2.5, '#b9b4bd', x, 2.95, 0)
    for (let k = -2; k <= 2; k++)
      for (const side of [-1, 1]) solid(train, 0.85, 0.7, 0.04, '#9ff6e6', x + k * 1.15, 1.85, side * 1.37, 0.85)
  }
  solid(train, 0.1, 0.5, 1.6, '#fff4c6', 6.3, 1.2, 0)
  const beam = solid(train, 7, 0.02, 2.2, '#fff4c6', 9.8, 0.06, 0, 0.25)
  void beam
  train.visible = false
  group.add(train)
  const lamps: T.Mesh[] = []
  for (const z of [-2.35, 2.35])
    for (let x = -16; x <= 16; x += 4) lamps.push(solid(group, 0.5, 0.08, 0.12, '#ff4b4b', x, 1.04, z))
  return {
    group,
    look: { low: [0.55, 0.25, 0.3], high: [0.06, 0.07, 0.16], glow: 0.4, fog: 0x5b4a63, density: 0.016, background: '#3a3150' },
    update(match, time) {
      const st = match?.mapState
      train.visible = !!st?.active
      if (st?.active) train.position.set(st.x, 0, st.z)
      const on = !!st && (st.warning || st.active) && Math.floor(time * 6) % 2 === 0
      for (const l of lamps) (l.material as T.MeshBasicMaterial).color.set(on ? '#ff4b4b' : '#4a2a30')
    },
  }
}

// ── Monsoon Market ────────────────────────────────────────────────────────────
function market(def: MapDef): Arena {
  const group = new T.Group()
  kit.begin(group)
  ground(def.bounds, ['#5b5a6e', '#55546a', '#605d70'], '#26323b')
  skyline(def.bounds, ['#2c3a46', '#33434f', '#263340'], '#ffc06e')
  const coats: Record<string, [string, string]> = {
    bridge: ['#a3553f', gold], stall: ['#7b5a48', coral], veranda: ['#6d4f45', gold], house: ['#8a5a4a', gold],
    stilt: ['#3f3434', gold], gate: ['#b8493b', gold], tower: ['#5a3b3b', coral], crate: ['#9c6a46', coral],
    wall: ['#4d5a66', mint], stair: ['#6d4f45', gold],
  }
  for (const m of masses(def)) {
    if (m.kind === 'stair') continue
    const [coat, trim] = coats[m.kind] ?? ['#666', gold]
    dress(m, coat, trim)
    if (m.kind === 'stall') {
      // A striped awning above each stall (out of reach, art only) and a counter glow.
      const c = [coral, mint, gold][Math.floor(rand() * 3)]
      for (let k = 0; k < 5; k++) box(m.x - m.w / 2 + 0.22 + k * 0.44, 2.35, m.z, 0.44, 0.06, m.d + 0.5, k % 2 ? paper : c, 0, 0, 0.18)
      for (const sx of [-1, 1]) box(m.x + sx * (m.w / 2 - 0.06), 1.75, m.z, 0.08, 1.1, 0.08, ink)
      box(m.x, m.top + 0.05, m.z, m.w - 0.3, 0.06, m.d - 0.4, '#ffd27a')
    } else if (m.kind === 'house') {
      // Pitched roof and lit windows.
      for (const s of [-1, 1]) box(m.x + s * m.w * 0.27, m.top + 0.7, m.z, m.w * 0.62, 0.18, m.d + 0.6, '#3a2a2e', 0, -s * 0.52)
      for (let k = -1; k <= 1; k++) box(m.x + (m.x < 0 ? 1 : -1) * (m.w / 2 + 0.02), m.base + 1.7, m.z + k * 2, 0.05, 1.0, 1.1, '#ffcf7a')
    } else if (m.kind === 'gate') {
      box(m.x, m.top + 0.35, m.z, m.w + 3, 0.3, m.d + 0.4, ink)
      box(m.x, m.top + 0.75, m.z, m.w + 4.5, 0.25, m.d + 0.7, '#b8493b')
    } else if (m.kind === 'bridge') {
      for (const s of [-1, 1]) box(m.x, m.top + 0.45, m.z + s * (m.d / 2 - 0.08), m.w, 0.9, 0.12, '#7a3a2c')
    }
  }
  stairsArt(masses(def).filter((m) => m.kind === 'stair'), '#6d4f45', gold)
  // The canal bed, its stone banks, and strings of lanterns across it.
  box(0, 0.012, 0, 6, 0.02, 2 * def.bounds.z, '#24525a')
  for (const s of [-1, 1]) box(s * 3.08, 0.08, 0, 0.16, 0.16, 2 * def.bounds.z, '#8a8496')
  for (let z = -18; z <= 18; z += 6) {
    box(0, 3.55, z, 10, 0.02, 0.02, ink)
    for (let k = -4; k <= 4; k++) box(k * 1.1, 3.35, z, 0.32, 0.38, 0.32, k % 2 ? coral : gold)
  }
  padArt(def, mint)
  fascia(0, 3.0, -def.bounds.z + 0.06, 12, 1.9, 'MONSOON MARKET', '07', coral)
  fascia(0, 3.0, def.bounds.z - 0.06, 12, 1.9, 'NIGHT BAZAAR', '07', gold, Math.PI)
  sign(-18, 5.3, -2.48, 3.4, 1.5, 'art')
  flush()
  shadows(def.solids, def.bounds)

  // Floodwater: one sheet per zone, raised to the tide level. Rain falls everywhere.
  const event = def.event?.kind === 'tide' ? def.event : undefined
  const sheets = (event?.zones ?? []).map((r) => {
    const m = new T.Mesh(new T.BoxGeometry(r.w, 1, r.d), basic('#2f8f99', 0.62))
    m.position.set(r.x, 0, r.z)
    m.visible = false
    group.add(m)
    return m
  })
  const drops = 900,
    rain = new Float32Array(drops * 6)
  for (let i = 0; i < drops; i++) {
    const x = (rand() - 0.5) * 60, y = rand() * 16, z = (rand() - 0.5) * 70
    rain.set([x, y, z, x - 0.05, y - 0.55, z + 0.03], i * 6)
  }
  const rainGeo = new T.BufferGeometry()
  rainGeo.setAttribute('position', new T.BufferAttribute(rain, 3))
  const rainLines = new T.LineSegments(rainGeo, new T.LineBasicMaterial({ color: '#a9c7d6', transparent: true, opacity: 0.45 }))
  rainLines.frustumCulled = false
  group.add(rainLines)
  return {
    group,
    look: { low: [0.22, 0.3, 0.35], high: [0.05, 0.08, 0.12], glow: 0.12, fog: 0x3d5560, density: 0.02, background: '#2b3d48' },
    update(match, time) {
      const level = match?.mapState.level ?? 0
      for (const s of sheets) {
        s.visible = level > 0.01
        s.scale.y = Math.max(0.01, level)
        s.position.y = level / 2
      }
      rainLines.position.y = -((time * 14) % 16)
    },
  }
}

// ── Broadcast Peak ────────────────────────────────────────────────────────────
function peak(def: MapDef): Arena {
  const group = new T.Group()
  kit.begin(group)
  ground(def.bounds, ['#5d5a6a', '#615d6e', '#595667'], '#3a3448')
  // The city lies far below the roof.
  skyline(def.bounds, ['#4a4466', '#5a5276', '#3e3a5a'], '#ffc27f', 22, 3)
  box(0, -40, 0, 400, 0.8, 400, '#3a3448')
  const coats: Record<string, [string, string]> = {
    roof: ['#6e6a7c', gold], mast: ['#3b3f52', coral], antenna: ['#c9c4cf', coral], billboard: ['#202636', mint],
    tank: ['#8c7f74', gold], vent: ['#9aa0aa', mint], parapet: ['#7a7486', gold], stair: ['#6e6a7c', gold],
  }
  for (const m of masses(def)) {
    if (m.kind === 'stair' || m.kind === 'antenna') continue
    const [coat, trim] = coats[m.kind] ?? ['#666', gold]
    dress(m, coat, trim)
    if (m.kind === 'billboard') {
      // Hologram faces on both sides.
      const across = m.w > m.d, len = Math.max(m.w, m.d)
      for (const s of [-1, 1])
        sign(m.x + (across ? 0 : s * 0.27), 2.6, m.z + (across ? s * 0.27 : 0), len - 0.3, 3.2, 'art',
          (across ? (s > 0 ? 0 : Math.PI) : s > 0 ? Math.PI / 2 : -Math.PI / 2))
    } else if (m.kind === 'mast') {
      for (const y of [1.2, 2.4, 3.6]) box(m.x, y, m.z, m.w + 0.05, 0.3, m.d + 0.05, y === 2.4 ? paper : coral)
    } else if (m.kind === 'roof') {
      for (let k = -m.w / 2 + 1; k < m.w / 2; k += 2) box(m.x + k, m.top + 0.01, m.z, 0.04, 0.02, m.d - 0.2, '#86809a')
    }
  }
  // The antenna lattice above the mast platform, with an aviation light on top.
  for (let y = 5; y < 16; y += 1.2) {
    box(0, y, 0, 1.6, 0.08, 0.08, '#c9c4cf')
    box(0, y, 0, 0.08, 0.08, 1.6, '#c9c4cf')
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(sx * 0.76, y + 0.6, sz * 0.76, 0.1, 1.2, 0.1, coral)
  }
  box(0, 16.3, 0, 0.5, 0.5, 0.5, '#ff4b4b')
  stairsArt(masses(def).filter((m) => m.kind === 'stair'), '#6e6a7c', gold)
  padArt(def, coral)
  fascia(0, 0.75, -def.bounds.z - 0.02, 10, 0.75, 'BROADCAST PEAK', '08', coral)
  fascia(0, 0.75, def.bounds.z + 0.02, 10, 0.75, 'ON AIR', '08', mint, Math.PI)
  flush()
  shadows(def.solids, def.bounds)

  // Prime Time: a light shaft from the sky and a bright disc where it lands.
  const event = def.event?.kind === 'spotlight' ? def.event : undefined
  const r = event?.radius ?? 3
  const shaft = new T.Mesh(new T.CylinderGeometry(r * 0.35, r, 30, 24, 1, true),
    new T.MeshBasicMaterial({ color: '#fff1b8', transparent: true, opacity: 0.16, depthWrite: false, side: T.DoubleSide, forceSinglePass: true }))
  const disc = new T.Mesh(new T.CircleGeometry(r, 32), new T.MeshBasicMaterial({ color: '#fff1b8', transparent: true, opacity: 0.4, depthWrite: false }))
  disc.rotation.x = -Math.PI / 2
  shaft.visible = disc.visible = false
  group.add(shaft, disc)
  return {
    group,
    look: { low: [0.98, 0.55, 0.4], high: [0.22, 0.16, 0.42], glow: 1.2, fog: 0xc9a0b0, density: 0.007, background: '#f0a088' },
    update(match) {
      const st = match?.mapState
      shaft.visible = disc.visible = !!st?.active
      if (!st?.active) return
      shaft.position.set(st.x, 15, st.z)
      disc.position.set(st.x, 0.03, st.z)
    },
  }
}

const builders: Record<string, (def: MapDef) => Arena> = {
  'last-train-depot': depot,
  'monsoon-market': market,
  'broadcast-peak': peak,
}
/** Shows a map's art (building it the first time) and sets its sky. */
export function showArena(def: MapDef) {
  if (def.id === shown) return
  shown = def.id
  kit.signalGroup.visible = def.id === 'signal-works'
  for (const [id, a] of arenas) a.group.visible = id === def.id
  if (def.id === 'signal-works') return look(kit.signalLook)
  let a = arenas.get(def.id)
  if (!a) {
    a = builders[def.id](def)
    scene.add(a.group)
    arenas.set(def.id, a)
  }
  a.group.visible = true
  look(a.look)
}
/** Moves the shown map's set pieces. */
export function updateArena(match: Match | undefined, time: number) {
  arenas.get(shown)?.update?.(match, time)
}
