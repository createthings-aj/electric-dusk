import assert from 'node:assert/strict'
import { Mesh, Scene, Vector3 } from 'three'
import { iceLane } from '../src/iceArt'
import { stepTechniques } from '../src/techniques'
import { Match, empty } from '../src/sim'
import { rules, styles, kits } from '../src/tuning'
import { areaName, bounds, pads } from '../src/district'
import { groundWaypoint } from '../src/navigation'
import { segmentBox, spawns, supplies, solids, contains, useMap, signalWorks } from '../src/level'
import { maps } from '../src/maps'
import { MAP_IDS, tally, cleanName, isCode, makeCode } from '../src/net/protocol'
import { encodeMatch, applyMatch, packInput, unpackInput } from '../src/net/snapshot'
import { diff, patch, roundDerived } from '../src/net/delta'
import { InputQueue, PRESS_BUTTONS } from '../src/net/inputQueue'
import { AdaptiveQuality } from '../src/adaptiveQuality'
import { hitKind, guardedPairs } from '../src/hitKind'
import fixture from './release-anchors.json'
import golden from './golden-replay.json'
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'

// Sampled at the approved clip release frames by the live Three.js rig loader.
const anchors = fixture.map(([x, y, z]) => new Vector3(x, y, z))
const vec = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
let passed = 0
function check(name: string, test: () => void) {
  test()
  console.log('PASS', name)
  passed++
}
function setup(style = 0) {
  const m = new Match(style, 1, anchors)
  m.fighters.forEach((a, i) => {
    a.p.set(5, 0, 10 + i)
    a.safe = 0
  })
  m.me.p.set(0, 0, 2)
  m.me.yaw = 0
  return m
}
for (const [id, style] of styles.entries()) {
  check(style.name + ' responds on the next tick and releases its signature within 60 ms', () => {
    const m = setup(id)
    m.bot = () => empty()
    m.me.ground = true
    m.tick({ ...empty(), quick: true })
    assert(m.events.some(e => e.type === 'technique' && e.who === id))
    assert(m.forms.some(form => form.owner === id))
    m.events.length = 0
    m.tick({ ...empty(), signature: true })
    assert(m.events.some(e => e.type === 'cast' && e.who === id))
    let elapsed = rules.step
    while (!m.events.some(e => e.type === 'release' && e.who === id) && elapsed < .060) {
      m.tick(empty())
      elapsed += rules.step
    }
    assert(m.events.some(e => e.type === 'release' && e.who === id))
    assert(elapsed <= .060)
    const bot = m.fighters[(id + 1) % styles.length]
    m.actions(bot, { ...empty(), signature: true })
    assert.equal(bot.cast?.age, 0, 'opponents keep the visible windup')
  })
}
function castAt(id: number, range: number, wall = false) {
  const m = setup(id),
    a = m.me,
    b = m.fighters[(id + 1) % 4]
  b.p.copy(a.p).add(vec(id === 2 ? anchors[id].x : 0, 0, range))
  if (wall) m.walls.push({ x: 0, z: a.p.z + 1.6, w: 3, d: 0.35, top: 2, base: 0, life: 5, owner: b.id })
  m.actions(a, { ...empty(), signature: true })
  for (let n = 0; n < 310; n++) m.castStep(a, rules.step)
  return { m, b }
}
for (const [id, s] of styles.entries()) {
  check(s.move + ' damages once at visible reach and respects cover', () => {
    const far = [4.25, 3.85, 4.57, 3.26][id]
    const { m, b } = castAt(id, far)
    assert.equal(b.hp, b.maxHealth - s.damage * (kits[id].beats === b.id ? rules.advantage : 1))
    assert.equal(m.events.filter((e) => e.type === 'hit' && e.other === b.id).length, 1)
    assert.equal(castAt(id, 7).b.hp, b.maxHealth)
    assert.equal(castAt(id, 3, true).b.hp, b.maxHealth)
    if (id === 1) assert(b.slow > 0)
    if (id === 3) assert.equal(m.hazards.length, 1)
  })
}
check('sprint, directional strafe, slide, jump and chained hops', () => {
  function travel(sprint: boolean) {
    const m = setup()
    m.me.p.set(0, 0, -1)
    for (let i = 0; i < 80; i++) m.tick({ ...empty(), z: 1, sprint })
    return m
  }
  const walk = travel(false),
    run = travel(true)
  assert(run.me.p.z > walk.me.p.z + 1.4)
  assert(Math.abs(run.me.vel.z - kits[0].sprint) < 0.02)
  run.tick({ ...empty(), slide: true })
  assert(run.me.sliding > 0)
  const m = setup()
  m.me.p.set(0, 0, 3)
  m.tick({ ...empty(), jump: true })
  assert(m.me.p.y > 0)
  for (let k = 0; k < 130; k++) m.tick({ ...empty(), jump: true, x: 1 })
  assert(m.events.filter((e) => e.type === 'jump' && e.who === m.player).length >= 2)
  assert(m.me.p.x < -0.1)
})
check('dodge follows input and Air ride steers then dismounts', () => {
  const m = setup()
  m.tick({ ...empty(), x: 1, dodge: true })
  assert(m.me.vel.x < -9)
  assert(m.me.dodgeCD > 0)
  m.tick({ ...empty(), z: 1, mobility: true })
  assert(m.me.ride > 0.8)
  for (let n = 0; n < 25; n++) m.tick({ ...empty(), x: -1 })
  assert(m.me.vel.x > 5)
  for (let n = 0; n < 70; n++) m.tick(empty())
  assert.equal(m.me.ride, 0)
  const n = setup()
  n.tick({ ...empty(), mobility: true })
  n.tick(empty())
  n.tick({ ...empty(), mobility: true })
  assert.equal(n.me.ride, 0)
  assert(n.events.some((event) => event.text === 'Dismount'))
})
check('three-hit combo escalates and repeated control has diminishing returns', () => {
  const m = setup(1),
    a = m.me,
    b = m.fighters[0]
  b.p.copy(a.p).z += 1
  for (let n = 0; n < 3; n++) {
    a.meleeCD = 0
    m.actions(a, { ...empty(), melee: true })
  }
  assert.equal(a.combo, 2)
  assert.equal(b.hp, 42)
  b.cc = 0
  b.vel.set(0, 0, 0)
  m.damage(a, b, 0, vec(2, 0, 0))
  const first = b.vel.x
  m.damage(a, b, 0, vec(2, 0, 0))
  assert(b.vel.x - first < first)
})
check('Air timed guard redirects an incoming fire jet back toward its caster', () => {
  const m = setup(),
    air = m.me,
    foe = m.fighters[3]
  foe.p.copy(air.p).z += 2
  foe.yaw = Math.PI
  m.actions(air, { ...empty(), guard: true })
  m.actions(foe, { ...empty(), quick: true })
  for (let k = 0; k < 80; k++) stepTechniques(m, rules.step)
  assert.equal(air.hp, 100)
  assert.equal(foe.hp, 82)
})
check('Earth wall stops a flame jet and expires', () => {
  const m = setup(2),
    a = m.me,
    b = m.fighters[3]
  b.p.copy(a.p).z += 3
  b.yaw = Math.PI
  m.actions(a, { ...empty(), guard: true })
  assert.equal(m.walls.length, 1)
  for(let i=0;i<12;i++) m.tick(empty())
  m.actions(b, { ...empty(), quick: true })
  for (let k = 0; k < 65; k++) stepTechniques(m, rules.step)
  assert.equal(a.hp, a.maxHealth)
  assert.equal(m.forms.length, 0)
  for (let k = 0; k < Math.ceil(rules.wallLife / rules.step)+1; k++) m.tick(empty())
  assert(!m.walls.some((w) => w.owner === a.id))
})
check('stairs reach the landing and underpass remains traversable', () => {
  const m = setup(),
    a = m.me
  a.p.set(5.55, 0, 6)
  a.yaw = Math.PI
  for (let k = 0; k < 200; k++) m.move(a, { ...empty(), z: 1 }, rules.step)
  assert(a.p.y >= 2.99)
  assert(a.p.z < -5)
  a.p.set(1, 0, -5.2)
  a.vel.set(0, 0, 0)
  for (let k = 0; k < 60; k++) m.move(a, { ...empty(), z: 1 }, rules.step)
  assert(a.p.z < -7.5)
  assert.equal(a.p.y, 0)
  assert.equal(segmentBox(vec(0, 3, 0), vec(0, 4, 0), { x: 0, z: 0, w: 1, d: 1, base: 0, top: 1 }), Infinity)
})
check('pickups, resource gating, knockout, respawn and time limit', () => {
  const m = setup(),
    a = m.me,
    b = m.fighters[2]
  a.hp = 38
  const supply = m.pickups[0]
  a.p.set(supply.x, supply.y, supply.z)
  m.tick(empty())
  assert.equal(a.hp, 73)
  assert(m.pickups[0].wait > 0)
  a.energy = 0
  m.actions(a, { ...empty(), signature: true })
  assert.equal(a.cast, null)
  m.damage(b, a, 120, vec())
  assert.equal(b.score, 1)
  assert(a.dead > 0)
  for (let k = 0; k < 202; k++) m.tick(empty())
  assert(a.hp > 0)
  assert(a.safe > 0)
  m.remaining = rules.step / 2
  m.tick(empty())
  assert(m.ended)
  const before = m.time
  m.tick(empty())
  assert.equal(m.time, before)
})
check('a quick jump tap just before landing fires once', () => {
  const m = setup(),
    a = m.me
  a.p.set(0, 0.22, 4)
  a.ground = false
  a.vel.y = -3
  for (let n = 0; n < 35; n++) m.move(a, { ...empty(), jump: n === 0 }, rules.step)
  assert(a.p.y > 1)
  assert.equal(m.events.filter((e) => e.type === 'jump').length, 1)
})
check('ledge grace permits one late jump and expires on a long drop', () => {
  for (const [wait, expected] of [
    [4, 1],
    [12, 0],
  ]) {
    const m = setup(),
      a = m.me
    a.p.set(2.7, 1.63, -4.7)
    a.yaw = Math.PI
    let walkedOff = false
    for (let n = 0; n < 80; n++) {
      m.move(a, { ...empty(), z: 1 }, rules.step)
      if (!a.ground) {
        walkedOff = true
        break
      }
    }
    assert(walkedOff)
    for (let n = 0; n < wait; n++) m.move(a, empty(), rules.step)
    for (let n = 0; n < 3; n++) m.move(a, { ...empty(), jump: true }, rules.step)
    assert.equal(m.events.filter((e) => e.type === 'jump').length, expected)
  }
})
check('a buffered landing slide steers, carries overspeed and chains into a jump', () => {
  const m = setup(),
    a = m.me
  a.p.set(0, 0.14, 1)
  a.ground = false
  a.vel.set(0, -3, 11.5)
  for (let n = 0; n < 7; n++) m.move(a, { ...empty(), z: 1, slide: n === 0 }, rules.step)
  assert(a.sliding > 0)
  assert(Math.hypot(a.vel.x, a.vel.z) > 10.7)
  for (let n = 0; n < 16; n++) m.move(a, { ...empty(), x: 1 }, rules.step)
  assert(a.vel.x < -3)
  const before = Math.hypot(a.vel.x, a.vel.z)
  m.move(a, { ...empty(), jump: true }, rules.step)
  assert(a.vel.y > 0)
  assert(Math.hypot(a.vel.x, a.vel.z) >= before - 0.01)
})
check('a hop that meets a stair riser keeps its speed, for every fighter, on every map with stairs', () => {
  let tried = 0
  try {
    for (const def of maps) {
      useMap(def)
      // Two stair steps, 0.42 m deep, side by side along one axis, the second one riser higher.
      for (const b of solids) {
        for (const k of ['x', 'z'] as const) {
          const depth = k === 'x' ? b.w : b.d
          if (Math.abs(depth - 0.42) > 0.01) continue
          for (const dir of [1, -1]) {
            const c = solids.find((c) => c !== b && Math.abs(c[k] - (b[k] + dir * 0.42)) < 0.01 && Math.abs((k === 'x' ? c.z : c.x) - (k === 'x' ? b.z : b.x)) < 0.01 && c.top - b.top > 0.1 && c.top - b.top < 0.21)
            if (!c || tried >= 24) continue
            for (const style of [0, 1, 2, 3])
              for (const vy of [2, 0.5, -1]) {
                const m = setup(style),
                  a = m.me
                a.p.set(b.x, b.top + 0.04, b.z)
                a.p[k] = b[k] + dir * 0.1
                a.previousP.copy(a.p)
                a.ground = false
                a.groundY = b.top
                a.vel.set(0, vy, 0)
                a.vel[k] = dir * 11
                a.yaw = k === 'x' ? Math.atan2(dir, 0) : Math.atan2(0, dir)
                // Until it is over the higher step: by then it has met the riser.
                let over = false
                for (let n = 0; n < 6 && !over; n++) {
                  m.move(a, { ...empty(), z: 1, sprint: true }, rules.step)
                  over = dir * (a.p[k] - c[k]) > -0.21
                  assert(Math.abs(a.vel[k]) > 10, `${def.id}: fighter ${style} stopped at a riser (vertical speed ${vy})`)
                }
                assert(over && a.p.y >= c.top - 0.01, `${def.id}: fighter ${style} did not get onto the step (vertical speed ${vy})`)
              }
            tried++
          }
        }
      }
    }
  } finally {
    useMap(signalWorks)
  }
  assert(tried > 4)
})
check('all four fighters can clear the vent-to-bridge route while attacking', () => {
  for (const style of [0, 1, 2, 3])
    for (const sprint of [false, true]) {
      const m = setup(style),
        a = m.me
      a.p.set(2.7, 0, 3.3)
      a.yaw = Math.PI
      let jumped = false,
        reached = false
      for (let n = 0; n < 180; n++) {
        const jump = !jumped && a.p.z < -3.65
        // Earth's Fault Stomp needs footing, so Earth strikes on the stride before the jump.
        const signature = style === 2 ? !jumped && !a.cast && a.p.z < -3.3 : jump
        const input = { ...empty(), z: 1, sprint, jump, signature }
        m.move(a, input, rules.step)
        m.actions(a, input)
        m.castStep(a, rules.step)
        if (jump) jumped = true
        if (a.ground && a.p.y >= 3 && a.p.z < -5.65) {
          reached = true
          break
        }
      }
      assert(reached)
      assert(a.cast)
    }
})
check('match seeds vary opponent lanes and preserve a clear player start', () => {
  const slots = new Set<string>()
  for (let i = 1; i <= 10; i++) {
    const m = new Match(i % 4, 1, anchors, rules.seconds, rules.limit, i * 76507)
    slots.add(
      m.fighters
        .filter((f) => f !== m.me)
        .map((f) => f.p.toArray().join(','))
        .join('/'),
    )
    assert.equal(m.fighters.filter((f) => f.p.y === 3).length, 1)
    assert.equal(m.me.p.y, 0)
    for (const f of m.fighters) assert.equal(m.floor(f.p.x, f.p.z, f.p.y + 0.03), f.p.y)
  }
  assert(slots.size >= 4)
})

