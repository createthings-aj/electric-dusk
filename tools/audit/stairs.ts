// Bunny-hop momentum on stairs, measured in the sim itself (the same code the browser and the server run).
// For every fighter and every stair flight on every map: sprint at the flight from a run-up, in four styles
// (run, bunny hop = jump held, slide then bunny hop, bunny hop down), from many start offsets so the hops land
// on different steps. Reports how often a tick stops the fighter dead on an axis ("blocked") and the speed kept.
//   node tools/audit/stairs.cjs
import { Vector3 } from 'three'
import { Match, empty, type Input } from '../../src/sim'
import { kits, styles, rules } from '../../src/tuning'
import { maps } from '../../src/maps'
import { useMap, solids } from '../../src/level'
import fixture from '../../tests/release-anchors.json'

const anchors = fixture.map(([x, y, z]) => new Vector3(x, y, z))
type Flight = { map: string; x: number; z: number; dx: number; dz: number; top: number; steps: number; pitch: number; runUp: number }
/** Find stair flights: chains of narrow steps (0.3 to 0.5 m deep), each one riser lower than the last. */
function flights(mapId: string): Flight[] {
  const out: Flight[] = []
  const steps = solids.filter((s) => s.base === 0 && s.top <= 4 && Math.min(s.w, s.d) > 0.3 && Math.min(s.w, s.d) < 0.5)
  const lower = (s: (typeof steps)[number]) => steps.find((t) => t !== s && t.top < s.top - 0.05 && t.top > s.top - 0.26 &&
    ((Math.abs(t.z - s.z) < 1e-6 && Math.abs(t.x - s.x) < 0.5) || (Math.abs(t.x - s.x) < 1e-6 && Math.abs(t.z - s.z) < 0.5)))
  const higher = (s: (typeof steps)[number]) => steps.some((t) => lower(t) === s)
  for (const s of steps) {
    if (higher(s) || !lower(s)) continue
    const n1 = lower(s)!
    const pitch = Math.hypot(n1.x - s.x, n1.z - s.z), dx = Math.round((n1.x - s.x) / pitch), dz = Math.round((n1.z - s.z) / pitch)
    let n = 1
    for (let t: (typeof steps)[number] | undefined = n1; t; t = lower(t)) n++
    if (n < 3) continue
    out.push({ map: mapId, x: s.x - dx * pitch / 2, z: s.z - dz * pitch / 2, dx, dz, top: s.top + (s.top - n1.top), steps: n, pitch, runUp: 0 })
  }
  return out
}

type Run = { blocked: number; speedIn: number; speedMin: number; speedOut: number; reached: boolean; ticks: number }
function run(fighter: number, f: Flight, style: 'run' | 'hop' | 'slidehop' | 'hopdown', offset: number, runUpBase = f.runUp): Run {
  const m = new Match(fighter, 1, anchors)
  m.bot = () => empty()
  m.fighters.forEach((a, i) => { if (i !== fighter) { a.p.set(0, 200, 0); a.safe = 99 } })
  const me = m.me
  const down = style === 'hopdown'
  const length = f.steps * f.pitch
  // Up: start on the ground beyond the foot of the flight, facing the landing. Down: start on the landing, facing out.
  const runUp = runUpBase + offset
  const sx = down ? f.x - f.dx * (0.5 + offset) : f.x + f.dx * (length + runUp),
    sz = down ? f.z - f.dz * (0.5 + offset) : f.z + f.dz * (length + runUp)
  me.p.set(sx, down ? f.top : 0, sz)
  me.previousP.copy(me.p)
  me.groundY = me.p.y
  me.ground = true
  me.safe = 0
  const dir = down ? 1 : -1
  me.yaw = Math.atan2(f.dx * dir, f.dz * dir)
  const along = () => ((me.p.x - f.x) * f.dx + (me.p.z - f.z) * f.dz) // distance out from the landing edge
  const r: Run = { blocked: 0, speedIn: 0, speedMin: Infinity, speedOut: 0, reached: false, ticks: 0 }
  let slid = false, inside = false
  for (let t = 0; t < 90 * 6; t++) {
    const c: Input = { ...empty(), z: 1, sprint: true }
    const before = Math.hypot(me.vel.x, me.vel.z)
    if (style !== 'run' && t > 12) c.jump = true
    if (style === 'slidehop' && !slid && t > 8 && before > 5) { c.slide = true; slid = true }
    const a = along()
    const on = a > -0.3 && a < length + 0.3
    if (on && !inside) { inside = true; r.speedIn = before }
    m.tick(c)
    m.events.length = 0
    const after = Math.hypot(me.vel.x, me.vel.z)
    if (inside && on) {
      r.ticks++
      r.speedMin = Math.min(r.speedMin, after)
      // The collision loop zeroes the velocity on the blocked axis: travel along the flight stops in one tick.
      const v = Math.abs(me.vel.x * f.dx + me.vel.z * f.dz)
      if (before > 3 && v < 0.01) r.blocked++
    }
    const done = down ? a > length + 0.6 : a < -0.5
    if (done) { r.reached = true; r.speedOut = after; break }
    if (me.hp <= 0) break
  }
  if (r.speedMin === Infinity) r.speedMin = 0
  return r
}

