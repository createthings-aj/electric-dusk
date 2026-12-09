import { Vector3 as Vec } from 'three'
import { coverFraction, segmentBox } from './level'
import { rules, styles } from './tuning'
import type { Fighter, Match } from './sim'

export type Technique = {
  style: number
  owner: number
  age: number
  yaw: number
  pitch: number
  hand: number
  origin: Vec
  points: Vec[]
  size: number[]
  hits: number[]
  wallContact: boolean
  returned: boolean
  latched: number
  latchTime: number
}
const sat = (x: number) => Math.min(1, Math.max(0, x))
const floorPoint = (p: Vec) => new Vec(p.x, p.y + 0.25, p.z)
function handPosition(f: Fighter, hand: number) {
  const side = 0.24 * hand
  return f.p.clone().add(new Vec(side * Math.cos(f.yaw), f.sliding > 0 ? 0.76 : 1.13, -side * Math.sin(f.yaw)))
}
export function beginTechnique(match: Match, caster: Fighter, style = caster.id, returned = false) {
  if (style === 2 && !caster.ground) return false
  const hand = returned ? caster.handSide : -caster.handSide
  if (!returned) caster.handSide = hand
  const form: Technique = {
    style,
    latched: -1,
    latchTime: 0,
    owner: caster.id,
    yaw: caster.yaw,
    pitch: caster.pitch,
    hand,
    returned,
    wallContact: false,
    age: 0,
    origin: handPosition(caster, hand),
    points: [],
    size: [],
    hits: [0, 0, 0, 0],
  }
  if (style === 2) {
    // Trace the connected walking surface once. A fissure cannot jump a gap or climb a wall.
    let last = caster.p.clone()
    for (let j = 0; j < 10; j++) {
      const z = ((j + 1) * styles[2].quickReach) / 10
      const x = Math.sin(j * 2.4) * 0.18
      const next = new Vec(
        caster.p.x + z * Math.sin(form.yaw) + x * Math.cos(form.yaw),
        0,
        caster.p.z + z * Math.cos(form.yaw) - x * Math.sin(form.yaw),
      )
      // Substeps catch small gaps and allow consecutive stair risers.
      let h = last.y
      let connected = true
      for (let k = 1; k <= 5; k++) {
        const p = last.clone().lerp(next, k / 5)
        const y = match.floor(p.x, p.z, h + 0.24, 0.04)
        if (h - y > 0.46 || !match.los(new Vec(p.x, y + 0.05, p.z), new Vec(p.x, y + 0.48, p.z))) {
          connected = false
          break
        }
        h = y
      }
      next.y = h
      if (!connected || !match.los(floorPoint(last), floorPoint(next))) break
      form.points.push(next)
      last = next
    }
  } else {
    for (let j = 0; j <= 16; j++) form.points.push(form.origin.clone())
  }
  form.size = form.points.map(() => 0)
  match.forms.push(form)
  if (!returned) caster.formTime = styles[style].duration
  return true
}