check('both marked lifts land on their own gallery for all four styles', () => {
  for (const p of pads)
    for (const id of [0, 1, 2, 3]) {
      const m = setup(id),
        a = m.me
      a.p.set(p.x, 0, p.z)
      a.yaw = p.vz < 0 ? Math.PI : 0
      let landed = false,
        apex = 0
      for (let f = 0; f < 165; f++) {
        m.tick(empty())
        apex = Math.max(apex, a.p.y)
        if (a.ground && Math.abs(a.p.y - p.deck) < 0.02) {
          landed = true
          break
        }
      }
      assert(landed, p.label + ' apex ' + apex + ' end ' + a.p.toArray())
      assert.equal(m.events.filter((e) => e.who === id && e.type === 'lift').length, 1)
    }
})
check('all fighters can run the cargo and signal stairs and pass through the Dynamo gate', () => {
  for (const id of [0, 1, 2, 3]) {
    const m = setup(id), a = m.me
    for (const [x, z, yaw, top] of [[15.7, 16.7, -Math.PI/2, 3.72], [15.1, -16.75, 0, 3]]) {
      a.p.set(x, 0, z)
      a.vel.set(0, 0, 0)
      a.yaw = yaw
      for (let n = 0; n < 185 && a.p.y < top - 0.01; n++)
        m.move(a, { ...empty(), z: 1, sprint: true }, rules.step)
      assert(Math.abs(a.p.y - top) < 0.01 && a.ground)
    }
    a.p.set(-11.5, 0, -8)
    a.vel.set(0, 0, 0)
    a.yaw = Math.PI
    for (let n = 0; n < 98; n++) m.move(a, { ...empty(), z: 1, sprint: true }, rules.step)
    assert(a.p.z < -15 && a.ground)
  }
})
check('all four elements can claim overcharge and quick cadence returns to normal', () => {
  for (const id of [0, 1, 2, 3]) {
    const m = setup(id), a = m.me, site = m.pickups.filter(p => p.kind === 'charge')[id]
    a.p.set(site.x, site.y, site.z)
    m.tick(empty())
    assert.equal(a.charge, rules.chargeDuration)
    assert.equal(site.wait, rules.chargeRespawn)
    m.actions(a, { ...empty(), quick: true })
    assert.equal(a.shotCD, styles[id].basicRate * rules.chargeCadence)
    for (const b of m.fighters) if (b !== a) { b.hp = 0; b.dead = 40 }
    for (let n = 0; n < rules.chargeDuration / rules.step + 2; n++) m.tick(empty())
    assert.equal(a.charge, 0)
    a.shotCD = 0
    m.actions(a, { ...empty(), quick: true })
    assert.equal(a.shotCD, styles[id].basicRate)
    assert(site.wait > 0)
  }
})
check('all district starts and pickups have support and standing room', () => {
  const m = setup()
  for (const [x, z, y = 0] of [...spawns, ...supplies.map((p) => [p.x, p.z, p.y])]) {
    assert.equal(m.floor(x, z, y + 0.03), y)
    assert(
      !m.geo.some((b) => contains(b, x, z, rules.radius) && b.top > y + 0.03 && b.base < y + rules.height),
    )
  }
})
check('the exchange stair reaches a traversable balcony above a ground passage', () => {
  const m = setup(),
    a = m.me
  a.p.set(-6.3, 0, 26.5)
  a.yaw = Math.PI
  for (let n = 0; n < 156; n++) {
    m.move(a, { ...empty(), z: 1 }, rules.step)
    if (a.p.z < 17.4) break
  }
  assert(a.ground && Math.abs(a.p.y - 3.72) < 0.01, 'stair exit ' + a.p.toArray())
  a.p.set(0, 0, 21)
  a.vel.set(0, 0, 0)
  for (let n = 0; n < 100; n++) m.move(a, { ...empty(), z: 1 }, rules.step)
  assert(a.p.z < 15 && a.p.y === 0)
})
check('each technique has its own reach and contact response', () => {
  for (let id = 0; id < 4; id++) {
    for (const inRange of [true, false]) {
      const m = setup(id), a = m.me, b = m.fighters[(id+1)%4]
      a.p.set(-16,0,26.1)
      a.yaw=Math.PI/2
      b.p.copy(a.p).x += styles[id].quickReach + (inRange ? -1.25 : 2)
      m.actions(a,{...empty(),quick:true})
      for(let n=0;n<100;n++) stepTechniques(m,rules.step)
      if (!inRange) { assert.equal(b.hp,b.maxHealth); continue }
      assert.equal(b.hp,b.maxHealth-styles[id].basicDamage * (kits[id].beats === b.id ? rules.advantage : 1), styles[id].basic)
      if(id===0) assert(b.vel.x>4)
      if(id===1) assert(b.vel.x < -4 * kits[b.id].recoil && b.slow > 0)
      if(id===2) assert(b.vel.y>4)
      if(id===3) assert.equal(m.events.filter(e=>e.type==='hit').length,2)
    }
  }
})
check('ground forms require footing and a solid wall stops all four techniques', () => {
  for(let id=0;id<4;id++) {
    const m=setup(id), a=m.me,b=m.fighters[(id+1)%4]
    a.p.set(-16,0,26.1); a.yaw=Math.PI/2
    b.p.copy(a.p).x+=4
    m.walls.push({x:-14,z:26.1,w:.5,d:4,base:0,top:3,life:3,owner:2})
    m.actions(a,{...empty(),quick:true})
    for(let n=0;n<100;n++)stepTechniques(m,rules.step)
    assert.equal(b.hp,b.maxHealth)
    if(id===2){a.ground=false;a.shotCD=0;m.actions(a,{...empty(),quick:true});assert.equal(m.forms.length,0)}
  }
})
check('an opponent answers a visible attacker from a flank', () => {
  const m = setup(),
    a = m.me,
    b = m.fighters[2]
  a.p.set(-2, 0, 24.5)
  b.p.set(6, 0, 24.5)
  m.fighters[3].p.set(7, 0, 24.5)
  m.damage(a, b, 12, vec())
  m.bot(b, rules.step)
  assert.equal(b.target, a.id)
})
check('a ground route goes around the north signal house', () => {
  const a = vec(0, 0, -12),
    b = vec(0, 0, -22)
  for (let n = 0; n < 100 && a.distanceTo(b) > 1; n++) {
    const step = groundWaypoint(a, b)
    assert(!solids.some((s) => s.base < 1.5 && s.top > 0.3 && contains(s, step.x, step.z, 0.26)))
    a.copy(step)
  }
  assert(a.distanceTo(b) <= 1)
})

