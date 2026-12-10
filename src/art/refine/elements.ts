import * as T from 'three'
import { makeFX as approvedAir } from '../strike/fx'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const clamp = (x) => Math.max(0, Math.min(1, x))
function ease(x) {
  let a = clamp(x)
  return a * a * (3 - 2 * a)
}
function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
}
function sample(path, t, hand = 0) {
  const k = Math.min(path.length - 1, Math.max(0, t * 40)),
    n = Math.floor(k)
  return path[n][hand].clone().lerp(path[Math.min(n + 1, path.length - 1)][hand], k - n)
}
function mesh(g, color, opacity = 1) {
  return new T.Mesh(
    g,
    new T.MeshBasicMaterial({
      color,
      side: T.DoubleSide,
      transparent: opacity < 1,
      // One pass for both sides: two-pass drawing re-resolves the shader twice a frame per object.
      forceSinglePass: true,
      opacity,
      depthWrite: opacity === 1,
      fog: false,
    }),
  )
}
function surface(rows, cols) {
  const g = new T.BufferGeometry(),
    a = new T.Float32BufferAttribute(new Float32Array(rows * cols * 3), 3),
    index = []
  g.setAttribute('position', a)
  a.setUsage(T.DynamicDrawUsage)
  for (let r = 0; r < rows - 1; r++)
    for (let c = 0; c < cols - 1; c++) {
      let n = r * cols + c
      index.push(n, n + cols, n + 1, n + 1, n + cols, n + cols + 1)
    }
  g.setIndex(index)
  return { g, a }
}
function water(path, beat) {
  const root = new T.Group(),
    bands = [],
    trails = [],
    foam = [],
    ice = [],
    drops = [],
    rng = seeded(12),
    anchor = sample(path, beat)
  const colors = ['#137ca3', '#129bb7', '#19bacb', '#51d9df', '#a9f9ef']
  const curl = new T.CatmullRomCurve3([
    V(0, 0, 0),
    V(0.04, -0.055, 0.37),
    V(0.095, 0.1, 0.82),
    V(0.105, 0.44, 0.98),
    V(0.07, 0.64, 0.82),
    V(0.015, 0.66, 0.53),
    V(-0.016, 0.52, 0.38),
  ])
  const spine = Array.from({ length: 181 }, (_, k) => ({
    pos: curl.getPoint(k / 180),
    tan: curl.getTangent(k / 180),
  }))
  for (let j = 0; j < 17; j++) {
    const m = mesh(new T.OctahedronGeometry(1), j % 3 ? '#9af6e8' : '#d1fff2')
    root.add(m)
    foam.push({ m, seed: rng(), side: rng(), size: 0.013 + rng() * 0.024 })
  }
  const facets = ['#26c6d2', '#5fe8e0', '#9cf2e4', '#42dbd7', '#18b9c7', '#158eaa', '#146b93', '#149eaf']
  for (let j = 0; j < facets.length; j++) {
    const s = surface(28, 2),
      m = mesh(s.g, facets[j])
    m.frustumCulled = false
    root.add(m)
    bands.push({ ...s, m })
  }
  for (let hand = 0; hand < 2; hand++) {
    let s = surface(24, 2),
      m = mesh(s.g, hand ? '#7bece5' : '#36cddd', 0.83)
    m.frustumCulled = false
    root.add(m)
    trails.push({ ...s, m })
  }
  const prism = new T.ConeGeometry(1, 1, 5),
    drop = new T.OctahedronGeometry(1)
  for (let j = 0; j < 12; j++) {
    const m = mesh(prism, colors[2 + (j % 3)])
    root.add(m)
    ice.push({
      m,
      x: (rng() - 0.5) * 0.54,
      z: rng() * 0.39,
      h: 0.22 + rng() * 0.42,
      tilt: (rng() - 0.5) * 0.95,
    })
  }
  for (let j = 0; j < 24; j++) {
    const m = mesh(drop, colors[2 + (j % 3)])
    root.add(m)
    drops.push({ m, delay: rng() * 0.18, angle: rng() * 6.28, s: 0.016 + rng() * 0.027 })
  }
  const tip = V(anchor.x + 0.09, 0.08, anchor.z + 1.57)
  return {
    root,
    update(t) {
      const absolute = beat + t
      root.visible = absolute > 0.17 && t < 1.46
      if (!root.visible) return
      trails.forEach(({ a, m }, hand) => {
        const strength = ease((absolute - 0.17) / 0.45) * (1 - ease((t - 0.015) / 0.4))
        m.visible = strength > 0.003
        if (!m.visible) return
        for (let j = 0; j < 24; j++) {
          const u = j / 23,
            p = sample(path, absolute - (1 - u) * 0.38, hand)
          const width = 0.044 * strength * Math.sin(Math.PI * u) ** 0.65
          p.y -= 0.034 + (1 - u) * 0.1
          p.z += 0.045
          a.setXYZ(j * 2, p.x, p.y - width, p.z)
          a.setXYZ(j * 2 + 1, p.x + 0.02 * strength, p.y + width, p.z + 0.008)
        }
        a.needsUpdate = true
      })
      const life = ease((t + 0.08) / 0.24) * (1 - ease((t - 0.59) / 0.38)),
        travel = ease((t + 0.04) / 0.89)
      const unfurl = 0.4 + 0.6 * ease((t + 0.07) / 0.46)
      const shape = (u, b, p) => {
        const e = u * unfurl * 180,
          idx = Math.min(179, Math.floor(e)),
          f = e - idx
        const pos = p.copy(spine[idx].pos).lerp(spine[idx + 1].pos, f),
          tan = spine[idx].tan
        const r =
          (0.012 + 0.15 * Math.sin(Math.PI * u) ** 0.84) *
          (1 - 0.26 * u) *
          (1 + 0.11 * Math.sin(15 * u - t * 13))
        const y = pos.y * (0.76 + travel * 0.59) + 0.06 * Math.sin(5 * u - t * 5) * Math.sin(Math.PI * u),
          z = pos.z * (0.88 + 0.23 * travel)
        return p.set(
          anchor.x + life * (pos.x + Math.sin(b) * r * 1.4),
          anchor.y - (anchor.y - 0.13) * travel + life * (y + Math.cos(b) * r * tan.z),
          anchor.z + travel * 0.94 + life * (z - Math.cos(b) * r * tan.y),
        )
      }
      const q = V()
      foam.forEach(({ m, seed, side, size }) => {
        const u = 0.54 + 0.44 * ((seed + Math.max(0, t) * 0.62) % 1)
        m.visible = life > 0.1
        if (!m.visible) return
        shape(u, 3.6 + side * 2.2, q)
        m.position.copy(q)
        m.position.y += 0.01 + 0.035 * Math.sin(3.14 * u)
        m.position.x -= 0.017
        m.scale.set(size * 0.65, size * 0.42, size * 1.7).multiplyScalar(life)
        m.rotation.x = -1.1 + u * 2
      })
      bands.forEach(({ a, m }, j) => {
        m.visible = life > 0.002
        if (!m.visible) return
        for (let k = 0; k < 28; k++)
          for (let edge = 0; edge < 2; edge++) {
            shape(k / 27, (2 * Math.PI * (j + edge)) / 8, q)
            a.setXYZ(k * 2 + edge, q.x, q.y, q.z)
          }
        a.needsUpdate = true
      })
      ice.forEach(({ m, x, z, h, tilt }, j) => {
        const age = t - 0.73 - (j % 4) * 0.027,
          s = ease(age / 0.16) * (1 - ease((age - 0.26) / 0.26))
        m.visible = s > 0.001
        if (!m.visible) return
        m.scale.set(0.077 * s, h * s, 0.086 * s)
        m.position.copy(tip).add(V(x, h * s * 0.44, z))
        m.rotation.set(0.62 + tilt, tilt * 3, tilt)
      })
      drops.forEach(({ m, angle, s, delay }) => {
        const a = t - 0.48 - delay
        m.visible = a > 0 && a < 0.65
        if (!m.visible) return
        m.position
          .copy(anchor)
          .add(
            V(
              0.15 + Math.cos(angle) * a * 0.76,
              0.33 + (0.14 + Math.sin(angle) * 0.38) * a - 1.8 * a * a,
              0.98 + a * (0.9 + Math.sin(angle) * 0.42),
            ),
          )
        m.scale.setScalar(s * Math.sin((Math.PI * a) / 0.65))
        m.scale.y *= 1.6
      })
    },
  }
}
// Irregular rings give each stone a unique footprint, fractured crown, and thin exposed bedding.
function stone(rng, base, cap) {
  const rings = [],
    n = 6,
    angles = Array.from({ length: n }, (_, i) => ((i + (rng() - 0.5) * 0.33) * 2 * Math.PI) / n),
    radii = angles.map(() => 0.75 + rng() * 0.29),
    tops = angles.map(() => 0.79 + rng() * 0.24)
  for (const [y, r] of [
    [-0.1, 0.77],
    [0.27, 1],
    [0.59, 0.92],
    [0.63, 0.94],
    [1, 0.72],
  ])
    rings.push(
      angles.map((a, k) =>
        V(Math.cos(a) * r * radii[k] + 0.13 * y, y * tops[k], Math.sin(a) * r * radii[k] - 0.2 * y),
      ),
    )
  const pts = [],
    cols = []
  function tri(a, b, c, color, shade) {
    pts.push(...a.toArray(), ...b.toArray(), ...c.toArray())
    const rgb = new T.Color(color).multiplyScalar(shade)
    for (let i = 0; i < 3; i++) cols.push(...rgb.toArray())
  }
  for (let l = 0; l < 4; l++)
    for (let i = 0; i < n; i++) {
      let j = (i + 1) % n,
        shade = 0.72 + 0.22 * Math.cos(angles[i]) + 0.07 * rng(),
        col = l === 2 && i % 3 !== 1 ? '#a99074' : base
      tri(rings[l][i], rings[l][j], rings[l + 1][i], col, shade)
      tri(rings[l][j], rings[l + 1][j], rings[l + 1][i], col, shade * 0.96)
    }
  for (let i = 0; i < n; i++)
    tri(rings[4][i], rings[4][(i + 1) % n], V(0.14, 1.04, -0.14), cap, 0.83 + rng() * 0.2)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(cols, 3))
  return g
}
export function earth(anchor, seed = 79) {
  const root = new T.Group(),
    rng = seeded(seed),
    slabs = [],
    cracks = [],
    chips = [],
    dust = []
  const mat = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false })
  for (let j = 0; j < 18; j++) {
    const main = j < 5,
      rank = main ? j : (j - 5) % 5,
      side = main ? Math.sin(j * 1.8) * 0.075 : (j % 2 ? 1 : -1) * (0.2 + rng() * 0.35),
      z = 0.17 + rank * 0.31 + (main ? 0 : rng() * 0.23),
      h = main ? 0.24 + 0.11 * rank + rng() * 0.17 : 0.09 + rng() * 0.28
    let m = new T.Mesh(
      stone(rng, ['#776659', '#8b7764', '#665d5f', '#91725b'][j % 4], j % 3 ? '#bc9e76' : '#928586'),
      mat,
    )
    root.add(m)
    slabs.push({
      m,
      x: anchor.x + side,
      z: anchor.z + z,
      w: main ? 0.17 + rng() * 0.11 : 0.06 + rng() * 0.075,
      h,
      d: 0.16 + rng() * 0.12,
      yaw: rng() * 2,
      tilt: (rng() - 0.5) * 0.88,
      delay: z * 0.16,
    })
  }
  for (let j = 0; j < 6; j++) {
    let start = anchor.clone()
    start.y = 0.009
    const sign = j % 2 ? 1 : -1
    for (let k = 1; k <= 5; k++) {
      const end = start
        .clone()
        .add(V(sign * (0.01 + rng() * 0.15) * (j < 2 ? 0.49 : 1.55), 0, 0.12 + rng() * 0.21))
      const dir = end.clone().sub(start),
        mid = start.clone().lerp(end, 0.5)
      const m = mesh(new T.BoxGeometry(1, 1, 1), '#42343c')
      root.add(m)
      cracks.push({
        m,
        mid,
        yaw: Math.atan2(dir.x, dir.z),
        w: 0.016 + (5 - k) * 0.008,
        len: dir.length() + 0.018,
        delay: k * 0.022 + j * 0.009,
      })
      start = end
    }
  }
  for (let j = 0; j < 32; j++) {
    const m = new T.Mesh(stone(rng, '#987658', '#bd9972'), mat)
    root.add(m)
    chips.push({
      m,
      delay: 0.06 + rng() * 0.29,
      x: anchor.x + (rng() - 0.5) * 0.5,
      z: anchor.z + 0.24 + rng() * 1.18,
      vx: (rng() - 0.5) * 1.15,
      vy: 1.1 + rng() * 1.8,
      vz: (rng() - 0.25) * 0.83,
      r: 0.026 + rng() * 0.052,
      spin: rng() * 6,
    })
  }
  const cloud = new T.IcosahedronGeometry(1, 0)
  for (let j = 0; j < 15; j++) {
    let m = mesh(cloud, '#bda186', 0.32)
    root.add(m)
    dust.push({
      m,
      delay: rng() * 0.3,
      x: (rng() - 0.5) * 0.62,
      z: 0.12 + rng() * 1.45,
      s: 0.07 + rng() * 0.09,
    })
  }
  return {
    root,
    update(t) {
      root.visible = t >= 0 && t < 1.48
      if (!root.visible) return
      for (const p of cracks) {
        const a = t - p.delay,
          s = ease(a / 0.065) * (1 - ease((a - 0.86) / 0.4))
        p.m.visible = s > 0.001
        p.m.position.copy(p.mid)
        p.m.rotation.y = p.yaw
        p.m.scale.set(p.w * s, 0.006, p.len * s)
      }
      for (const p of slabs) {
        const a = t - p.delay,
          s = ease(a / 0.17) * (1 - ease((a - 0.62) / 0.47))
        p.m.visible = s > 0.001
        p.m.position.set(p.x, -0.005, p.z)
        p.m.scale.set(p.w, p.h * s, p.d)
        p.m.rotation.set(0.14 * s, p.yaw, p.tilt * s)
      }
      for (const p of chips) {
        const a = t - p.delay,
          h = p.vy * a - 3.8 * a * a
        p.m.visible = a > 0 && h > 0
        if (!p.m.visible) continue
        p.m.position.set(p.x + p.vx * a, h + 0.03, p.z + p.vz * a)
        p.m.rotation.set(a * p.spin, p.spin, a * 4)
        p.m.scale.setScalar(p.r)
      }
      for (const p of dust) {
        const a = t - p.delay
        p.m.visible = a > 0 && a < 0.78
        if (!p.m.visible) continue
        p.m.position.set(anchor.x + p.x * (1 + a), 0.06 + a * 0.19, anchor.z + p.z + a * 0.19)
        p.m.scale.setScalar(p.s * (0.5 + a * 1.2))
        p.m.scale.y *= 0.53
        p.m.material.opacity = 0.28 * Math.sin((Math.PI * a) / 0.78)
      }
    },
  }
}
// Bake at 100 Hz so scrubbing and slow playback use the same trajectories.
function fire(path, beat) {
  const root = new T.Group(),
    rng = seeded(37),
    particles = [],
    step = 0.01
  const tongues = []
  for (let j = 0; j < 5; j++) {
    const sheet = surface(19, 2),
      m = mesh(sheet.g, ['#ec4427', '#ff7837', '#ffc448', '#fff0a0', '#ff7532'][j])
    m.frustumCulled = false
    root.add(m)
    tongues.push({ ...sheet, m })
  }
  const hot = new T.ConeGeometry(1, 1, 5),
    core = new T.OctahedronGeometry(1),
    smoke = new T.IcosahedronGeometry(1, 0)
  const up = V(0, 1, 0),
    dir = V(),
    point = V()
  function emit(type, born, volume) {
    const launch = sample(path, beat + born),
      prev = sample(path, beat + born - 0.045),
      handV = launch
        .clone()
        .sub(prev)
        .multiplyScalar(1 / 0.045)
    const swirl = rng() * 6.28,
      heat = rng(),
      spread = type === 'spark' ? 0.44 : 0.28
    launch.add(V((rng() - 0.5) * 0.062, (rng() - 0.5) * 0.052, 0.055))
    const speed = volume * (2.15 + rng() * 1.85),
      velocity = V(speed * 0.2 + (rng() - 0.5) * spread, speed * 0.32 + (rng() - 0.5) * 0.54, speed + 0.19)
    velocity.addScaledVector(handV, 0.22)
    const life =
      type === 'spark' ? 0.38 + rng() * 0.49 : type === 'smoke' ? 0.73 + rng() * 0.53 : 0.26 + rng() * 0.29
    const pos = launch.clone(),
      samples = [pos.clone()]
    for (let k = 1; k <= Math.ceil(life / step); k++) {
      const a = (k * step) / life,
        drag = type === 'spark' ? 1.05 : type === 'smoke' ? 3.15 : 1.65
      const buoyancy = type === 'spark' ? -3.35 : type === 'smoke' ? 3.9 : 2.15
      velocity.x += step * (0.45 + Math.sin(swirl + k * 0.076) * (0.54 + 0.8 * a) - drag * velocity.x)
      velocity.y += step * (buoyancy + 0.34 * Math.sin(swirl + k * 0.091) - drag * velocity.y)
      velocity.z += step * (0.18 + 0.41 * Math.cos(swirl + k * 0.051) - drag * velocity.z)
      pos.addScaledVector(velocity, step)
      samples.push(pos.clone())
    }
    const m = mesh(
      type === 'smoke' ? smoke : type === 'flame' ? hot : core,
      '#ffffff',
      type === 'smoke' ? 0.36 : 1,
    )
    m.renderOrder = type === 'smoke' ? 2 : 0
    root.add(m)
    const radius =
      type === 'smoke'
        ? 0.07 + rng() * 0.07
        : type === 'spark'
          ? 0.012 + rng() * 0.019
          : 0.031 + rng() * 0.055
    particles.push({ m, born, life, samples, radius, heat, swirl, type })
  }
  for (let i = 0; i < 135; i++) {
    const born = -0.14 + rng() * 0.45,
      intensity = ease((born + 0.14) / 0.13) * (1 - 0.65 * ease((born - 0.12) / 0.2))
    emit(i % 6 === 0 ? 'spark' : 'flame', born, intensity)
  }
  for (let i = 0; i < 32; i++) emit('smoke', -0.07 + rng() * 0.48, 0.55 + rng() * 0.55)
  const yellow = new T.Color('#fff1a0'),
    gold = new T.Color('#ffac39'),
    red = new T.Color('#e84323'),
    ash = new T.Color('#4b414a'),
    pale = new T.Color('#afa3ad')
  return {
    root,
    update(t) {
      root.visible = t > -0.15 && t < 1.69
      if (!root.visible) return
      tongues.forEach(({ a, m }, j) => {
        const grow = ease((t + 0.035) / 0.16) * (1 - ease((t - 0.2) / 0.22))
        m.visible = grow > 0.001
        if (!m.visible) return
        const base = sample(path, beat + Math.min(t, 0.15))
        for (let k = 0; k < 19; k++)
          for (let e = 0; e < 2; e++) {
            const u = k / 18,
              along = (j + e) / 5,
              flame = grow * u,
              fray = 0.035 * Math.sin(u * 18 - t * 11 + j * 0.27) * Math.sin(Math.PI * u),
              width = 0.22 * Math.sin(Math.PI * u) ** 0.66 * (1 - 0.52 * u)
            const x = base.x + flame * 0.26,
              y = base.y + flame * (0.45 * u + 0.025) + grow * (along - 0.5) * width + fray,
              z = base.z + 0.045 + flame * 1.12 + grow * (along - 0.5) * width * 0.2
            a.setXYZ(k * 2 + e, x, y, z)
          }
        a.needsUpdate = true
      })
      for (const p of particles) {
        const age = t - p.born,
          u = age / p.life
        p.m.visible = u > 0 && u < 1
        if (!p.m.visible) continue
        const f = age / step,
          k = Math.min(p.samples.length - 2, Math.floor(f)),
          frac = f - k
        point.copy(p.samples[k]).lerp(p.samples[k + 1], frac)
        p.m.position.copy(point)
        dir
          .copy(p.samples[k + 1])
          .sub(p.samples[k])
          .normalize()
        if (p.type === 'smoke') {
          const reveal = ease((u - 0.15) / 0.24)
          p.m.scale.setScalar(p.radius * (0.45 + u * 1.95))
          p.m.scale.x *= 1.16
          p.m.rotation.set(p.swirl + u * 0.7, u * 0.78, p.swirl - u * 0.5)
          p.m.material.color.copy(ash).lerp(pale, u)
          p.m.material.opacity = 0.46 * reveal * (1 - ease((u - 0.58) / 0.42))
        } else {
          const s =
            p.radius * ease(u / 0.12) * (1 - ease((u - 0.58) / 0.42)) * (p.type === 'spark' ? 0.95 : 1)
          p.m.quaternion.setFromUnitVectors(up, dir)
          p.m.scale.set(s, s * (p.type === 'spark' ? 3.6 : 2.4 + p.heat), s)
          const cooling = clamp(u * 0.93 + 0.37 * p.heat)
          p.m.material.color
            .copy(cooling < 0.48 ? yellow : gold)
            .lerp(cooling < 0.48 ? gold : red, cooling < 0.48 ? cooling / 0.48 : (cooling - 0.48) / 0.52)
        }
      }
    },
  }
}
export function makeFX(i, anchor, path, beat) {
  if (i === 0) return approvedAir(0, anchor)
  if (i === 1) return water(path, beat)
  if (i === 2) return earth(anchor)
  return fire(path, beat)
}