/** The longest clear run-up (so every style reaches the flight at speed), or 0 when a plain run cannot climb it from any. */
function runUpFor(f: Flight) {
  for (const base of [7, 5.5, 4, 3, 2.2]) if ([0, 0.9, 1.8, 2.53].every((o) => run(0, f, 'run', o, base).reached)) return base
  return 0
}
const rows: string[] = []
const summary: Record<string, { runs: number; blockedRuns: number; blockedTicks: number; keep: number[]; failed: number }> = {}
for (const def of maps) {
  useMap(def)
  const all = flights(def.id)
  for (const f of all) f.runUp = runUpFor(f)
  const fl = all.filter((f) => f.runUp > 0)
  if (fl.length < all.length) rows.push(def.id + ': skipped ' + (all.length - fl.length) + ' flight(s) a plain run could not climb in this test: ' + JSON.stringify(all.filter((f) => !f.runUp).map((f) => [f.x, f.z, f.dx, f.dz])))
  for (const f of fl) for (let fighter = 0; fighter < 4; fighter++) for (const style of ['run', 'hop', 'slidehop', 'hopdown'] as const) {
    const key = style + ' · ' + styles[fighter].name
    const s = (summary[key] ||= { runs: 0, blockedRuns: 0, blockedTicks: 0, keep: [], failed: 0 })
    for (let o = 0; o < 24; o++) {
      const r = run(fighter, f, style, o * 0.11)
      s.runs++
      if (r.blocked) s.blockedRuns++
      s.blockedTicks += r.blocked
      if (!r.reached) s.failed++
      if (r.speedIn > 0.5) s.keep.push(r.speedMin / r.speedIn)
    }
  }
  rows.push(def.id + ': ' + fl.length + ' flights ' + JSON.stringify(fl.map((f) => [+f.x.toFixed(2), +f.z.toFixed(2), f.dx, f.dz, +f.top.toFixed(2), f.steps, 'runUp ' + f.runUp])))
}
console.log(rows.join('\n'))
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN }
console.log('style · fighter'.padEnd(22), 'runs', 'stopped-dead runs', 'stopped ticks', 'speed kept (worst tick / entry): median, worst', 'never reached')
for (const [k, s] of Object.entries(summary))
  console.log(k.padEnd(22), String(s.runs).padStart(4), (String(s.blockedRuns) + ' (' + Math.round(100 * s.blockedRuns / s.runs) + '%)').padStart(12), String(s.blockedTicks).padStart(8), '   ', pct(s.keep, 0.5).toFixed(2), pct(s.keep, 0).toFixed(2), '   ', s.failed)
console.log('kit speeds (walk, sprint, cap):', kits.map((k) => [k.walk, k.sprint, k.cap].join('/')).join('  '), ' step', rules.step.toFixed(4))