check('a bot turning toward a flank holds fire until lined up', () => {
  const m = setup(), bot = m.fighters[1]
  bot.p.set(-2, 0, 24.5)
  m.me.p.set(6, 0, 24.5)
  m.fighters[2].hp = m.fighters[3].hp = 0
  bot.yaw = -Math.PI / 2
  let fired = false
  for (let i = 0; i < 120; i++) {
    const before = bot.yaw
    const c = m.bot(bot, rules.step)
    assert(Math.abs(bot.yaw - before) <= 6 * rules.step)
    if (c.quick) {
      assert(Math.sin(bot.yaw) > 0.88)
      fired = true
    }
  }
  assert(fired)
})

check('all guard matchups reward facing, timing and the element actually striking', () => {
  for (const [id, kit] of kits.entries()) {
    for (const atk of [0, 1, 2, 3]) {
      const m = setup(id), defender = m.me, attacker = m.fighters[(id + 1) % 4]
      attacker.p.copy(defender.p).z += 2
      defender.guard = .3
      m.damage(attacker, defender, 50, vec(4, 2, 0), .45, 'test', atk)
      const loss = atk === kit.beats ? 3 : kits[atk].beats === id ? 28 : 14
      assert.equal(defender.hp, defender.maxHealth - loss)
      assert.equal(m.events.some(e => e.type === 'counter'), atk === kit.beats)
      defender.yaw = Math.PI
      m.damage(attacker, defender, 20, vec(), 0, 'test', atk)
      assert.equal(defender.hp, defender.maxHealth - loss - 20 * (kits[atk].beats === id ? rules.advantage : 1))
      defender.yaw = 0
      defender.guard = rules.guardTime
      m.damage(attacker, defender, 20, vec(), 0, 'test', atk)
      assert.equal(defender.hp, defender.maxHealth - loss - 20 * (kits[atk].beats === id ? rules.advantage : 1))
    }
  }
})
check('water dissolves cinders and a guard pays its bonus once', () => {
  const m = setup(1), a = m.me, fire = m.fighters[3]
  fire.p.copy(a.p).z += 2
  m.actions(a, { ...empty(), guard: true })
  const balance = a.energy
  m.hazards.push({ p: a.p.clone(), owner: 3, life: .8, ticks: [0,0,0,0] })
  m.tick(empty())
  assert(a.energy >= balance + 10 && a.energy < balance + 11)
  m.damage(fire, a, 9, vec(), 0, 'Flame Jet', 3)
  m.tick(empty())
  assert.equal(m.hazards.length, 0)
  assert.equal(a.hp, a.maxHealth)
  assert.equal(m.events.filter(e => e.type === 'counter' && e.who === 1).length, 1)
})
check('Air can return a late frontal whip and Earth can anchor a gust on its wall', () => {
  for (const id of [0, 2]) {
    const m = setup(id), a = m.me, attacker = m.fighters[kits[id].beats]
    m.bot = () => empty()
    attacker.p.copy(a.p).z += 3
    attacker.yaw = Math.PI
    m.actions(a, { ...empty(), guard: true })
    if (id === 2) for(let n=0;n<12;n++) m.tick(empty())
    a.guard = .31
    m.actions(attacker, { ...empty(), quick: true })
    for (let k=0; k<90; k++) stepTechniques(m,rules.step)
    assert.equal(a.hp, a.maxHealth)
    assert(m.events.some(e => e.type === 'counter' && e.who === id))
    if (id === 0) assert(attacker.hp < 100)
  }
})
check('a wounded heavyweight can collect health above 100 and respawns at full weight', () => {
  const m = setup(2), a = m.me, cross = m.pickups.find(p => p.kind === 'health')!
  a.hp = 119
  a.p.set(cross.x,cross.y,cross.z)
  m.tick(empty())
  assert.equal(a.hp,a.maxHealth)
  assert(cross.wait > 0)
  a.hp = 0
  m.respawn(a)
  assert.equal(a.hp,a.maxHealth)
})
check('flare steps chain on fresh presses, recharge serially and rekindle on stone', () => {
  const m = setup(3), a = m.me, earth = m.fighters[2]
  m.fighters.forEach(f => { f.brain = 30 })
  earth.p.copy(a.p).z += 3
  const step = { ...empty(), mobility: true, x: 1 }
  for (let k=0; k<35; k++) m.tick(step)
  assert.equal(a.flareCharges, 1)
  m.tick(empty())
  m.tick({ ...step, x: -1 })
  assert.equal(a.flareCharges, 0)
  assert(a.vel.x > 16)
  for (let k=0; k<35; k++) m.tick(empty())
  m.tick(step)
  assert.equal(a.flareCharges, 0)
  for (let k=0; k<115; k++) m.tick(empty())
  assert.equal(a.flareCharges, 1)
  a.guard = .4
  earth.p.copy(a.p).z += 1
  m.damage(earth, a, 10, vec(0,5,0), 0, 'Shale Ridge', 2)
  assert.equal(a.flareCharges, 2)
  assert.equal(a.flareRefill, 0)
})
check('physical weights change sprint, acceleration, airborne turning and hit impulse', () => {
  const speeds: number[] = [], impulses: number[] = [], initial: number[] = []
  for (const [id, kit] of kits.entries()) {
    const m = setup(id), a = m.me
    a.p.set(-16,0,25); a.yaw = Math.PI/2
    const forward = { ...empty(), sprint:true, z:1 }
    m.move(a,forward,rules.step); initial.push(a.vel.x)
    for(let n=0;n<48;n++) m.move(a,forward,rules.step)
    speeds.push(a.vel.x)
    assert(Math.abs(a.vel.x - kit.sprint) < .03)
    m.move(a,{...forward,jump:true},rules.step)
    m.move(a,{...forward,x:1,z:0},rules.step)
    assert(Math.hypot(a.vel.x,a.vel.z) >= kit.sprint)
    a.vel.set(0,0,0)
    m.damage(m.fighters[(id+1)%4],a,1,vec(6,0,0));impulses.push(a.vel.x)
  }
  for (const v of [speeds, initial, impulses]) assert(v[0]>v[3] && v[3]>v[1] && v[1]>v[2])
})
check('a tide glide carves after the dodge window closes', () => {
  const m = setup(1), a = m.me
  a.p.set(-16,8,20);a.ground=false;a.yaw=Math.PI/2
  m.tick({...empty(),mobility:true,z:1})
  for(let n=0;n<32;n++)m.tick({...empty(),x:1})
  assert(a.glide>0 && a.dash===0 && a.vel.z>13)
  assert(Math.hypot(a.vel.x,a.vel.z)>15)
  m.damage(m.fighters[3],a,10,vec())
  assert.equal(a.hp,90)
})