// The same centerlines, widths and pillar heights drive collision and the voxel rendering.
function shape(m: Match, f: Technique) {
  const s = styles[f.style],
    t = f.age / s.duration,
    a = m.fighters[f.owner]
  if (f.style === 2) {
    for (let j = 0; j < f.points.length; j++) {
      const phase = t - j * 0.057 - 0.035
      f.size[j] = sat(phase / 0.105) * sat((0.45 - phase) / 0.22) * (1.05 + 0.2 * Math.sin(j * 1.8))
    }
    return
  }
  if (f.style !== 0) {
    f.origin.copy(handPosition(a, f.hand))
    f.yaw = a.yaw
    f.pitch = a.pitch
  }
  const sin = Math.sin(f.yaw),
    cos = Math.cos(f.yaw),
    cp = Math.cos(f.pitch),
    sp = Math.sin(f.pitch)
  const last = f.points.length - 1
  let stopped = false
  for (let j = 0; j <= last; j++) {
    const u = j / last,
      q = u * 2 - 1
    let x: number, y: number, z: number, width: number
    if (f.style === 0) {
      const spread = 0.42 + 1.55 * t
      x = q * spread
      y = (0.19 + 0.13 * t) * Math.cos(q * Math.PI) + q * f.hand * 0.23
      z = 0.1 + s.quickReach * t - q * q * Math.min(1.05, t * 3)
      width = (0.12 + 0.22 * (1 - q * q)) * sat(t * 16) * sat((1 - t) * 9)
    } else if (f.style === 1) {
      const reach = Math.sin(Math.PI * Math.min(1, t) * 0.96)
      z = 0.18 + s.quickReach * reach * u
      x = f.hand * (0.78 * Math.sin(u * 6.8 - t * 8) * Math.sin(u * Math.PI) + 0.42 * u * Math.sin(t * 6))
      y = Math.sin(Math.PI * u) * (0.42 + 0.4 * Math.sin(t * 8 + u * 3)) - 0.14 * u
      width = (0.075 + 0.095 * (1 - u) + 0.055 * Math.sin(u * Math.PI)) * sat(t * 17) * sat((1 - t) * 12)
    } else {
      z = 0.16 + s.quickReach * u * sat(t * 4.3) * (0.85 + 0.15 * sat((1 - t) * 7))
      x = Math.sin(u * 7 - t * 12) * 0.07 * u
      y = 0.24 * u * u
      width = (0.12 + u * 0.94) * sat(t * 12) * sat((1 - t) * 6)
    }
    const p = f.points[j]
    p.set(f.origin.x + sin * cp * z + cos * x, f.origin.y + sp * z + y, f.origin.z + cos * cp * z - sin * x)
    if (f.style === 1 && f.latched >= 0) {
      const victim = m.fighters[f.latched]
      const release = sat((f.age - Math.max(f.latchTime, s.duration * 0.62)) / (s.duration * 0.32))
      const hook = sat((u - 0.7) / 0.3)
      const loose = Math.sin(u * Math.PI)
      const chest = victim.p.clone().add(new Vec(0, victim.sliding > 0 ? 0.6 : 1.0, 0))
      p.copy(f.origin).lerp(chest, u * (1 - release))
      const curl =
        (loose * Math.sin(t * 9 - u * 5) * 0.62 + Math.sin(hook * Math.PI) * 0.31) * (1 - release) * f.hand
      p.x += cos * curl
      p.z -= sin * curl
      p.y += loose * (0.3 + 0.2 * Math.sin(t * 8)) + hook * 0.16
      width *= 1 - release
    }
    if (stopped) {
      f.size[j] = 0
      continue
    }
    const start = f.style === 0 || j === 0 ? f.origin : f.points[j - 1]
    const fraction = coverFraction(start, p, m.cover)
    if (fraction <= 1) {
      if (!f.wallContact && (f.style === 0 || f.style === 3) && m.walls.length) {
        const wall = m.walls.find(w => segmentBox(start, p, w) === fraction || w.ramp?.steps.some(s=>segmentBox(start,p,s)===fraction))
        if (wall && wall.owner !== f.owner && fraction < coverFraction(start, p)) {
          f.wallContact = true
          if (f.style === 3) wall.life = Math.max(0, wall.life - 0.72)
          else if (m.fighters[wall.owner].guard > 0) m.counter(m.fighters[wall.owner], a, start.clone().lerp(p, fraction))
        }
      }
      p.lerp(start, 1 - Math.max(0, fraction - 0.012))
      if (f.style === 0) width = 0
      else stopped = true
    }
    f.size[j] = width
  }
}
function touches(f: Technique, target: Fighter) {
  const bottom = target.p.y,
    top = bottom + (target.sliding > 0 ? 1.05 : rules.height)
  for (let j = 0; j < f.points.length; j++) {
    const b = f.points[j],
      size = f.size[j]
    if (size < 0.025) continue
    if (f.style === 2) {
      if (Math.abs(b.y - bottom) < size && Math.hypot(b.x - target.p.x, b.z - target.p.z) < 0.69) return true
      continue
    }
    if (j === 0 || !f.size[j - 1]) continue
    const a = f.points[j - 1],
      dx = b.x - a.x,
      dz = b.z - a.z
    const u = sat(((target.p.x - a.x) * dx + (target.p.z - a.z) * dz) / Math.max(0.000001, dx * dx + dz * dz))
    const h = a.y + (b.y - a.y) * u,
      r = rules.radius + size
    if (
      (a.x + dx * u - target.p.x) ** 2 + (a.z + dz * u - target.p.z) ** 2 < r * r &&
      h + size > bottom &&
      h - size < top
    )
      return true
  }
  return false
}
export function stepTechniques(m: Match, dt: number) {
  // A reflected form is processed next tick, even when the defender acts later in the fighter order.
  for (const f of m.forms.slice()) {
    const owner = m.fighters[f.owner],
      conf = styles[f.style]
    f.age += dt
    if (f.age >= conf.duration) continue
    if (
      (f.style === 1 || f.style === 3) &&
      (owner.hp <= 0 || (owner.cast && owner.cast.age < styles[owner.id].release))
    ) {
      f.age = conf.duration
      continue
    }
    shape(m, f)
    if (f.style === 3 && m.ice.length) {
      m.ice = m.ice.filter(tile => !f.points.some((p,j) => f.size[j] > .05 &&
        p.y - tile.p.y < f.size[j] + .34 && p.y >= tile.p.y - .2 &&
        Math.hypot(p.x - tile.p.x,p.z - tile.p.z) < f.size[j] + .36))
    }
    for (const b of m.fighters) {
      const pulse = f.style === 3 && f.age > conf.duration * 0.53 ? 2 : 1
      if (
        (f.latched >= 0 && b.id !== f.latched) ||
        b.id === f.owner ||
        b.hp <= 0 ||
        b.safe > 0 ||
        f.hits[b.id] >= pulse ||
        !touches(f, b)
      )
        continue
      if (!m.los(f.origin, b.p.clone().add(new Vec(0, 0.76, 0)))) continue
      const incoming = new Vec(Math.sin(f.yaw), 0, Math.cos(f.yaw))
      if (
        !f.returned &&
        f.style !== 2 &&
        b.id === 0 &&
        b.dash <= 0.08 &&
        (b.guard > rules.guardTime - rules.perfect || (f.style === 1 && b.guard > 0)) &&
        incoming.x * Math.sin(b.yaw) + incoming.z * Math.cos(b.yaw) < 0
      ) {
        beginTechnique(m, b, f.style, true)
        if (f.style === 1) m.counter(b, owner)
        else m.emit('block', b.id, owner.id, 'Deflect', b.p)
        f.age = conf.duration
        break
      }
      f.hits[b.id] = pulse
      if (f.style === 1) {
        f.latched = b.id
        f.latchTime = f.age
      }
      let push = incoming.multiplyScalar(f.style === 0 ? 6.2 : f.style === 2 ? 1.4 : 0.4)
      if (f.style === 0) push.y = 1.9
      if (f.style === 1) {
        push = f.origin.clone().sub(b.p)
        push.y = 0
        push.normalize().multiplyScalar(6.8)
      }
      if (f.style === 2) push.y = 5.8
      m.damage(owner, b, conf.basicDamage / (f.style === 3 ? 2 : 1), push, f.style === 1 ? 0.45 : 0, conf.basic, f.style, f.origin)
      if (b.dash <= .08 && m.guardingFrom(b,f.origin) &&
          ((b.id === 1 && f.style === 3) || (b.id === 3 && f.style === 2))) {
        f.age = conf.duration
        break
      }
    }
  }
  m.forms = m.forms.filter((f) => f.age < styles[f.style].duration)
}