check('Surge is gated, carries through respawn and empowers each signature through its usual contact shape', () => {
  for(const [id,style] of styles.entries()){
    const m=setup(id), a=m.me, b=m.fighters[(id+1)%4]
    a.energy=0; a.signatureCD=2; a.ultimate=99
    m.actions(a,{...empty(),ultimate:true});assert(!a.cast)
    a.ultimate=100; m.respawn(a); assert.equal(a.ultimate,100)
    a.p.set(0,0,2);a.yaw=0;a.safe=0;a.energy=0;a.signatureCD=2
    b.p.copy(a.p).add(vec(id===2?anchors[id].x:0,0,2.1))
    m.actions(a,{...empty(),ultimate:true});assert(a.cast?.surge);assert.equal(a.ultimate,0)
    assert.equal(a.energy,0)
    for(let t=0;t<310;t++)m.castStep(a,rules.step)
    const damage=style.damage*1.55*(kits[id].beats===b.id?rules.advantage:1)
    assert(Math.abs(b.hp-Math.max(0,b.maxHealth-damage))<.001)
    assert.equal(m.events.filter(e=>e.type==='ultimate').length,1)
  }
})
check('coil, actual damage and one reward per counter fill the ultimate meter', () => {
  const m=setup(),a=m.me,b=m.fighters[1];m.bot=()=>empty()
  const coil=m.pickups.find(p=>p.kind==='charge')!
  a.p.set(coil.x,coil.y,coil.z);m.tick(empty());assert.equal(a.ultimate,25)
  m.counter(a,b);m.counter(a,b);assert.equal(a.ultimate,40)
  b.hp=5;m.damage(a,b,100,vec());assert.equal(a.ultimate,41.6)
  a.ultimate=99;a.counterSpent=false;m.counter(a,b);assert.equal(a.ultimate,100)
})
check('Air floats on a held jump and its sprinting escape exceeds normal ride speed', () => {
  function flight(id:number){
    const m=setup(id),a=m.me;a.p.set(-2,0,24);let max=0,n=0
    do{m.move(a,{...empty(),jump:true},rules.step);max=Math.max(max,a.p.y);n++}while(!a.ground&&n<200)
    return [max,n]
  }
  const air=flight(0),fire=flight(3);assert(air[0]>fire[0]*1.3 && air[1]>fire[1]*1.3)
  const m=setup(),a=m.me;a.p.set(-16,0,25);a.yaw=Math.PI/2
  m.move(a,{...empty(),mobility:true,z:1},rules.step)
  for(let i=0;i<24;i++)m.move(a,{...empty(),sprint:true,z:1},rules.step)
  assert(a.vel.x>18)
})
check('Earth raises full-height cover and can launch above its own wall', () => {
  const m=setup(2),a=m.me;m.bot=()=>empty();a.p.set(-2,0,24);a.yaw=Math.PI/2
  m.actions(a,{...empty(),guard:true})
  const w=m.walls[0];assert(w && Math.max(w.w,w.d)>=4)
  for(let n=0;n<18;n++)m.tick(empty());assert(w.top>=2.4)
  assert(!m.los(a.p.clone().add(vec(0,1.8,0)),a.p.clone().add(vec(4,1.8,0))))
  let apex=0;for(let n=0;n<110;n++){m.tick({...empty(),mobility:n===0,z:1});apex=Math.max(apex,a.p.y)}
  assert(apex>3.5 && a.p.x>w.x+.6)
})
check('an ice run lays a shared sprint lane and an aimed flame jet melts it', () => {
  const m=setup(1),a=m.me,fire=m.fighters[3];m.bot=()=>empty()
  a.p.set(-2,0,24);a.yaw=Math.PI/2
  for(let n=0;n<28;n++)m.tick({...empty(),mobility:n===0,z:1})
  assert(m.ice.length>=5)
  const tile=m.ice[2];fire.p.copy(tile.p);fire.vel.set(kits[3].sprint,0,0);fire.yaw=Math.PI/2
  m.move(fire,{...empty(),sprint:true,z:1},rules.step);assert(fire.vel.x>kits[3].sprint)
  fire.p.copy(tile.p);fire.p.x-=1.8;fire.pitch=-.52
  m.actions(fire,{...empty(),quick:true})
  for(let n=0;n<30;n++)stepTechniques(m,rules.step)
  assert(!m.ice.includes(tile))
})
check('sprint builds from a jog, then brakes to a planted stop', () => {
  for(const [id,kit] of kits.entries()) {
    const m=setup(id),a=m.me
    a.p.set(-2,0,24.3);a.yaw=Math.PI/2
    for(let n=0;n<20;n++)m.move(a,{...empty(),z:1},rules.step)
    const jog=a.vel.x
    m.move(a,{...empty(),z:1,sprint:true},rules.step)
    assert(a.vel.x>jog && a.vel.x<kit.sprint-.5)
    for(let n=0;n<32;n++)m.move(a,{...empty(),z:1,sprint:true},rules.step)
    assert(Math.abs(a.vel.x-kit.sprint)<.03)
    const stop=a.p.x
    for(let n=0;n<40;n++)m.move(a,empty(),rules.step)
    assert.equal(a.vel.length(),0);assert(a.p.x-stop<.9)
  }
})
check('hold height, contact load and gait phase follow actual movement on each rig', () => {
  for(const id of [0,1,2,3]){
    function arc(hold:boolean){
      const m=setup(id),a=m.me;a.p.set(0,0,24.3);a.yaw=Math.PI/2
      let peak=0
      for(let n=0;n<150;n++){
        m.move(a,{...empty(),jump:n===0 || (hold && a.vel.y>0)},rules.step)
        peak=Math.max(peak,a.p.y)
        if(n>1 && a.ground)break
      }
      assert(a.ground && a.landingAge===0 && a.landingLoad>.4)
      assert.equal(a.stride,0)
      return peak
    }
    assert(arc(true)>arc(false)+.14)
  }
})

for (const id of [0,1]) check((id===0?'Air rides':'Water banks around')+' both ends of a Freight wall and jumps clear', () => {
  for (const sign of [-1,1]){
    const m=setup(id),a=m.me
    a.p.set(10.50,0,sign>0?6.6:4.6)
    m.bot=()=>empty()
    a.yaw=sign>0?.14:Math.PI-.14
    m.tick({...empty(),z:1,sprint:true,mobility:true})
    assert(a.rail)
    for(let n=0;n<34 && a.p.x<11.7;n++){
      a.yaw=Math.atan2(sign*a.surfaceNormal.z,-sign*a.surfaceNormal.x)
      m.tick({...empty(),z:1,sprint:true})
    }
    assert(a.rail && a.p.x>11.6 && Math.sign(a.surfaceNormal.z)===sign)
    assert(Math.hypot(a.vel.x,a.vel.z)>14 && a.p.y>(id===0?.75:.19))
    if(id===1){
      const bank=m.ice.filter(tile=>tile.bank && tile.bank>.30)
      assert(bank.length>=2)
      const tile=bank[0]
      assert(m.floor(tile.p.x,tile.p.z,1)>=tile.p.y)
      const other=m.fighters[3]
      other.p.copy(tile.p);m.move(other,empty(),rules.step)
      assert(other.ground && other.p.y>=tile.p.y-.02)
    }
    m.tick({...empty(),jump:true,z:1})
    assert(!a.rail && a.vel.y>6 && !a.ground)
  }
})
check('Earth folds its own facing wall into shared climbable cover',()=>{
  const m=setup(2),a=m.me;a.p.set(-2,0,24);a.yaw=Math.PI/2
  m.bot=()=>empty()
  m.actions(a,{...empty(),guard:true})
  const w=m.walls[0]
  for(let n=0;n<15;n++)m.tick(empty())
  m.tick({...empty(),mobility:true,z:1})
  for(let n=0;n<18;n++)m.tick(empty())
  const ramp=w.ramp
  assert(ramp && ramp.fold===1 && w.d<1.4)
  assert(m.los(vec(ramp.x-2,2.1,ramp.z),vec(ramp.x+2,2.1,ramp.z)))
  assert(!m.los(vec(w.x-2,2.1,w.z),vec(w.x+2,2.1,w.z)))
  const guest=m.fighters[0]
  guest.p.set(ramp.x-2.1,0,ramp.z);guest.yaw=Math.PI/2
  let peak=0
  for(let n=0;n<72;n++){m.move(guest,{...empty(),z:1},rules.step);peak=Math.max(peak,guest.p.y)}
  assert(peak>1.8 && guest.p.x>ramp.x+1.8)
})
check('a folding Earth ramp lifts a bystander onto it and never holds them in place',()=>{
  const m=setup(2),a=m.me;a.p.set(-2,0,24);a.yaw=Math.PI/2
  m.bot=()=>empty()
  m.actions(a,{...empty(),guard:true})
  const w=m.walls[0],guest=m.fighters[0]
  guest.p.set(w.x+1.0,0,w.z+0.6)
  for(let n=0;n<15;n++)m.tick(empty())
  m.tick({...empty(),mobility:true,z:1})
  for(let n=0;n<20;n++)m.tick(empty())
  assert(w.ramp)
  for(const [x,z] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const start=guest.p.clone()
    for(let n=0;n<30;n++)m.move(guest,{...empty(),x,z},rules.step)
    assert(guest.p.distanceTo(start)>0.5,'bystander moved '+guest.p.distanceTo(start).toFixed(3)+' toward '+x+','+z)
  }
})
check('Earth only raises a wall where its ramp leaves head height below a ceiling',()=>{
  // On the Freight deck (y=3) the rail viaduct overhangs the north side only.
  for(const [yaw,expected] of [[Math.PI,0],[0,1]]){
    const m=setup(2),a=m.me
    m.bot=()=>empty()
    a.p.set(17.5,3,-6);a.yaw=yaw;a.ground=true
    m.actions(a,{...empty(),guard:true})
    assert.equal(m.walls.length,expected,'facing '+yaw)
  }
})
check('no fighter stays inside level or Earth geometry during a full bot match',()=>{
  const m=new Match(0,0,anchors,180,8,13)
  m.player=99
  const run=[0,0,0,0]
  let worst=0
  while(!m.ended){
    m.tick(empty())
    m.events.length=0
    for(const a of m.fighters){
      const inside=a.hp>0 && m.geo.some(b=>contains(b,a.p.x,a.p.z,.25) && a.p.y<b.top-.25 && a.p.y+1.62>b.base+.05)
      run[a.id]=inside?run[a.id]+1:0
      worst=Math.max(worst,run[a.id])
    }
  }
  assert(worst*rules.step<0.75,'inside geometry for '+(worst*rules.step).toFixed(2)+' s')
})
check('bots recover within a second when a wall or stair blocks their route',()=>{
  // Seed 12 on Rookie used to hold Earth against the stair side for over two seconds.
  const m=new Match(0,0,anchors,180,8,12)
  m.player=99
  const still=[0,0,0,0],last=m.fighters.map(a=>a.p.clone())
  let worst=0
  while(!m.ended){
    m.tick(empty())
    m.events.length=0
    for(const a of m.fighters){
      const wants=Math.hypot(a.wish.x,a.wish.z)>.3 || a.travel.lengthSq()>.09
      const moving=a.p.distanceTo(last[a.id])>.004
      last[a.id].copy(a.p)
      still[a.id]=a.hp>0 && wants && !moving && !a.cast && a.guard<=0 ? still[a.id]+1 : 0
      worst=Math.max(worst,still[a.id])
    }
  }
  assert(worst*rules.step<1,'blocked for '+(worst*rules.step).toFixed(2)+' s')
})
check('Earth needs footing for Fault Stomp and Surge, like Shale Ridge',()=>{
  for(const kind of ['signature','ultimate'] as const){
    const m=new Match(2,1,anchors);m.bot=()=>empty()
    const a=m.me,b=m.fighters[0]
    m.fighters.forEach((f,i)=>{f.p.set(-10+i*0.1,0,20+i*3);f.safe=0})
    a.p.set(0,3,2);a.vel.set(0,6,0);a.ground=false;a.yaw=0;a.ultimate=100
    b.p.set(0,0,5.6);b.safe=0
    m.tick({...empty(),[kind]:true})
    assert(!a.cast,kind+' cast in mid-air')
    for(let n=0;n<120;n++)m.tick(empty())
    assert.equal(b.hp,b.maxHealth,kind+' hit from mid-air')
    assert(a.ground)
    m.tick({...empty(),[kind]:true})
    assert(a.cast,kind+' after landing')
  }
})
check('Water bots square up before Tidal Sweep so the short windup can be read',()=>{
  const m=new Match(0,1,anchors,180,8,4242)
  m.player=99
  const water=m.fighters[1]
  let held=0,casts=0
  while(!m.ended && m.time<120){
    const before=water.strikeSet
    m.tick(empty())
    for(const e of m.events) if(e.type==='cast' && e.who===1){
      casts++
      assert(before>=0.45-rules.step*1.5,'Water cast after only '+before.toFixed(2)+' s of set-up')
    }
    m.events.length=0
    if(water.strikeSet>0 && !water.cast) held++
  }
  assert(casts>3 && held>0,'Water still casts ('+casts+')')
})
check('Fire can kick once per flare, retains its second charge and cannot kick from a dodge',()=>{
  for(const dodge of [true,false]){
    const m=setup(3),a=m.me;a.p.set(10.60,0,6.4);a.yaw=.16
    m.bot=()=>empty();m.tick({...empty(),z:1,dodge,mobility:!dodge})
    m.tick({...empty(),z:1,jump:true})
    const count=()=>m.events.filter(e=>e.text==='Wall kick').length
    assert.equal(count(),dodge?0:1)
    if(!dodge){
      assert(a.vel.x<0 && a.vel.z>12 && a.vel.y>5)
      assert.equal(a.flareCharges,1)
      m.tick(empty());m.tick({...empty(),jump:true})
      assert.equal(count(),1)
    }
  }
})

check('the widened perimeter has continuous running lanes behind both halls', () => {
  for (const side of [-1,1]) {
    const m=setup(0), a=m.me
    a.p.set(side*(bounds.x-1),0,-5);a.yaw=0
    for (let n=0;n<90;n++) m.move(a,{...empty(),z:1,sprint:true},rules.step)
    assert(a.p.z>5 && a.ground)
    assert(m.pickups.some(p=>Math.sign(p.x)===side && Math.abs(p.x)>21))
  }
})
check('Fire bot catches a wall during a flare between aiming decisions', () => {
  const m=setup(3),a=m.me
  a.p.set(10.55,0,6);a.yaw=.15;a.target=0;a.brain=.3
  m.move(a,{...empty(),z:1,mobility:true},rules.step)
  const intent=m.bot(a,rules.step)
  assert(intent.jump && a.brain>0)
  m.move(a,intent,rules.step)
  assert(m.events.some(e=>e.text==='Wall kick') && a.flareCharges===1)
})
check('all four autonomous bots repeatedly traverse terrain across the districts', () => {
  const m=new Match(0,1,anchors,180,8,30)
  m.player=-1
  const names=['Wall ride','Banked turn','Wall ramp','Wall kick'],counts=[0,0,0,0],zones=new Set()
  while(m.time<55 && !m.ended) {
    m.tick(empty())
    for (const e of m.events) if(e.type==='mobility' && e.text===names[e.who]){
      counts[e.who]++
      const p=m.fighters[e.who].p
      zones.add(areaName(p.x,p.y,p.z))
    }
    m.events.length=0
  }
  assert(counts.every(count=>count>=2) && zones.size>=4)
})

check('a bot winds up on a closing pursuit and yields the intercept to retreat or cover', () => {
  const m=setup(3), a=m.me, target=m.fighters[1]
  a.p.set(-2,0,22);target.p.set(-2,0,27)
  a.yaw=0;a.vel.set(0,0,13);a.aimVisible=true;a.brain=1
  a.target=a.pursuitTarget=target.id;a.pursuitUntil=m.time+2
  assert(a.p.distanceTo(target.p)>styles[3].range+.45)
  assert(m.bot(a,rules.step).signature)
  a.retreatUntil=m.time+1
  assert(!m.bot(a,rules.step).signature)
  a.retreatUntil=0
  m.walls.push({x:-2,z:24,w:3,d:.6,base:0,top:2.45,life:2,owner:2})
  assert(!m.bot(a,rules.step).signature)
})
check('a focused low-health bot breaks toward open ground while facing its attacker', () => {
  const m=setup(0), a=m.fighters[1], foe=m.me
  a.p.set(-2,0,24);foe.p.set(-2,0,27);a.yaw=0
  m.fighters[2].hp=m.fighters[3].hp=0
  a.hp=55;a.brain=1;a.pursuitTarget=foe.id;a.pursuitUntil=3
  m.damage(foe,a,10,vec())
  assert.equal(a.breakawayUntil,0)
  m.damage(foe,a,10,vec())
  assert.equal(a.retreatFrom,foe.id);assert(a.breakawayUntil>m.time)
  assert.equal(a.brain,0);assert.equal(a.pursuitUntil,0)
  const intent=m.bot(a,rules.step)
  assert(intent.sprint)
  assert(a.travel.dot(a.p.clone().sub(foe.p))>0)
  m.respawn(a)
  assert.equal(a.retreatFrom,-1);assert.equal(a.breakawayUntil,0)
})
check('an isolated hit leaves a healthy chase and human controls intact', () => {
  const m=setup(0),a=m.fighters[1],foe=m.me
  a.p.copy(foe.p).add(vec(0,0,4));a.pursuitTarget=foe.id;a.pursuitUntil=2
  m.damage(foe,a,12,vec());assert.equal(a.pursuitUntil,2);assert.equal(a.breakawayUntil,0)
  foe.hp=24;m.damage(a,foe,8,vec());assert.equal(foe.retreatFrom,-1)
})

check('ice geometry reuses its buffers and separates the ends of a melted bank', () => {
  const scene=new Scene(), draw=iceLane(scene), mesh=scene.children[0] as Mesh
  const tile=(z:number)=>({p:vec(0,.25,z),bank:.25,nx:1,nz:0,yaw:0,life:1})
  const tiles=[tile(0),tile(.36),tile(.72)]
  draw(tiles)
  const pos=mesh.geometry.getAttribute('position')
  draw([tiles[0],tiles[2]])
  assert(mesh.geometry.getAttribute('position')===pos && mesh.visible)
  const index=mesh.geometry.index!
  for(let i=0;i<mesh.geometry.drawRange.count;i+=3){
    const zs=[0,1,2].map(k=>pos.getZ(index.getX(i+k)))
    assert(Math.max(...zs)-Math.min(...zs)<.70)
  }
  draw(Array.from({length:48},(_,i)=>tile(i*2)))
  assert(mesh.geometry.drawRange.count<=index.count)
  draw([]);assert(!mesh.visible && mesh.geometry.drawRange.count===0)
})

for (const difficulty of [0, 1, 2])
  check('bots finish deathmatch at difficulty ' + difficulty, () => {
    const m = new Match(0, difficulty, anchors)
    while (!m.ended) m.tick(empty())
    assert(m.events.some((e) => e.type === 'frag'))
    assert(m.events.some((e) => e.type === 'release'))
    const high = Math.max(...m.fighters.map((a) => a.score))
    assert(high === rules.limit || m.remaining === 0)
    console.log('   ' + m.time.toFixed(1) + 's / ' + m.fighters.map((a) => a.score).join('–'))
  })

check('the Express hits a fighter left on the track and credits the rival who hit them last', () => {
  useMap(maps[1])
  try {
    const m = new Match(0, 1, anchors)
    m.bot = () => empty()
    const victim = m.fighters[1], rival = m.fighters[2]
    m.fighters.forEach((a) => (a.safe = 0))
    victim.p.set(0, 0, 0)
    rival.p.set(-10, 0, -15)
    victim.hp = 30
    victim.lastHitBy = rival.id
    while (m.time < 25.9) {
      victim.p.set(0, 0, 0)
      victim.lastHitAt = m.time
      m.tick(empty())
    }
    assert(m.events.some((e) => e.type === 'trainWarn'))
    assert(m.events.some((e) => e.type === 'frag' && e.who === rival.id && e.other === victim.id && e.text === 'Express'))
  } finally {
    useMap(signalWorks)
  }
})

for (const def of maps.slice(1)) {
  check(def.name + ': spawns, start and pickups stand clear of walls and on a surface', () => {
    useMap(def)
    try {
      const inside = (x: number, y: number, z: number, r: number) =>
        def.solids.some((b) => contains(b, x, z, r) && y < b.top - 0.02 && y + rules.height > b.base + 0.02)
      const resting = (x: number, y: number, z: number) =>
        y === 0 || def.solids.some((b) => contains(b, x, z, 0) && Math.abs(b.top - y) < 0.02)
      for (const [x, z, y = 0] of def.spawns) assert(!inside(x, y, z, rules.radius) && resting(x, y, z), 'spawn ' + [x, z, y])
      const [sx, sy, sz] = def.start
      assert(!inside(sx, sy, sz, rules.radius) && resting(sx, sy, sz), 'start')
      for (const p of def.supplies) assert(!inside(p.x, p.y, p.z, 0.2) && resting(p.x, p.y, p.z), 'supply ' + [p.x, p.y, p.z])
      for (const lane of def.lanes) for (const [x, y, z] of lane) assert(!inside(x, y, z, rules.radius) && resting(x, y, z), 'lane ' + [x, y, z])
      assert(Number.isInteger(def.bounds.x) && Number.isInteger(def.bounds.z))
    } finally {
      useMap(signalWorks)
    }
  })
  check(def.name + ': its event runs and bots finish a match', () => {
    useMap(def)
    try {
      const m = new Match(0, 1, anchors)
      assert(m.fighters.every((a) => !def.solids.some((b) => contains(b, a.p.x, a.p.z, 0.2) && a.p.y < b.top - 0.02 && a.p.y + rules.height > b.base)))
      let fired = false
      while (!m.ended) {
        m.tick(empty())
        fired ||= m.mapState.active
        for (const a of m.fighters) assert(Number.isFinite(a.p.x + a.p.y + a.p.z) && a.p.y > -1 && a.p.y < 40)
      }
      assert(fired, 'map event never ran')
      assert(m.events.some((e) => e.type === 'frag'))
      const high = Math.max(...m.fighters.map((a) => a.score))
      assert(high === rules.limit || m.remaining === 0)
      const climbed = new Set<number>()
      console.log('   ' + m.time.toFixed(1) + 's / ' + m.fighters.map((a) => a.score).join('–') + ' / KOs by the map ' +
        m.events.filter((e) => e.type === 'frag' && e.who === e.other).length)
      void climbed
    } finally {
      useMap(signalWorks)
    }
  })
}
check('online lobby: vote map list matches the maps, tally and names behave', () => {
  assert.deepEqual([...MAP_IDS], maps.map((m) => m.id))
  const v = (...ids: (string | null)[]) => ids.map((vote) => ({ vote: vote as never }))
  assert.equal(tally(v('monsoon-market', 'broadcast-peak', 'monsoon-market', null)), 'monsoon-market')
  const tied = new Set(Array.from({ length: 60 }, () => tally(v('signal-works', 'last-train-depot'))))
  assert.deepEqual([...tied].sort(), ['last-train-depot', 'signal-works'])
  assert.equal(new Set(Array.from({ length: 200 }, () => tally(v(null, null)))).size, MAP_IDS.length)
  assert.equal(cleanName('  <b>Zed</b>!!  '), 'bZedb')
  assert.equal(cleanName(''), 'Rioter')
  for (const bad of ['fuuuck', 'F_u_c_k', '5h1t', 'N1gg3r', 'Hitler99', 'Dick99', 'big c0ck', 'KKK']) assert.equal(cleanName(bad), 'Rioter', bad)
  for (const ok of ['Classic', 'Scunthorpe', 'Cocktail', 'Dickens', 'Sassy', 'Spice', 'Raccoon', 'Tidal Wave', 'Zed', 'Niger Delta', 'Titan', 'Cumulus', 'Grape', 'Shinobi']) assert.equal(cleanName(ok), ok, ok)
  assert.equal(cleanName('x'.repeat(40)).length, 16)
  for (let i = 0; i < 50; i++) assert(isCode(makeCode()))
  assert(!isCode('RIOT7') && !isCode('raz47') && isCode('RAZ47'))
})
check('online: deltas rebuild every snapshot, and rounded snapshots still predict exactly, on every map', () => {
  for (const def of maps) {
    useMap(def)
    try {
      const a = new Match(-1, 1, anchors, rules.seconds, rules.limit, 99)
      let sent: unknown = null, client: unknown = null, rounded = 0
      for (let t = 1; t <= 1200; t++) {
        a.tick(empty())
        rounded += a.forms.filter((f) => f.style !== 2).length
        if (t % 5) continue
        const snap = roundDerived(encodeMatch(a))
        const wire = JSON.parse(JSON.stringify(sent ? diff(sent, snap) ?? {} : { '$=': snap }))
        client = patch(client, wire)
        assert.equal(JSON.stringify(client), JSON.stringify(snap), def.name + ': delta at tick ' + t)
        sent = snap
      }
      // A client that loads the rounded snapshot and runs the same ticks ends up exactly where the server does.
      const b = new Match(-1, 1, anchors, rules.seconds, rules.limit, 1)
      applyMatch(b, JSON.parse(JSON.stringify(client)))
      for (let t = 0; t < 300; t++) { a.tick(empty()); b.tick(empty()) }
      assert.equal(JSON.stringify(encodeMatch(b)), JSON.stringify(encodeMatch(a)), def.name + ': prediction from a rounded snapshot')
      assert(rounded > 0, def.name + ': forms with rounded lines were in flight')
    } finally {
      useMap(signalWorks)
    }
  }
})
check('online: a snapshot reloads a running match exactly, on every map', () => {
  for (const def of maps) {
    useMap(def)
    try {
      // Player -1 on the server: every seat is a bot or a remote human.
      const a = new Match(-1, 1, anchors, rules.seconds, rules.limit, 4242)
      a.humans.add(2)
      const press = (t: number) => {
        const c = empty()
        c.z = 1
        c.x = Math.sin(t / 40)
        c.quick = t % 30 < 3
        c.signature = t % 200 === 50
        c.jump = t % 90 === 10
        return c
      }
      for (let t = 0; t < 900; t++) {
        a.inputs[2] = press(t)
        a.fighters[2].yaw += 0.01
        a.tick(empty())
      }
      const wire = JSON.parse(JSON.stringify(encodeMatch(a)))
      const b = new Match(2, 1, anchors, rules.seconds, rules.limit, 1)
      applyMatch(b, wire)
      const firstDiff = (x: any, y: any, path: string): string | null => {
        if (JSON.stringify(x) === JSON.stringify(y)) return null
        if (x && y && typeof x === 'object' && typeof y === 'object')
          for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) { const d = firstDiff(x[k], y[k], path + '.' + k); if (d) return d }
        return path + ': ' + JSON.stringify(x)?.slice(0, 120) + ' vs ' + JSON.stringify(y)?.slice(0, 120)
      }
      const d0 = firstDiff(encodeMatch(a), encodeMatch(b), '')
      assert(!d0, def.name + ': snapshot reload ' + d0)
      assert.deepEqual(encodeMatch(b), encodeMatch(a))
      for (let t = 900; t < 1500; t++) {
        a.inputs[2] = b.inputs[2] = press(t)
        a.fighters[2].yaw += 0.01
        b.fighters[2].yaw += 0.01
        a.tick(empty())
        b.tick(press(t)) // the client's own fighter takes its input directly
        if (JSON.stringify(encodeMatch(b)) !== JSON.stringify(encodeMatch(a))) {
          const A = encodeMatch(a) as Record<string, any>, B = encodeMatch(b) as Record<string, any>
          const diff = Object.keys(A).filter((k) => JSON.stringify(A[k]) !== JSON.stringify(B[k]))
          const fd = diff.includes('fighters') ? A.fighters.$a.flatMap((f: any, i: number) => Object.keys(f).filter((k) => k !== '$id' && JSON.stringify(f[k]) !== JSON.stringify(B.fighters.$a[i][k])).map((k) => i + '.' + k)) : []
          assert.fail(def.name + ': diverged at tick ' + t + ' in ' + diff.join(',') + ' ' + fd.join(','))
        }
      }
      assert.deepEqual(encodeMatch(b), encodeMatch(a))
      assert(a.fighters.some((f) => f.score > 0 || f.deaths > 0) || a.forms.length > 0, 'the match did something')
      const size = JSON.stringify(encodeMatch(a)).length
      console.log('   ' + def.name + ': snapshot ' + (size / 1024).toFixed(1) + ' KB, scores ' + a.fighters.map((f) => f.score).join('-'))
    } finally {
      useMap(signalWorks)
    }
  }
  const c = empty()
  c.x = -0.5
  c.guard = c.melee = true
  const n = packInput(7, c, 1.25, -0.3)
  assert.deepEqual(unpackInput(JSON.parse(JSON.stringify(n))), c)
})

check('online: the server plays each input on its own tick, guesses late ones and never loses a press', () => {
  const inp = (seq: number, b = 0, x = 0): [number, number, number, number, number, number] => [seq, x, 1, b, 0.5, 0]
  const SLIDE = 1 << 2
  const q = new InputQueue()
  assert.equal(q.take(0), null) // nothing sent yet
  for (let s = 1; s <= 3; s++) q.push(inp(s))
  for (let s = 1; s <= 3; s++) assert.equal(q.take(s)![0], s)
  assert.equal(q.ack, 3)
  // Seq 4 is late: the server guesses (no presses), acknowledges it, and moves on.
  const g = q.take(4)!
  assert.equal(g[0], 4)
  assert.equal(g[3] & PRESS_BUTTONS, 0)
  assert.equal(q.ack, 4)
  assert.equal(q.pace(4), 1)
  // Seq 4 arrives with a slide press: it is not played again, but the slide comes out on the next tick.
  q.push(inp(4, SLIDE))
  q.push(inp(5))
  const n = q.take(5)!
  assert.equal(n[0], 5)
  assert.ok(n[3] & SLIDE)
  assert.equal(q.take(6)![3] & SLIDE, 0) // and only once
  // A guess never repeats a press from the input before it.
  q.push(inp(6, SLIDE))
  q.push(inp(7))
  assert.ok(q.take(7)![3] & SLIDE)
  q.take(8)
  assert.equal(q.take(9)![3] & PRESS_BUTTONS, 0)
  // A long stall stops acknowledging ticks the player never sent.
  const before = q.ack
  for (let t = 0; t < 40; t++) q.take(10 + t)
  assert.ok(q.ack - before <= 18)
  // A backlog is cut back, keeping its presses.
  const r = new InputQueue()
  for (let s = 1; s <= 40; s++) r.push(inp(s, s === 3 ? SLIDE : 0))
  const first = r.take(0)!
  assert.ok(first[0] > 30 && first[3] & SLIDE)
  assert.equal(r.trimmed, 1)
  // A steady spare queue asks the client to slow down; a rejoin (seq back to 1) starts over.
  const p = new InputQueue()
  for (let s = 1; s <= 12; s++) p.push(inp(s))
  for (let t = 0; t < 400; t++) { p.push(inp(13 + t)); p.take(t) }
  assert.equal(p.pace(400), -1)
  p.push(inp(1))
  assert.equal(p.take(401)![0], 1)
})

// Golden replay: a seeded four-bot match on every map, hashed tick by tick (every fighter's state and every event).
// It proves that changes to rendering, effects, HUD and the like leave movement and move timing bit-identical.
// The hashes were recorded at fec7985, the build the owner approved. Rerecord only for an approved gameplay change:
//   GOLDEN_WRITE=$PWD/tests/golden-replay.json npm test
check('golden replay: bot matches on every map match the approved build tick for tick', () => {
  const out: Record<string, string> = {}
  try {
    for (const def of maps) {
      useMap(def)
      const m = new Match(-1, 1, anchors, rules.seconds, rules.limit, 4242)
      const hash = createHash('sha256')
      for (let t = 0; t < 90 * 30; t++) {
        m.tick(empty())
        if (t % 9 === 0) hash.update(JSON.stringify(encodeMatch(m)))
        hash.update(JSON.stringify(m.events))
        m.events.length = 0
      }
      out[def.id] = hash.digest('hex').slice(0, 24)
    }
  } finally {
    useMap(signalWorks)
  }
  if (process.env.GOLDEN_WRITE) writeFileSync(process.env.GOLDEN_WRITE, JSON.stringify(out, null, 2) + '\n')
  else assert.deepEqual(out, golden)
})
check('adaptive resolution drops when drawing is slow, undoes a step that does not help, and climbs back', () => {
  // Cost model: frame time = fixed + pixels * scale^2, never faster than the display's 16.7 ms.
  const run = (q: AdaptiveQuality, fixed: number, pixels: number, ms: number, calm = true) => {
    // Browsers hand out frames in whole display intervals.
    for (let t = 0; t < ms; ) { const f = Math.ceil((fixed + pixels * q.scale ** 2) / 16.67) * 16.67; q.frame(f, calm); t += f }
  }
  const gpu = new AdaptiveQuality()
  run(gpu, 4, 10, 20_000)
  assert.equal(gpu.level, 0, 'a machine with room to spare stays sharp')
  run(gpu, 4, 22, 20_000)
  assert.ok(gpu.level >= 1 && 4 + 22 * gpu.scale ** 2 <= 16.67, 'slow drawing settles at a level that fits the display: ' + gpu.level)
  const settled = gpu.level
  run(gpu, 4, 22, 120_000)
  assert.equal(gpu.level, settled, 'and stays there instead of bouncing')
  run(gpu, 4, 8, 200_000)
  assert.equal(gpu.level, 0, 'climbs back once drawing is cheap again')
  const cpu = new AdaptiveQuality()
  run(cpu, 26, 2, 30_000)
  assert.equal(cpu.level, 0, 'slowness that resolution cannot fix leaves resolution alone')
  const fight = new AdaptiveQuality()
  run(fight, 4, 22, 20_000, false)
  assert.equal(fight.level, 0, 'no change mid-fight while it holds 30 fps')
  run(fight, 4, 60, 6_000, false)
  assert.ok(fight.level >= 1, 'but very slow frames change it anyway')
  const hitch = new AdaptiveQuality()
  for (let k = 0; k < 2000; k++) hitch.frame(k % 120 ? 16.7 : 300, true)
  assert.equal(hitch.level, 0, 'single long hitches are ignored')
})
check('hit markers: crit exactly when the sim applied the element bonus', () => {
  // Watch Match.damage from outside (the sim is unchanged): an element bonus applies when the hit carries an
  // element that beats the target and the target is not guarding toward it.
  let total = 0, crits = 0, blocks = 0
  for (let s = 0; s < 4; s++) {
    useMap(maps[s % maps.length])
    const m = new Match(-1, 2, anchors, rules.seconds, rules.limit, 9001 + s)
    const bonus: boolean[] = []
    const real = m.damage.bind(m)
    m.damage = (src, dst, amount, push, slow = 0, kind = '', element = -1, origin = src.p) => {
      if (dst.hp > 0 && dst.safe <= 0 && dst.dash <= 0.08 && !m.ended)
        bonus.push(!m.guardingFrom(dst, origin) && element >= 0 && kits[element].beats === dst.id)
      real(src, dst, amount, push, slow, kind, element, origin)
    }
    for (let t = 0; t < 90 * 60; t++) {
      bonus.length = 0
      m.events.length = 0
      m.tick(empty())
      const guarded = guardedPairs(m.events)
      const hits = m.events.filter((e) => e.type === 'hit' && e.who !== e.other)
      // A perfect guard returns before the hit, which would misalign the lists: skip those rare frames.
      const landed = bonus
      if (hits.length !== landed.length) continue
      hits.forEach((e, i) => {
        const kind = hitKind(e, guarded)
        if (kind === 'blocked') { blocks++; return }
        assert.equal(kind === 'crit', landed[i], `fighter ${s} tick ${t}: ${styles[e.who].name} on ${styles[e.other!].name} with ${e.text}`)
        total++
        if (kind === 'crit') crits++
      })
    }
  }
  useMap(signalWorks)
  assert.ok(total > 100 && crits > 10 && blocks > 0, `enough hits checked (${total} hits, ${crits} crits, ${blocks} blocked)`)
})
console.log(passed + ' checks passed')
