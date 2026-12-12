import { nearbyFace, faceAt, tipWall, foldRamp, type Rail, type Ramp } from './surfaces'
import { Vector3 as Vec, Euler, Quaternion } from 'three'
import { bounds, solids, contains, coverFraction, segmentBox, spawns, supplies, pads, sideSteps, map, type Solid } from './level'
import { rules as R, styles as S, difficulties, kits } from './tuning'
import { groundWaypoint, approach } from './navigation'
import { beginTechnique, stepTechniques, type Technique } from './techniques'
import waterFrames from './water-hit.json'
const v = (x = 0, y = 0, z = 0) => new Vec(x, y, z)
// Seconds a Water bot holds still, facing its target, before Tidal Sweep or Surge (Rookie, Street, Expert).
const waterStrikeSet = [0.55, 0.45, 0.35]
const axis = (yaw: number) => v(Math.sin(yaw), 0, Math.cos(yaw))
export const facing = (yaw: number, pitch: number) =>
  v(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
export type Input = {
  x: number
  z: number
  jump: boolean
  sprint: boolean
  slide: boolean
  dodge: boolean
  mobility: boolean
  ultimate: boolean
  guard: boolean
  signature: boolean
  quick: boolean
  melee: boolean
}
export const empty = (): Input => ({
  x: 0,
  z: 0,
  jump: false,
  sprint: false,
  slide: false,
  dodge: false,
  mobility: false,
  ultimate: false,
  guard: false,
  signature: false,
  quick: false,
  melee: false,
})
type Cast = {
  surge: boolean
  age: number
  origin: Vec
  yaw: number
  pitch: number
  locked: boolean
  blocked: boolean
  hits: Set<number>
}
type Wall = Solid & { life: number; owner: number; rise?: number; ramp?:Ramp }
type Hazard = { p: Vec; life: number; owner: number; ticks: number[] }
type Event = { type: string; who: number; other?: number; text?: string; p?: Vec }
export class Fighter {
  previousP = v()
  p = v()
  vel = v()
  yaw = 0
  pitch = 0
  hp: number
  get maxHealth() { return kits[this.id].health }
  energy = R.energy
  score = 0
  deaths = 0
  dead = 0
  safe = 0
  ground = true
  sliding = 0
  slideCD = 0
  dash = 0
  dodgeCD = 0
  mobilityCD = 0
  glide = 0
  flareCharges = 2
  flareRefill = 0
  rail: Rail | null = null
  railSpent = false
  jumpHeld = false
  kickWindow = 0
  kickFX = 0
  kickPoint = v()
  surfaceNormal = v()
  bankHeight = 0
  mobilityHeld = false
  ultimate = 0
  onLiftArc = false
  vaultStart = v()
  vaultFX = 0
  counterFX = 0
  counterPoint = v()
  counterSpent = false
  ride = 0
  guard = 0
  guardCD = 0
  shotCD = 0
  meleeCD = 0
  combo = 0
  comboClock = 0
  signatureCD = 0
  cast: Cast | null = null
  cc = 0
  ccClock = 0
  slow = 0
  flash = 0
  formTime = 0
  handSide = 1
  gesture = 0
  stride = 0
  sprintBlend = 0
  strideLength = 2.8
  airborneAge = 0
  normalJump = false
  landingAge = 1
  landingLoad = 0
  groundY = 0
  stairOffset = 0
  brain = 0
  target = -1
  threat = -1
  threatTime = 0
  wish = empty()
  travel = v()
  surfaceGoal: Solid | undefined
  surfaceExit = v()
  breakawayUntil = 0
  retreatFrom = -1
  retreatUntil = 0
  nextSurfaceRun = 0
  pursuitTarget = -1
  pursuitUntil = 0
  aimVisible = false
  aimError = 0
  burst = 0
  burstWait = 0
  charge = 0
  engageUntil = 0
  supplyTarget = -1
  supplyUntil = 0
  avoidSupply = -1
  retrySupply = 0
  goal = v()
  stuck = 0
  unstickUntil = 0
  blockedTime = 0
  strikeSet = 0
  blockedAt = v()
  lastPos = v()
  liftTime = 0
  jumpQueued = 0
  slideQueued = 0
  ledgeTime = 0
  jumpLock = 0
  /** Who last hurt this fighter and when, so a map hazard can credit the knockout. */
  lastHitBy = -1
  lastHitAt = -99
  /** The map event pass that last struck this fighter (one hit per train). */
  struckBy = -1
  constructor(public id: number) { this.hp = this.maxHealth }
}
function facingTarget(attacker: Fighter, victim: Fighter) {
  const dx = victim.p.x - attacker.p.x, dz = victim.p.z - attacker.p.z
  return dx * Math.sin(attacker.yaw) + dz * Math.cos(attacker.yaw) > 0.83 * Math.hypot(dx, dz)
}
export class Match {
  fighters = [0, 1, 2, 3].map((i) => new Fighter(i))
  ice: { p: Vec; yaw: number; life: number; bank?:number; nx?:number; nz?:number }[] = []
  forms: Technique[] = []
  walls: Wall[] = []
  hazards: Hazard[] = []
  pickups = supplies.map((p) => ({ ...p, wait: 0 }))
  events: Event[] = []
  /** The map's set piece as the renderer and HUD draw it. */
  mapState = { kind: map.event?.kind ?? '', active: false, warning: false, x: 0, z: 0, level: 0, pass: -1 }
  time = 0
  remaining: number
  ended = false
  player: number
  difficulty: number
  limit: number
  anchors: Vec[]
  clock = 0
  /** Online: other fighters played by people. Their latest input is in `inputs`; empty seats stay bots. */
  humans = new Set<number>()
  inputs: (Input | null)[] = [null, null, null, null]
  seed: number
  constructor(
    player: number,
    difficulty: number,
    anchors: Vec[],
    seconds = R.seconds,
    limit = R.limit,
    seed = 765,
  ) {
    this.player = player
    this.difficulty = difficulty
    this.anchors = anchors
    this.remaining = seconds
    this.limit = limit
    this.seed = seed
    const lanes = map.lanes.map((lane) => lane[Math.floor(this.rand() * lane.length)])
    // Three lanes plus the map's start: on the server (player -1) the start goes to a random seat.
    const starter = player >= 0 ? player : Math.floor(this.rand() * 4)
    this.fighters.forEach((a, i) => {
      if (i === starter) {
        a.p.set(map.start[0], map.start[1], map.start[2])
        a.yaw = map.start[3]
      } else {
        const slot = lanes.splice(Math.floor(this.rand() * lanes.length), 1)[0]
        a.p.set(slot[0], slot[1], slot[2])
        a.yaw = Math.atan2(-a.p.x, -a.p.z)
      }
      a.previousP.copy(a.p)
      a.groundY = a.p.y
      a.safe = 0.65
      a.lastPos.copy(a.p)
    })
  }
  rand() {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  emit(type: string, who: number, other?: number, text?: string, p?: Vec) {
    this.events.push({ type, who, other, text, p: p?.clone() })
  }
  get me() {
    return this.fighters[this.player]
  }
  isHuman(id: number) {
    return id === this.player || this.humans.has(id)
  }
  get cover() {
    return this.walls.some(w=>w.ramp) ? this.walls.flatMap(w=>w.ramp ? [w,...w.ramp.steps] : [w]) : this.walls
  }
  get geo() {
    return this.walls.length ? [...solids, ...this.cover] : solids
  }
  floor(x: number, z: number, below: number, r = 0.1, iceBelow = below) {
    let h = 0
    for (const b of this.geo) if (b.top <= below && contains(b, x, z, r)) h = Math.max(h, b.top)
    for(const tile of this.ice)
      if(tile.bank && tile.p.y<=iceBelow && Math.abs(tile.p.x-x)<.52+r && Math.abs(tile.p.z-z)<.52+r)
        h=Math.max(h,tile.p.y)
    return h
  }
  los(a: Vec, b: Vec) {
    return coverFraction(a, b, this.cover) === Infinity
  }
  respawn(a: Fighter) {
    const others = this.fighters.filter((b) => b !== a && b.hp > 0)
    const sites = spawns.filter((p) => !this.cover.some((w) => contains(w, p[0], p[1], 0.45)))
    const p = (sites.length ? sites : spawns)
      .map((p) => ({
        p,
        score:
          -Math.abs(17 - Math.min(35, ...others.map((b) => b.p.distanceTo(v(p[0], p[2] || 0, p[1]))))) -
          others.filter((b) => this.los(b.p.clone().add(v(0, R.eye, 0)), v(p[0], (p[2] || 0) + R.eye, p[1])))
            .length *
            2.8 +
          this.rand() * 2,
      }))
      .sort((a, b) => b.score - a.score)[0].p
    const score = a.score,
      deaths = a.deaths, ultimate = a.ultimate
    Object.assign(a, new Fighter(a.id))
    a.score = score
    a.deaths = deaths
    a.ultimate = ultimate
    a.p.set(p[0], p[2] || 0, p[1])
    a.previousP.copy(a.p)
    a.groundY = a.p.y
    a.safe = R.protection
    a.yaw = Math.atan2(-a.p.x, -a.p.z)
    a.lastPos.copy(a.p)
    this.emit('spawn', a.id)
  }
  move(a: Fighter, c: Input, dt: number) {
    const initialX = a.p.x, initialY = a.p.y, initialZ = a.p.z
    a.landingAge += dt
    const f = axis(a.yaw),
      right = v(-f.z, 0, f.x),
      wish = f.multiplyScalar(c.z).addScaledVector(right, c.x)
    if (wish.lengthSq() > 1) wish.normalize()
    const direction = wish.lengthSq() > 0.01 ? wish.clone().normalize() : axis(a.yaw)
    const kit = kits[a.id]
    const jumpPress = c.jump && !a.jumpHeld
    a.jumpHeld = c.jump
    const sprintTarget = c.sprint && wish.lengthSq() > .01 ? 1 : 0
    a.sprintBlend += clamp(sprintTarget-a.sprintBlend,-dt*7,dt*kit.groundAccel/27)
    const pressed = c.mobility && !a.mobilityHeld
    a.mobilityHeld = c.mobility
    const dismount = pressed && a.ride > 0
    if (dismount) {
      a.ride = a.dash = 0
      this.emit('mobility', a.id, undefined, 'Dismount', a.p)
    }
    const special = (a.id !== 2 || a.ground) && pressed && !dismount && a.mobilityCD <= 0 && (a.id !== 3 || a.flareCharges > 0)
    if ((special || (c.dodge && a.dodgeCD <= 0)) && a.energy >= 13) {
      a.energy -= 13
      a.dash = R.dodgeTime
      a.dodgeCD = R.dodgeCooldown
      a.glide = a.ride = 0
      a.rail = null
      a.railSpent = false
      a.kickWindow = 0
      let specialName:string = S[a.id].mobility
      let speed: number = kit.dash
      if (special) {
        a.mobilityCD = 2.55
        speed = [14.6, 15.4, 10.2, 17.5][a.id]
        if (a.id === 0) a.ride = 0.92
        if (a.id === 1) a.glide = 0.64
        if (a.id === 2) {
          const wall = this.walls.find(w=>w.owner===a.id && !w.ramp && w.life>.15 &&
            Math.abs(w.base-a.p.y)<.45 && Math.hypot(w.x-a.p.x,w.z-a.p.z)<2.25 && facingWall(w))
          function facingWall(w:Wall) {
            return (w.x-a.p.x)*Math.sin(a.yaw)+(w.z-a.p.z)*Math.cos(a.yaw)>.26
          }
          if(wall) {
            wall.ramp=tipWall(wall,a.p)
            this.beginPursuit(a)
            specialName='Wall ramp'
            speed=13.3
          }
          a.vaultStart.copy(a.p)
          a.vaultFX = .65
          a.normalJump = false
          a.vel.y = 11.9
          a.ground = false
        }
        if (a.id === 3) {
          if (a.flareCharges === 2) a.flareRefill = 1.9
          a.flareCharges--
          a.kickWindow = .31
          a.mobilityCD = 0.27
        }
      }
      a.vel.x = direction.x * speed
      a.vel.z = direction.z * speed
      this.emit('mobility', a.id, undefined, special ? specialName : 'Dodge', a.p)
    }
    const pad =
      a.ground && a.p.y < 0.2
        ? pads.find((p) => Math.abs(a.p.x - p.x) < 0.9 && Math.abs(a.p.z - p.z) < 0.86)
        : undefined
    if (pad) {
      a.vel.set(0, pad.vy, pad.vz)
      a.ground = false
      a.ledgeTime = 0
      a.ride = a.glide = a.dash = a.sliding = 0
      a.normalJump = false
      a.rail = null
      a.kickWindow = 0
      a.onLiftArc = true
      a.liftTime = R.liftLock
      this.emit('lift', a.id, undefined, pad.label)
    }
    const speedBefore = Math.hypot(a.vel.x, a.vel.z)
    const railPower = a.ride>0 || a.glide>0
    if(!railPower || (a.rail && !this.geo.includes(a.rail.box))) a.rail=null
    const wantsSurface = (railPower && !a.railSpent && speedBefore>6) || a.kickWindow>0
    const face = wantsSurface ? nearbyFace(this.geo,a.p,a.id===1 ? 1.05 : .76) : undefined
    let released = false
    if(face && a.kickWindow>0 && jumpPress) {
      const aim=axis(a.yaw)
      const normal=new Vec(face.nx,0,face.nz)
      const dot=aim.dot(normal)
      aim.addScaledVector(normal,Math.max(.38,dot)-dot).normalize()
      a.vel.set(aim.x*17.6,5.9,aim.z*17.6)
      a.surfaceNormal.copy(normal)
      a.kickPoint.copy(a.p).add(v(-face.nx*.32,.85,-face.nz*.32))
      a.kickFX=.36
      a.kickWindow=0
      a.dash=.16
      a.ground=false
      a.normalJump=false
      released=true
      this.beginPursuit(a)
      this.emit('mobility',a.id,undefined,'Wall kick',a.kickPoint)
    }
    let attachedThisTick = false
    if(face && railPower && !a.railSpent && !a.rail && (a.id===0 || a.ground)) {
      const tangent=face.nz*a.vel.x-face.nx*a.vel.z
      const inward=direction.x*face.nx+direction.z*face.nz
      if(Math.abs(tangent)>3.5 && inward<.17 && (a.id===0 || inward<-.04)) {
        a.rail={box:face.box,direction:Math.sign(tangent),base:a.groundY,speed:a.id===0?(c.sprint?18.2:15):14.8,radius:a.id===0?.62:.94}
        attachedThisTick=true
        a.railSpent=true
        a.bankHeight=0
        if(a.id===0)a.ride=Math.max(a.ride,.86)
        else a.glide=Math.max(a.glide,.76)
        this.beginPursuit(a)
        this.emit('mobility',a.id,undefined,a.id===0?'Wall ride':'Banked turn',a.p)
      }
    }
    const rail=a.rail
    if(rail) {
      const normal=faceAt(rail.box,a.p.x,a.p.z)
      if(!normal || normal.distance>1.6 || (wish.lengthSq()>.01 && direction.x*normal.nx+direction.z*normal.nz>.88) || jumpPress && !attachedThisTick) {
        a.rail=null
        a.ride=a.glide=0
        if(jumpPress) {
          a.vel.y=a.id===0?7.2:6.9
          a.normalJump=true
          a.ground=false
          released=true
          this.emit('jump',a.id)
        }
      } else {
        a.surfaceNormal.set(normal.nx,0,normal.nz)
        const travel=rail.speed*rail.direction*dt
        const next=faceAt(rail.box,a.p.x+normal.nz*travel,a.p.z-normal.nx*travel)!
        // Converge to the offset surface without snapping across nearby geometry.
        const offset=normal.distance+clamp(rail.radius-normal.distance,-5*dt,5*dt)
        a.vel.x=(next.x+next.nx*offset-a.p.x)/dt
        a.vel.z=(next.z+next.nz*offset-a.p.z)/dt
        if(a.id===0) {
          const altitude=Math.min(rail.box.top-.30,rail.base+1.7)
          a.vel.y=clamp((altitude-a.p.y)*7,-2,6.5)
          a.ground=false
        }
      }
    }
    a.jumpQueued = c.jump ? R.jumpBuffer : Math.max(0, a.jumpQueued - dt)
    a.slideQueued = c.slide ? R.slideBuffer : Math.max(0, a.slideQueued - dt)
    a.ledgeTime = a.ground ? R.ledgeGrace : Math.max(0, a.ledgeTime - dt)
    if (a.slideQueued > 0 && a.ground && a.slideCD <= 0 && speedBefore > 3) {
      a.slideQueued = 0
      a.sliding = kit.slide
      a.slideCD = R.slideCooldown
      const boost = Math.max(speedBefore, kit.sprint + 1.4) / speedBefore
      a.vel.x *= boost
      a.vel.z *= boost
      this.emit('slide', a.id)
    }
    if (!a.rail && !released && a.jumpQueued > 0 && a.ledgeTime > 0 && a.jumpLock <= 0 && a.vel.y <= 0) {
      a.normalJump = true
      a.vel.y = R.jump
      a.ground = false
      a.jumpLock = 0.11
      a.jumpQueued = a.ledgeTime = 0
      a.sliding = 0
      this.emit('jump', a.id)
    }
    if (!a.rail && a.ride > 0) {
      const steer = 1 - Math.exp(-dt * 8)
      const rideSpeed = c.sprint ? 19.8 : 14.6
      a.vel.x += (direction.x * rideSpeed - a.vel.x) * steer
      a.vel.z += (direction.z * rideSpeed - a.vel.z) * steer
    } else if (!a.rail && a.glide > 0) {
      const heading = Math.atan2(a.vel.x, a.vel.z)
      const angle = heading + (wish.lengthSq() > 0 ? clamp(turn(heading, Math.atan2(direction.x, direction.z)), -3.8 * dt, 3.8 * dt) : 0)
      a.vel.x = 15.4 * Math.sin(angle)
      a.vel.z = 15.4 * Math.cos(angle)
    } else if (!a.rail && a.dash <= 0 && a.liftTime <= 0) {
      // Bend existing momentum with input. Looking alone never changes the flight path.
      const sliding = a.sliding > 0
      const lateral = Math.hypot(a.vel.x, a.vel.z)
      if ((sliding || !a.ground) && lateral > 0.1 && wish.lengthSq() > 0.01) {
        const heading = Math.atan2(a.vel.x, a.vel.z)
        const delta = turn(heading, Math.atan2(direction.x, direction.z))
        const rate =
          (sliding ? kit.slideTurn : kit.turn * Math.max(0, 1 - Math.max(0, Math.abs(delta) - Math.PI / 2))) *
          wish.length()
        const angle = heading + clamp(delta, -dt * rate, dt * rate)
        a.vel.x = lateral * Math.sin(angle)
        a.vel.z = lateral * Math.cos(angle)
      }
      if (a.ground) {
        const braking = wish.lengthSq() < .01 || a.vel.x*wish.x+a.vel.z*wish.z < 0
        const drag = sliding ? (a.id === 1 ? .32 : R.slideDrag) : R.friction * (braking ? 1.45 : 1)
        const friction = Math.exp(-drag * dt)
        a.vel.x *= friction
        a.vel.z *= friction
      }
      const onIce = a.ground && c.sprint && this.ice.some(tile => Math.abs(tile.p.y - a.p.y) < .26 && Math.hypot(tile.p.x - a.p.x, tile.p.z - a.p.z) < .72)
      if (onIce && speedBefore >= kit.sprint - .05) a.sprintBlend = 1
      const speed = (onIce ? 1.16 : 1) * (kit.walk + (kit.sprint-kit.walk)*a.sprintBlend) * (a.slow > 0 ? 0.6 : 1) * (a.guard > 0 ? 0.76 : 1) * this.wade(a)
      const add = clamp(
        speed - (a.vel.x * direction.x + a.vel.z * direction.z),
        0,
        (a.ground ? kit.groundAccel : kit.airAccel) * dt,
      )
      if (!sliding) {
        a.vel.x += wish.x * add
        a.vel.z += wish.z * add
      }
      const len = Math.hypot(a.vel.x, a.vel.z),
        cap = sliding ? Math.max(speedBefore, kit.cap) : kit.cap
      if (a.ground && !sliding && wish.lengthSq() < .01 && len < .12) a.vel.x = a.vel.z = 0
      if (len > cap) {
        a.vel.x *= cap / len
        a.vel.z *= cap / len
      }
    }
    const colliders = this.geo,
      height = a.sliding > 0 ? 1.05 : R.height
    const launchingRamp = a.id===2 && a.vaultFX>0 && a.vel.y>0
      ? this.walls.find(w=>w.ramp && w.ramp.age<.20 && w.owner===a.id)?.ramp : undefined
    // Temporary geometry can appear around a fighter. Never let it hold them in place.
    const overlapping = (b: Solid) => contains(b, a.p.x, a.p.z, R.radius) && a.p.y < b.top - 0.018 && a.p.y + height > b.base + 0.015
    const enclosing = this.walls.length ? this.cover.filter(overlapping) : []
    for (const k of ['x', 'z'] as const) {
      const prev = a.p[k],
        bound = k === 'x' ? bounds.x : bounds.z
      a.p[k] = clamp(prev + a.vel[k] * dt, -bound + R.radius, bound - R.radius)
      let step = a.p.y,
        stairStep = false,
        blocked = false
      for (const b of colliders) {
        if (
          enclosing.includes(b) ||
          !contains(b, a.p.x, a.p.z, R.radius) ||
          a.p.y >= b.top - 0.018 ||
          a.p.y + height <= b.base + 0.015
        )
          continue
        // A low riser is a step for a fighter on its feet, and for one in the air over the step below it, so
        // hopping or sliding up stairs keeps its speed. A ledge well above the surface below is still a wall.
        const ramp = launchingRamp?.steps.includes(b) && b.top - a.p.y < .46
        const riser = b.top - a.p.y < .24 && (a.ground || b.top - a.groundY < .24)
        if ((riser || ramp) &&
          !colliders.some(c => c.base > a.p.y + 0.1 && c.base < b.top + height && c.top > b.top && contains(c, a.p.x, a.p.z, R.radius))) {
          step = Math.max(step, b.top)
          if (!a.ground && !ramp) stairStep = true
        } else {
          blocked = true
          break
        }
      }
      if (blocked) {
        a.p[k] = prev
        a.vel[k] = 0
      } else {
        // Smooth a mid-hop stair step on screen the way a grounded one is.
        if (stairStep) a.stairOffset = clamp(a.stairOffset + a.p.y - step, -0.25, 0.25)
        a.p.y = step
      }
    }
    if(a.rail && Math.hypot(a.p.x-initialX,a.p.z-initialZ)<a.rail.speed*dt*.42) {
      a.rail=null
      a.ride=a.glide=0
    }
    if(a.rail && a.id===1) {
      const bank=a.rail
      const target=.28+.42*Math.abs(a.surfaceNormal.x*a.surfaceNormal.z)*2
      a.bankHeight+=clamp(target-a.bankHeight,-3*dt,3*dt)
      const last=this.ice[this.ice.length-1]
      if(!last?.bank || Math.hypot(last.p.x-a.p.x,last.p.z-a.p.z)>.31) {
        if(this.ice.length>=48)this.ice.shift()
        this.ice.push({p:v(a.p.x,bank.base+a.bankHeight,a.p.z),yaw:Math.atan2(a.vel.x,a.vel.z),life:R.iceLife,
          bank:a.bankHeight,nx:a.surfaceNormal.x,nz:a.surfaceNormal.z})
      }
    }
    const py = a.p.y
    const floating = a.id === 0 && !a.onLiftArc && (c.jump || a.ride > 0 || a.vel.y < -4)
    const extending = a.normalJump && c.jump && a.vel.y > 0
    const gravityScale = floating ? (c.jump ? .67 : .71) : extending ? .89 : 1
    a.vel.y -= R.gravity * gravityScale * dt
    let y = py + a.vel.y * dt
    const surface = this.floor(a.p.x, a.p.z, py + .032, R.radius - .035, py + (a.ground ? .23 : .032))
    if (a.vel.y > 0) {
      for (const b of colliders)
        if (contains(b, a.p.x, a.p.z, R.radius) && py + height <= b.base + 0.02 && y + height >= b.base) {
          y = b.base - height
          a.vel.y = 0
        }
    }
    const landingSpeed = -a.vel.y
    const wasGrounded = a.ground
    // Follow shallow descending steps without repeatedly dropping into the airborne state.
    const snap = wasGrounded ? 0.2 : 0.016
    a.ground = y <= surface + snap && a.vel.y <= 0
    if (a.ground && !wasGrounded && landingSpeed > 3) {
      a.landingAge = 0
      a.landingLoad = clamp(landingSpeed/11,0,1)
      this.emit('land', a.id)
    }

    if (a.ground) {
      a.normalJump = false
      a.onLiftArc = false
      y = surface
      a.vel.y = 0
    }
    a.airborneAge = a.ground ? 0 : a.airborneAge + dt
    a.p.y = Math.max(0, y)
    a.stairOffset *= Math.exp(-dt * 15)
    if (a.ground && wasGrounded) a.stairOffset = clamp(a.stairOffset + initialY - a.p.y, -0.25, 0.25)
    if (a.ground && a.glide > 0 && !a.rail) {
      const last = this.ice[this.ice.length - 1]
      if (!last || last.p.distanceToSquared(a.p) > .42) {
        if (this.ice.length >= 48) this.ice.shift()
        this.ice.push({ p: a.p.clone(), yaw: Math.atan2(a.vel.x, a.vel.z), life: R.iceLife })
      }
    }
    a.groundY = surface
    if (a.ground && !a.sliding && !a.ride && !a.glide) {
      const distance = Math.hypot(a.p.x-initialX, a.p.z-initialZ)
      a.strideLength = 1.32 + Math.min(distance/dt,kit.cap)*.235
      a.stride += distance * (Math.PI*2/a.strideLength)
    }
  }
  counter(defender: Fighter, attacker: Fighter, impact?: Vec) {
    if (defender.counterSpent) return
    defender.counterSpent = true
    defender.counterFX = .42
    defender.counterPoint.copy(impact || defender.p.clone().addScaledVector(axis(defender.yaw), .63).add(v(0, 1, 0)))
    defender.ultimate = Math.min(100, defender.ultimate + 15)
    if (defender.id === 1) defender.energy = Math.min(R.energy, defender.energy + 10)
    if (defender.id === 3) {
      defender.flareCharges = Math.min(2, defender.flareCharges + 1)
      if (defender.flareCharges === 2) defender.flareRefill = 0
      defender.mobilityCD = 0
    }
    this.emit('counter', defender.id, attacker.id, kits[defender.id].counter, defender.p)
  }
  guardingFrom(defender: Fighter, origin: Vec) {
    const dx = origin.x - defender.p.x, dz = origin.z - defender.p.z
    const distance = Math.hypot(dx,dz)
    return defender.guard > 0 && (distance < .032 ||
      dx * Math.sin(defender.yaw) + dz * Math.cos(defender.yaw) > -.05 * distance)
  }
  damage(src: Fighter, dst: Fighter, amount: number, push: Vec, slow = 0, kind = '', element = -1, origin = src.p) {
    if (dst.hp <= 0 || dst.safe > 0 || dst.dash > 0.08 || this.ended) return
    const toward = origin.clone().sub(dst.p)
    toward.y = 0
    toward.normalize()
    if (this.guardingFrom(dst,origin)) {
      const perfect = dst.guard > R.guardTime - R.perfect
      const strong = kits[dst.id].beats === element
      const weak = element >= 0 && kits[element].beats === dst.id
      if (strong) this.counter(dst, src)
      else this.emit('block', dst.id, src.id, perfect ? 'Perfect guard' : weak ? 'Guard pressured' : 'Block', dst.p)
      amount *= perfect ? 0 : strong ? 0.06 : weak ? 0.56 : 0.28
      push.multiplyScalar(strong ? 0 : weak ? 0.55 : 0.2)
      slow *= weak && !perfect ? 0.4 : 0
      if (dst.id === 3 && src.p.distanceTo(dst.p) < 2.2) src.vel.addScaledVector(toward, 3)
      if (perfect) return
    } else if (element >= 0 && kits[element].beats === dst.id) {
      amount *= R.advantage
    }
    src.ultimate = Math.min(100, src.ultimate + Math.min(dst.hp,amount) * .32)
    const focused = dst.threat===src.id && dst.threatTime>0
    dst.hp = Math.max(0, dst.hp - amount)
    if (src !== dst) {
      dst.lastHitBy = src.id
      dst.lastHitAt = this.time
    }
    dst.threat = src.id
    dst.threatTime = 1.55
    if (!this.isHuman(dst.id) && dst.hp > 0 && dst.hp <= dst.maxHealth*.40 && (focused || dst.hp <= dst.maxHealth*.18) && src.hp>S[dst.id].basicDamage && this.time >= dst.breakawayUntil && dst.p.distanceToSquared(src.p) <= 9*9) {
      dst.retreatFrom = src.id
      dst.breakawayUntil = dst.retreatUntil = this.time + .95
      dst.pursuitUntil = 0
      dst.brain = 0
    }
    dst.flash = 0.15
    const scale = kits[dst.id].recoil / (1 + dst.cc * 0.8)
    if (push.lengthSq() > 1 || slow) {
      dst.vel.addScaledVector(push, scale)
      if (push.y * scale > 0.7) dst.ground = false
      dst.slow = Math.max(dst.slow, slow / (1 + dst.cc * 0.8))
      dst.cc = Math.min(4, dst.cc + 1)
      dst.ccClock = R.ccWindow
    }
    if (src.p.distanceTo(dst.p) < 17) {
      src.engageUntil = this.time + 3
      dst.engageUntil = this.time + 3
    }
    this.emit('hit', src.id, dst.id, kind, dst.p)
    if (dst.hp <= 0) {
      dst.dead = R.respawn
      dst.deaths++
      dst.cast = null
      dst.guard = dst.ride = 0
      src.score++
      this.emit('frag', src.id, dst.id, kind, dst.p)
      if (src.score >= this.limit) this.ended = true
    }
  }
  protectedLine(a: Fighter, target: Fighter) {
    return this.los(a.p.clone().add(v(0, 1, 0)), target.p.clone().add(v(0, 0.86, 0)))
  }
  actions(a: Fighter, c: Input) {
    if (c.guard && a.guardCD <= 0 && a.energy >= R.guardCost) {
      a.energy -= R.guardCost
      a.counterSpent = false
      a.guard = R.guardTime
      a.guardCD = R.guardCooldown
      this.emit('guard', a.id)
      if (a.id === 2 && a.ground) {
        const dir = axis(a.yaw),
          p = a.p.clone().addScaledVector(dir, 1.2),
          side = Math.abs(dir.z) > Math.abs(dir.x)
        const wall = {
          x: p.x,
          z: p.z,
          w: side ? 4.2 : 0.62,
          d: side ? 0.62 : 4.2,
          top: a.p.y + .55,
          rise: 0,
          base: a.p.y,
          life: R.wallLife,
          owner: a.id,
        }
        // The folded ramp reaches about 1.9 m either side of the wall and 1.86 m up; leave head height above it.
        const footprint = { ...wall, w: wall.w + (side ? 0 : 4), d: wall.d + (side ? 4 : 0) }
        const headroom = wall.base + 1.86 + R.height + 0.1
        if (
          !this.fighters.some(
            (b) => b.hp > 0 && b.p.y < wall.base + 2.45 && b.p.y + R.height > wall.base && contains(wall, b.p.x, b.p.z, R.radius),
          ) &&
          !solids.some((b) => b.base > wall.base + 0.3 && b.base < headroom &&
            Math.abs(b.x - footprint.x) < (b.w + footprint.w) / 2 && Math.abs(b.z - footprint.z) < (b.d + footprint.d) / 2)
        ) {
          this.walls = this.walls.filter(w => w.owner !== a.id)
          this.walls.push(wall)
        }
      }
    }
    // Fault Stomp strikes through the ground, so Earth needs footing for it, as for Shale Ridge.
    const footing = a.id !== 2 || a.ground
    const surge = footing && c.ultimate && a.ultimate >= 100
    if (!a.cast && footing && (surge || (c.signature && a.signatureCD <= 0 && a.energy >= S[a.id].energy))) {
      if (surge) {
        a.ultimate = 0
        this.emit('ultimate', a.id, undefined, S[a.id].move)
      } else a.energy -= S[a.id].energy
      a.safe = 0
      a.signatureCD = S[a.id].cooldown
      a.cast = {
        surge,
        // Enter the player clip just before contact. Effects and damage share this clock.
        age: this.isHuman(a.id) ? S[a.id].release - R.playerSignatureStartup : 0,
        origin: a.p.clone(),
        yaw: a.yaw,
        pitch: a.pitch,
        locked: false,
        blocked: false,
        hits: new Set(),
      }
      this.emit('cast', a.id)
      return
    }
    if (a.cast && a.cast.age < S[a.id].release + (this.isHuman(a.id) ? .10 : .23)) return
    if (c.melee && a.meleeCD <= 0) {
      a.safe = 0
      a.meleeCD = R.meleeCadence
      a.combo = a.comboClock > 0 ? (a.combo + 1) % 3 : 0
      a.comboClock = R.comboWindow
      a.gesture = 0.2
      const f = axis(a.yaw)
      for (const b of this.fighters) {
        if (b === a || b.hp <= 0) continue
        const d = b.p.clone().sub(a.p)
        if (d.length() <= R.meleeReach && d.normalize().dot(f) > R.meleeArc && this.protectedLine(a, b))
          this.damage(
            a,
            b,
            R.meleeDamage[a.combo],
            f.clone().multiplyScalar(a.combo === 2 ? 4 : 0.4),
            0,
            'Combo',
          )
      }
      this.emit('melee', a.id)
    } else if (c.quick && a.shotCD <= 0) {
      if (!beginTechnique(this, a)) return
      a.safe = 0
      a.shotCD = S[a.id].basicRate * (a.charge > 0 ? R.chargeCadence : 1)
      if (!this.isHuman(a.id) && ++a.burst >= [3, 3, 3, 3][a.id]) {
        a.burst = 0
        a.burstWait = 0.82
      }
      this.emit('technique', a.id, undefined, S[a.id].basic)
    }
  }
  castStep(a: Fighter, dt: number) {
    const c = a.cast
    if (!c) return
    const conf = S[a.id],
      before = c.age - conf.release
    c.age += dt
    const t = c.age - conf.release
    if (!c.locked) {
      c.origin.copy(a.p)
      c.yaw = a.yaw
      c.pitch = a.id === 0 || a.id === 3 ? a.pitch : 0
      if (a.id === 1 || a.id === 2) c.origin.y = this.floor(a.p.x, a.p.z, a.p.y + 0.12)
      if (t >= 0) {
        c.locked = true
        this.emit('release', a.id)
      }
    }
    if (t >= 0 && !c.blocked) {
      const rot = new Quaternion().setFromEuler(new Euler(-c.pitch, c.yaw, 0, 'YXZ')),
        inv = rot.clone().invert()
      const anchor = this.anchors[a.id],
        air = a.id === 0,
        water = a.id === 1,
        earth = a.id === 2
      const travel = (u: number) =>
        air
          ? conf.range * clamp(u / (0.86 * 0.8), 0, 1)
          : earth
            ? clamp(u * 5.9, 0, conf.range)
            : clamp(3.9 * u - 0.9 * u * u, 0, conf.range)
      const life = air ? 0.86 : water ? 1.05 : earth ? 1.35 : 0.76
      const localOrigin = water ? v(0, 0.28, 0.22) : earth ? v(anchor.x, 0.29, anchor.z) : anchor.clone()
      const origin = localOrigin.clone().applyQuaternion(rot).add(c.origin)
      const wave = water ? waterFrames[Math.min(64, Math.round(c.age * 40))] : null
      const reach = water ? Math.max(0.2, ...wave!.map((b) => (b ? b[5] : 0))) : travel(t)
      const tip = origin.clone().addScaledVector(facing(c.yaw, c.pitch), reach)
      const cap = coverFraction(origin, tip, this.cover)
      if (t <= life)
        for (const b of this.fighters) {
          if (b === a || b.hp <= 0 || c.hits.has(b.id)) continue
          const p = b.p
            .clone()
            .add(v(0, b.sliding > 0 ? 0.56 : 0.85, 0))
            .sub(c.origin)
            .applyQuaternion(inv)
          let hit = false
          if (water) {
            hit = wave!.some(
              (box) =>
                box &&
                p.x >= box[0] - 0.26 &&
                p.x <= box[1] + 0.26 &&
                p.z >= box[4] - 0.25 &&
                p.z <= box[5] + 0.25 &&
                p.y + 0.65 >= box[2] &&
                p.y - 0.84 <= box[3],
            )
          } else if (earth) {
            hit =
              Math.abs(p.x - anchor.x) < 0.83 &&
              p.z >= anchor.z - 0.15 &&
              p.z <= anchor.z + travel(t) + 0.34 &&
              p.y < 1.95 &&
              p.y > -0.1
          } else {
            const k = travel(Math.max(0, before)),
              j = travel(t),
              z = p.z - anchor.z,
              near = clamp(z, k, j)
            const dx = p.x - anchor.x - (air ? 0 : 0.09 * j),
              dy = Math.max(0, Math.abs(p.y - anchor.y - (air ? 0 : 0.085 * j - 0.13 * t * t)) - 0.55)
            hit = dx * dx + dy * dy + (z - near) ** 2 < (air ? 0.76 : 0.57) ** 2
          }
          if (hit && this.los(origin, b.p.clone().add(v(0, 0.78, 0)))) {
            c.hits.add(b.id)
            const push = axis(c.yaw).multiplyScalar(conf.impulse)
            push.y = conf.lift
            this.damage(a, b, conf.damage * (c.surge ? 1.55 : 1), push.multiplyScalar(c.surge ? 1.65 : 1), water ? 0.9 : 0, (c.surge ? 'Surge · ' : '') + conf.move, a.id, origin)
            if (a.id === 3 && b.id === 1 && !b.safe && b.dash <= .08 && this.guardingFrom(b,origin)) {
              c.blocked = true
              c.hits.add(-1)
              break
            }
          }
        }
      if (air && cap <= 1 && !c.blocked && cap < coverFraction(origin,tip)) {
        const wall = this.walls.find(w=>segmentBox(origin,tip,w)===cap)
        if(wall && this.fighters[wall.owner].guard > 0)
          this.counter(this.fighters[wall.owner],a,origin.clone().lerp(tip,cap))
      }
      if (cap <= 1 || t > life) {
        if (a.id === 3 && !c.hits.has(-1) && this.hazards.length < 4) {
          const p = origin.clone().lerp(tip, Math.min(1, cap) * 0.96)
          p.y = this.floor(p.x, p.z, p.y + 0.1) + 0.035
          this.hazards.push({ p, life: 1.1, owner: a.id, ticks: [0, 0, 0, 0] })
        }
        if (cap <= 1) c.blocked = true
        // Record the end of collision travel independently of the lingering effect.
        if (a.id === 3 && !c.blocked) c.hits.add(-1)
      }
    }
    if (c.age >= conf.clip) a.cast = null
  }
  private escapeGoal(a: Fighter, threat: Fighter, supplyGoal: Vec) {
    const away = a.p.clone().sub(threat.p).setY(0)
    if (away.lengthSq() < .001) away.copy(axis(a.yaw)).negate()
    away.normalize()
    const origin = a.p.clone().add(v(0,.8,0))
    const enemyEye = threat.p.clone().add(v(0,R.eye,0))
    const towardSupply = supplyGoal.clone().sub(a.p).setY(0).normalize()
    let best = -Infinity
    let goal = a.p.clone()
    for (const angle of [0,.50,-.50,1.0,-1.0,1.58,-1.58,2.12,-2.12]) {
      const direction = away.clone().applyAxisAngle(v(0,1,0),angle)
      const end = origin.clone().addScaledVector(direction,8)
      end.x=clamp(end.x,-bounds.x+.55,bounds.x-.55)
      end.z=clamp(end.z,-bounds.z+.55,bounds.z-.55)
      const fraction=coverFraction(origin,end,this.cover)
      const clear=Math.max(0,Math.min(1,fraction-.06))
      const point=origin.clone().lerp(end,clear)
      const score=point.distanceTo(threat.p) + .35*point.distanceTo(origin)
        + (this.los(enemyEye,point)?0:3.2) + .8*direction.dot(towardSupply)
      if(score>best){best=score;goal=point}
    }
    return goal.setY(a.p.y)
  }

  private supplyRun(a: Fighter, target: Fighter, visible: boolean) {
    const current = this.pickups[a.supplyTarget]
    const useful = (kind: string) => kind === 'health' ? a.hp < a.maxHealth * .45 :
      kind === 'energy' ? a.energy < 26 : a.charge <= 0
    const outside = Math.abs(a.p.x) > 8 || Math.abs(a.p.z) > 12
    const combatRange = outside ? 17 : 6
    const finishingDistance = current ? Math.hypot(current.x - a.p.x, current.z - a.p.z, current.y - a.p.y) : Infinity
    const nearbyDuel = visible && Math.abs(target.p.y - a.p.y) < 3.3 && a.p.distanceTo(target.p) < combatRange
    if (a.hp > 27 && finishingDistance > 2.4 && (nearbyDuel || a.engageUntil > this.time || a.charge > 0)) {
      a.supplyTarget = -1
      return
    }
    if (current && this.time >= a.supplyUntil) {
      a.avoidSupply = a.supplyTarget
      a.retrySupply = this.time + 5
    }
    if (current && current.wait === 0 && this.time < a.supplyUntil && useful(current.kind)) return current
    a.supplyTarget = -1
    if (visible && target.hp < 32 && a.p.distanceTo(target.p) < 6 && a.hp > 38) return
    let best = -Infinity
    for (const [i, p] of this.pickups.entries()) {
      if (p.wait > 0 || !useful(p.kind) || (i === a.avoidSupply && this.time < a.retrySupply)) continue
      const site = v(p.x, p.y, p.z), entry = approach(a.p, site)
      const travel = a.p.distanceTo(entry) + entry.distanceTo(site) * 0.65
      // A kit on a live firing lane can be contested immediately after collection.
      const rivalDistance = Math.min(...this.fighters.filter(b => b !== a && b.hp > 0).map(b => b.p.distanceTo(site)))
      const value = p.kind === 'health' ? 48 + (55 - a.hp) * 0.8 :
        p.kind === 'energy' ? 37 : 43
      const score = value - travel * 0.82 - Math.abs(rivalDistance - 6) * 0.32
      if (score > best) { best = score; a.supplyTarget = i }
    }
    if (a.supplyTarget >= 0) {
      a.supplyUntil = this.time + 8
      return this.pickups[a.supplyTarget]
    }
  }
  private beginPursuit(a: Fighter) {
    if (this.isHuman(a.id) || a.target < 0 || a.hp < a.maxHealth*.4 || this.time < a.retreatUntil) return
    a.pursuitTarget = a.target
    a.pursuitUntil = this.time + 3.1
  }

  private planTraversal(a: Fighter, c: Input, target: Fighter, walk: Vec, directPursuit: boolean, escaping: boolean, distance: number) {
    a.surfaceGoal = undefined
    if (this.time < a.breakawayUntil) a.surfaceExit.copy(walk)
    if (!escaping && a.pursuitUntil > this.time && directPursuit && distance < S[a.id].range + 3 && a.signatureCD <= .4) return
    const wantsRoute = escaping || (!c.signature && distance > 3.8 && distance < 25)
    const reserve = escaping ? 0 : S[a.id].energy
    if (!wantsRoute || a.cast || this.time < a.nextSurfaceRun || a.energy < 13 + reserve) return

    // Keep the route in world space while tracking an opponent with the camera.
    if (escaping || !directPursuit) a.surfaceExit.copy(walk)
    else a.surfaceExit.copy(target.p).addScaledVector(target.vel, .16).sub(a.p)
    a.surfaceExit.setY(0).normalize()
    if (a.id === 2) {
      const readyToFold = this.walls.some(w => w.owner === a.id && !w.ramp && Math.hypot(w.x-a.p.x, w.z-a.p.z) < 2.2)
      if (a.ground && a.mobilityCD <= 0 && !readyToFold && a.guardCD <= 0 && a.energy >= R.guardCost + 13 + reserve && distance < 17) {
        c.guard = true
        c.mobility = c.jump = false
      }
      return
    }
    if (a.mobilityCD >= .35 || (a.id === 3 && !a.flareCharges) || (a.id === 1 && !a.ground)) return
    const face = nearbyFace(this.geo, a.p, 3.8)
    if (!face) return
    // Approach a wall that follows the exit or can carry the bot around a blind corner.
    const along = Math.abs(face.nz * a.surfaceExit.x - face.nx * a.surfaceExit.z)
    const away = face.nx * a.surfaceExit.x + face.nz * a.surfaceExit.z
    if ((along > .38 || !directPursuit) && (away < .62 || face.distance < .82)) {
      a.surfaceGoal = face.box
      c.mobility = c.dodge = c.slide = c.jump = false
    }
  }
  private steerTraversal(a: Fighter,intent: Input,path: Vec) {
    // Give a completed maneuver time to turn into an attack before looking for another wall.
    if(a.kickFX>0 || a.rail || (a.id===2 && a.vaultFX>0))
      a.nextSurfaceRun=this.time+(a.id===3?1.7:1.1)
    let vaultAim: Vec | undefined
    if(!a.cast && a.id===2 && a.ground && a.mobilityCD<=0){
      const wall=this.walls.find(w=>w.owner===a.id && !w.ramp && w.life>.2 && Math.hypot(w.x-a.p.x,w.z-a.p.z)<2.22)
      if(wall){
        vaultAim=v(wall.x-a.p.x,0,wall.z-a.p.z)
        path.copy(a.surfaceExit.lengthSq() ? a.surfaceExit : vaultAim).normalize()
        intent.mobility=axis(a.yaw).dot(vaultAim)>.28
        intent.guard=intent.jump=intent.dodge=false
      }
    }
    if(a.rail){
      const n=faceAt(a.rail.box,a.p.x,a.p.z)
      if(n){
        path.set(n.nz*a.rail.direction,0,-n.nx*a.rail.direction)
        if(path.dot(a.surfaceExit)<-.32)path.set(n.nx,0,n.nz)
      }
      intent.sprint=true;intent.mobility=false
      const foe=this.fighters[a.target]
      intent.jump=a.id===0 && !!foe && foe.p.distanceTo(a.p)<3 && this.time>=a.retreatUntil
    }else if(a.surfaceGoal && !a.cast && !intent.signature && this.time >= a.unstickUntil){
      const f=faceAt(a.surfaceGoal,a.p.x,a.p.z)
      if(f && f.distance<4.4){
        const tangent=f.nz*a.surfaceExit.x-f.nx*a.surfaceExit.z
        const sign=Math.sign(tangent)||1
        const inward=a.id===3?.72:f.distance>1?.62:.17
        path.set(sign*f.nz-inward*f.nx,0,-sign*f.nx-inward*f.nz).normalize()
        intent.sprint=true;intent.jump=intent.dodge=intent.slide=false
        intent.mobility=f.distance<(a.id===3?1.65:a.id===0?.75:1.02) && a.mobilityCD<=0
      }
    }
    // Contact lasts fewer ticks than a normal aiming decision, especially on a glancing flare.
    if(a.kickWindow>0)intent.jump=!!nearbyFace(this.geo,a.p,.74) && !a.jumpHeld
    return vaultAim
  }
  private lineUpSignature(a: Fighter, target: Fighter, intent: Input, path: Vec, aim: Vec) {
    const style = S[a.id]
    const distance = a.p.distanceTo(target.p)
    const following = a.pursuitTarget === target.id && (this.time - (a.cast?.age || 0) < a.pursuitUntil) &&
      this.time >= a.retreatUntil && a.hp >= a.maxHealth*.4 &&
      target.hp > 0 && target.safe <= 0 && distance < 17 && this.protectedLine(a,target)
    let intercept = false
    const strikeReady = a.cast || (a.signatureCD < .25 && a.energy >= style.energy) || a.ultimate >= 100
    if (following && strikeReady && !a.cast?.locked) {
      const relative = target.p.clone().sub(a.p)
      const heading = relative.clone().setY(0).normalize()
      const closing = a.vel.clone().sub(target.vel).dot(heading)
      // Start the windup on the approach, with enough ground to meet the moving target.
      const reach = style.range + clamp(closing*.7,0,7)*style.release
      intercept = distance < reach && (a.id !== 2 || (a.ground && Math.abs(relative.y)<1.5))
      if (a.cast || distance < style.range+4) {
        const anchor = this.anchors[a.id]
        const flight = clamp((distance-anchor.z)/[5.7,7,5.9,3.9][a.id],.04,.43)
        const lead = target.vel.clone().multiplyScalar(flight).clampLength(0,2.1)
        aim.copy(relative).add(lead)
        aim.y = relative.y + .85 - ((a.id===0 || a.id===3) ? anchor.y : .85)
        // The stomp breaks ground off the planted foot, to the side of the rig center.
        aim.x -= Math.cos(a.yaw)*anchor.x
        aim.z += Math.sin(a.yaw)*anchor.x
        // Leave a bank or ride on the near side of the target instead of circling past the shot.
        if (a.rail && distance<style.range+1 && closing>3) {
          path.copy(a.surfaceNormal)
          intent.jump=false
        } else if (!a.rail && a.kickWindow<=0) {
          const gap=relative.clone().setY(0).addScaledVector(target.vel.clone().setY(0),.18)
          const standOff = [1.55,1.7,1.55,1.25][a.id]
          const desired=gap.clone().normalize().multiplyScalar(clamp((gap.length()-standOff)*3,-4,kits[a.id].sprint))
          desired.addScaledVector(target.vel.clone().setY(0),.65)
          path.copy(desired).multiplyScalar(1/kits[a.id].sprint).clampLength(0,1)
          intent.slide=intent.jump=intent.mobility=intent.dodge=false
          intent.sprint=gap.length()>standOff+1.4
        }
      }
    }
    return intercept
  }
  bot(a: Fighter, dt: number): Input {
    a.brain -= dt
    // Notice a blocked push between decisions instead of waiting out slow reactions.
    const pushing = a.travel.lengthSq() > .09 && !a.cast && a.guard <= 0 && this.time >= a.unstickUntil
    a.blockedTime = pushing && a.p.distanceTo(a.blockedAt) < .004 ? a.blockedTime + dt : 0
    a.blockedAt.copy(a.p)
    if (a.blockedTime > .4) {
      a.brain = 0
      a.stuck = Math.max(a.stuck, 1)
      a.blockedTime = 0
    }
    const diff = difficulties[this.difficulty]
    if (a.brain <= 0) {
      a.brain = diff.reaction * (0.85 + this.rand() * 0.48)
      const foes = this.fighters
        .filter((b) => b !== a && b.hp > 0)
        .sort((u, b) => u.p.distanceToSquared(a.p) - b.p.distanceToSquared(a.p))
      const challenger =
        a.threatTime > 0
          ? foes.find(
              (b) =>
                b.id === a.threat &&
                b.p.distanceToSquared(a.p) < R.quickRange ** 2 &&
                this.protectedLine(a, b),
            )
          : undefined
      const nearest = foes.find((b) => this.protectedLine(a, b))
      const current = foes.find((b) => b.id === a.target)
      const keep = current && nearest && current.p.distanceTo(a.p) < nearest.p.distanceTo(a.p) + 2.5 && this.protectedLine(a, current)
      const finishing = a.cast && a.cast.age < S[a.id].release + 0.44
      const pursued = foes.find(foe => foe.id === a.pursuitTarget)
      const keepPursuing = pursued && a.pursuitUntil > this.time && a.hp >= a.maxHealth*.4 &&
        a.retreatUntil <= this.time && pursued.safe <= 0 && a.p.distanceTo(pursued.p) < 17 &&
        this.protectedLine(a,pursued)
      const target = (finishing && current) || (keepPursuing && pursued) || challenger || (keep ? current : nearest) || foes[0]
      const c = empty()
      a.wish = c
      if (!target) {
        a.target = -1
        a.travel.set(0, 0, 0)
        return c
      }
      a.target = target.id
      const distance = a.p.distanceTo(target.p),
        visible = this.protectedLine(a, target)
      const supply = this.supplyRun(a, target, visible)
      const canFinish = target.hp <= S[a.id].basicDamage && a.shotCD < .22 && distance < S[a.id].quickReach && target.safe<=0
      const pressedHard = !canFinish && visible && distance<10 && a.hp<a.maxHealth*.40 && (a.threatTime>0 || a.hp<28)
      if (pressedHard) {
        a.retreatUntil = Math.max(a.retreatUntil,this.time + .9)
        a.pursuitUntil = 0
      }
      const escaping = this.time<a.retreatUntil
      let goal = approach(a.p, supply ? v(supply.x, supply.y, supply.z) : target.p)
      if (
        a.p.y < 0.24 &&
        goal.y < 0.24 &&
        !this.los(a.p.clone().add(v(0, 1, 0)), goal.clone().add(v(0, 1, 0)))
      )
        goal = groundWaypoint(a.p, goal)
      if (this.time < a.breakawayUntil && this.fighters[a.retreatFrom]?.hp>0) {
        goal = this.escapeGoal(a,this.fighters[a.retreatFrom],supply ? goal : a.p)
      } else if(escaping && !supply){
        const away=a.p.clone().sub(target.p).setY(0).normalize()
        goal=a.p.clone().addScaledVector(away,7)
        goal.x=clamp(goal.x,-bounds.x+1,bounds.x-1)
        goal.z=clamp(goal.z,-bounds.z+1,bounds.z-1)
      }
      const direct = goal.clone().sub(a.p)
      direct.y = 0
      direct.normalize()
      let best = -Infinity,
        walk = direct.clone()
      // Probe short routes around cover. Bots jump low cover and follow the stair lane.
      for (const angle of [0, 0.65, -0.65, 1.18, -1.18, 1.62, -1.62, 2.35, -2.35, Math.PI]) {
        const d = direct.clone().applyAxisAngle(v(0, 1, 0), angle),
          probe = a.p.clone().addScaledVector(d, 1.05)
        const body = this.geo.find(
          (s) => contains(s, probe.x, probe.z, 0.3) && s.top > a.p.y + 0.26 && s.base < a.p.y + 1.58,
        )
        let walkable = false
        if (a.ground && body && sideSteps.has(body)) {
          let height = a.p.y
          for (let n = 1; n <= 4; n++)
            height = this.floor(a.p.x + d.x * n * 0.2625, a.p.z + d.z * n * 0.2625, height + 0.23, R.radius)
          walkable = height >= body.top - 0.02
        }
        let score = d.dot(direct) - (body && !walkable ? (body.top - a.p.y < 1.9 ? 0.85 : 4) : 0)
        if (Math.abs(probe.x) > bounds.x - 0.4 || Math.abs(probe.z) > bounds.z - 0.4) score -= 5
        if (score > best) {
          best = score
          walk = d
        }
      }
      a.aimVisible = visible
      a.aimError = diff.aim * (this.rand() * 2 - 1)
      const forward = visible ? target.p.clone().sub(a.p) : walk.clone()
      forward.y = 0
      forward.normalize()
      const right = v(-forward.z, 0, forward.x)
      c.x = walk.dot(right) * diff.pace
      c.z = walk.dot(forward) * diff.pace
      c.sprint = this.time < a.breakawayUntil || distance > 6 || !!supply
      // Air and Fire circle at range while their signature recovers. Earth closes
      // for its finisher, and Water works the near edge of its spreading wave.
      const spacing = a.signatureCD > 0.6 ? [5.0, 3.8, 2.0, 5.4][a.id] : [3.7, 3.4, 2.6, 2.9][a.id]
      if (visible && distance < spacing + 0.9 && !supply && !escaping) {
        c.x = (Math.sin(this.time * 2 + a.id) > 0 ? 0.7 : -0.7) * diff.pace
        c.z = clamp((distance - spacing) * 0.52, -0.78, 0.58)
      }
      const canRaiseRidge = a.ground && target.p.y >= a.p.y - 0.75 && target.p.y < a.p.y + 1.45
      c.quick = visible && distance < S[a.id].quickReach + 0.25 && (a.id !== 2 || canRaiseRidge)
      c.signature = visible && (a.id !== 2 || a.ground) && distance < S[a.id].range + 0.45 && a.signatureCD <= 0 && a.energy >= S[a.id].energy
      c.ultimate = a.ultimate >= 100 && visible && distance < S[a.id].range && (a.id !== 2 || a.ground)
      c.melee = distance < 1.55
      const favored = kits[a.id].beats === target.id
      const tell = target.cast && Math.abs(target.cast.age - S[target.id].release) < 0.48 && distance < S[target.id].range + 1.6
      const quickThreat = distance < S[target.id].quickReach && (facingTarget(target, a) && (target.formTime > 0 || (favored && target.shotCD < 0.24)))
      const incoming = visible && (tell || quickThreat)
      c.guard = !!incoming && a.guardCD <= 0 && this.rand() < (favored ? 0.91 : 0.49)
      if (c.guard) c.signature = false
      c.mobility = !c.guard && ((distance > 5 && distance < 12 && this.rand() < 0.19) || (a.hp < 30 && this.rand() < 0.15))
      if (a.id === 2) {
        // Keep footing to raise ridges. Vault for elevation or to cross our own cover.
        const behindWall = this.walls.some(w => w.owner === a.id && Math.hypot(w.x-a.p.x,w.z-a.p.z) < 2.6)
        c.mobility = !a.cast && !c.guard && a.ground && (behindWall || target.p.y > a.p.y + 1.6) && distance < 12
        if (!favored && !tell && a.hp > 45) c.guard = false
      }
      c.dodge = !c.guard && !c.signature && !a.cast && !!incoming && this.rand() < 0.24
      c.slide = !a.cast && !c.mobility && a.ground && distance > 7 && distance < 15 &&
        best > 0.9 && Math.hypot(a.vel.x, a.vel.z) > 6 && this.rand() < 0.32
      c.jump = a.ground && (best < 0.7 || (!a.cast && !c.slide && !c.guard && distance > 8 && visible && this.rand() < (a.id === 0 ? 0.26 : 0.08)))
      if (a.lastPos.distanceTo(a.p) < 0.14 && distance > 2) a.stuck++
      else a.stuck = 0
      if (a.stuck > 1) {
        // Back off at an angle and hop. Alternate sides so a corner cannot catch the same escape twice.
        c.jump = true
        c.x = (a.id + a.stuck) % 2 ? 1 : -1
        c.z = a.stuck > 3 ? -0.6 : 0.45
        c.mobility = c.slide = false
        a.unstickUntil = this.time + 0.45
        a.nextSurfaceRun = Math.max(a.nextSurfaceRun, this.time + 1.2)
      }
      if (escaping && this.time < a.breakawayUntil) {
        c.x = walk.dot(right)
        c.z = walk.dot(forward)
        c.mobility = !a.rail && !a.ride && !a.glide && a.mobilityCD<=0 && (a.id!==2 || a.ground)
        c.dodge = !c.mobility && a.dodgeCD<=0 && a.dash<=0 && !a.rail && !a.glide && !a.ride
        c.slide = !c.mobility && !c.dodge && a.ground && a.vel.lengthSq()>35
      }
      a.travel.copy(forward).multiplyScalar(c.z).addScaledVector(right, c.x)
      if (this.time < a.unstickUntil) a.surfaceGoal = undefined
      else this.planTraversal(a,c,target,walk,visible && !supply,escaping,distance)
      a.lastPos.copy(a.p)
    }
    const intent = {...a.wish}
    const path=a.travel.clone()
    const vaultAim=this.steerTraversal(a,intent,path)
    const target = this.fighters[a.target]
    if (!target) return intent
    const aim = path.clone()
    if (a.aimVisible && target.hp > 0) {
      aim.copy(target.p).sub(a.p)
      const travelTime = Math.min(0.28, aim.length() / S[a.id].basicSpeed)
      const lead = travelTime * (a.id === 2 ? 1.0 : a.cast || intent.signature ? 0.22 : 0.68)
      aim.x += target.vel.x * lead
      aim.z += target.vel.z * lead
      aim.y -= 0.32
    }
    const intercept = !vaultAim && this.lineUpSignature(a,target,intent,path,aim)
    if(vaultAim)aim.copy(vaultAim)
    if(a.kickWindow>0 && a.surfaceExit.lengthSq())aim.copy(a.surfaceExit)
    const showingStrike = a.cast?.locked && a.cast.age < S[a.id].release + 0.35
    const heading = showingStrike ? a.cast!.yaw : Math.atan2(aim.x, aim.z) + a.aimError
    const error = turn(a.yaw, heading)
    const maxStep = (4.4 + 1.4 * diff.pace) * dt
    a.yaw += clamp(error * (1 - Math.exp(-11 * dt)), -maxStep, maxStep)
    const pitch = clamp(Math.atan2(aim.y, Math.hypot(aim.x, aim.z)), -0.9, 0.9)
    a.pitch += clamp((pitch - a.pitch) * (1 - Math.exp(-9 * dt)), -maxStep, maxStep)
    const forward = axis(a.yaw)
    const aligned = target.hp > 0 && Math.abs(error) < 0.34
    // A fast pass can cross the entire strike window between two navigation decisions.
    const passingStrike = a.nextSurfaceRun>this.time && !intent.guard && !vaultAim &&
      aligned && a.signatureCD<=0 && a.energy>=S[a.id].energy && (a.id!==2 || a.ground) &&
      a.p.distanceTo(target.p)<S[a.id].range+.28 && this.protectedLine(a,target)
    // Keep the planned path in world space while the fighter turns to track a duel.
    // A grounded bot sets its feet briefly for contact, then resumes the route.
    let plant = this.time>=a.breakawayUntil && a.ground && a.cast && Math.abs(a.cast.age - S[a.id].release) < 0.18 ? 0.17 : 1
    // Tidal Sweep breaks 0.3 s after the cast begins, far sooner than the other signatures.
    // A Water bot squares up first so rivals and players can read the strike and answer it.
    let signature = aligned && (intent.signature || passingStrike || (intercept && !intent.guard))
    let ultimate = aligned && intent.ultimate
    if (a.id === 1 && !a.cast) {
      const wants = signature || ultimate
      a.strikeSet = wants ? a.strikeSet + dt : 0
      if (wants && a.strikeSet < waterStrikeSet[this.difficulty]) {
        signature = ultimate = false
        plant = Math.min(plant, 0.3)
      }
    } else a.strikeSet = 0
    const repress = intent.mobility && a.mobilityHeld && a.mobilityCD <= 0 && a.dash <= 0 &&
      !a.ride && !a.glide && !a.rail && (a.id !== 3 || a.flareCharges > 0)
    return {
      ...intent,
      mobility: intent.mobility && !repress,
      x: (-forward.z * path.x + forward.x * path.z) * plant,
      z: forward.dot(path) * plant,
      quick: aligned && !showingStrike && intent.quick && a.burstWait <= 0,
      melee: aligned && intent.melee,
      signature,
      ultimate,
    }

  }
  tick(input: Input, dt = R.step) {
    if (this.ended) return
    this.time += dt
    this.remaining = Math.max(0, this.remaining - dt)
    this.walls = this.walls.filter((w) => (w.life -= dt) > 0)
    for (const wall of this.walls) if (wall.rise !== undefined && wall.rise < 1) {
      wall.rise = Math.min(1, wall.rise + dt * 9)
      wall.top = wall.base + .55 + 1.9 * wall.rise
    }
    for(const wall of this.walls) if(wall.ramp && wall.ramp.age<.16) {
      wall.ramp.age+=dt
      foldRamp(wall.ramp,wall.ramp.age/.16)
      for (const f of this.fighters) {
        if (f.hp <= 0) continue
        let lift = -Infinity
        for (const step of wall.ramp.steps)
          if (contains(step, f.p.x, f.p.z, R.radius) && f.p.y < step.top && f.p.y + R.height > step.base) lift = Math.max(lift, step.top)
        if (lift > f.p.y && lift - f.p.y <= 2.5) {
          f.p.y = lift
          f.vel.y = Math.max(f.vel.y, 0)
        }
      }
    }
    this.ice = this.ice.filter(tile => (tile.life -= dt) > 0)
    for (const p of this.pickups) p.wait = Math.max(0, p.wait - dt)
    for (const a of this.fighters) {
      if (this.ended) break
      a.previousP.copy(a.p)
      if (a.hp <= 0) {
        a.dead -= dt
        if (a.dead <= 0) this.respawn(a)
        continue
      }
      for (const k of [
        'safe',
        'threatTime',
        'liftTime',
        'sliding',
        'slideCD',
        'dash',
        'dodgeCD',
        'mobilityCD',
        'ride',
        'glide',
        'guard',
        'guardCD',
        'shotCD',
        'burstWait',
        'charge',
        'meleeCD',
        'comboClock',
        'signatureCD',
        'ccClock',
        'slow',
        'flash',
        'vaultFX',
        'kickFX',
        'kickWindow',
        'counterFX',
        'gesture',
        'formTime',
        'jumpLock',
      ] as const)
        a[k] = Math.max(0, a[k] - dt)
      if (a.id === 3 && a.flareCharges < 2) {
        a.flareRefill -= dt
        if (a.flareRefill <= 0) {
          a.flareCharges++
          a.flareRefill = a.flareCharges < 2 ? 1.9 : 0
        }
      }
      if (a.ccClock === 0) a.cc = 0
      a.energy = Math.min(R.energy, a.energy + dt * R.regen)
      const c = a.id === this.player ? input : this.inputs[a.id] ?? (map.event ? this.avoidMap(a, this.bot(a, dt)) : this.bot(a, dt))
      this.move(a, c, dt)
      this.actions(a, c)
      this.castStep(a, dt)
      for (const p of this.pickups) {
        if (p.wait > 0 || Math.abs(p.y - a.p.y) > 0.85 || Math.hypot(a.p.x - p.x, a.p.z - p.z) > 0.64)
          continue
        if (p.kind === 'health' && a.hp < a.maxHealth) {
          a.hp = Math.min(a.maxHealth, a.hp + R.healthPickup)
        } else if (p.kind === 'energy' && a.energy < 97) {
          a.energy = Math.min(100, a.energy + R.energyPickup)
        } else if (p.kind === 'charge' && a.charge <= 0) {
          a.ultimate = Math.min(100, a.ultimate + 25)
          a.charge = R.chargeDuration
          a.energy = Math.min(R.energy, a.energy + 24)
        } else continue
        p.wait = p.kind === 'charge' ? R.chargeRespawn : R.pickupTime
        this.emit('pickup', a.id, undefined, p.kind)
      }
    }
    for (let i = 0; i < 4; i++)
      for (let j = i + 1; j < 4; j++) {
        const a = this.fighters[i],
          b = this.fighters[j]
        if (a.hp <= 0 || b.hp <= 0 || Math.abs(a.p.y - b.p.y) > 1.4) continue
        const dx = b.p.x - a.p.x,
          dz = b.p.z - a.p.z,
          len = Math.hypot(dx, dz)
        if (len > 0 && len < 0.55) {
          const force = ((0.55 - len) * dt * 40) / len
          a.vel.x -= dx * force
          a.vel.z -= dz * force
          b.vel.x += dx * force
          b.vel.z += dz * force
        }
      }
    stepTechniques(this, dt)
    this.hazards = this.hazards.filter((h) => (h.life -= dt) > 0)
    for (const h of this.hazards)
      for (const a of this.fighters) {
        if (
          a.id === h.owner ||
          a.hp <= 0 ||
          this.time < h.ticks[a.id] ||
          a.p.distanceTo(h.p) > 0.85 ||
          !this.los(h.p.clone().add(v(0, 0.15, 0)), a.p.clone().add(v(0, 0.55, 0)))
        )
          continue
        h.ticks[a.id] = this.time + 0.4
        if (a.id === 1 && a.guard > 0) {
          h.life = 0
          this.counter(a, this.fighters[h.owner])
          break
        }
        this.damage(this.fighters[h.owner], a, 6, v(), 0, 'Cinders', 3, h.p)
      }
    if (map.event) this.mapEvent(dt)
    if (this.remaining <= 0) this.ended = true
  }
  /** Bots clear the tracks when the train horn sounds. */
  avoidMap(a: Fighter, c: Input) {
    const e = map.event!, st = this.mapState
    if (e.kind !== 'express' || !(st.warning || st.active) || a.p.y > 2.4 || Math.abs(a.p.z - e.z) > e.half + 1.2) return c
    const side = Math.sign(a.p.z - e.z) || 1,
      f = axis(a.yaw)
    return { ...c, z: side * f.z, x: side * f.x, sprint: true }
  }
  /** Speed multiplier for a fighter standing in floodwater (1 everywhere else). */
  wade(a: Fighter) {
    const e = map.event
    if (!e || e.kind !== 'tide' || !this.mapState.active || a.p.y > this.mapState.level + 0.05) return 1
    if (!e.zones.some((r) => Math.abs(a.p.x - r.x) < r.w / 2 && Math.abs(a.p.z - r.z) < r.d / 2)) return 1
    return a.id === 1 ? 1.22 : 0.7
  }
  /** Damage from the map itself. A rival who hit the victim in the last 4 s gets the knockout. */
  hazard(dst: Fighter, amount: number, push: Vec, kind: string) {
    if (dst.hp <= 0 || this.ended) return
    const by = dst.lastHitBy >= 0 && this.time - dst.lastHitAt < 4 ? this.fighters[dst.lastHitBy] : null
    if (by) {
      const safe = dst.safe, dash = dst.dash, guard = dst.guard
      dst.safe = dst.dash = dst.guard = 0
      this.damage(by, dst, amount, push, 0, kind, -1, dst.p)
      dst.safe = safe
      dst.dash = dash
      dst.guard = guard
      return
    }
    dst.hp = Math.max(0, dst.hp - amount)
    dst.vel.add(push)
    if (push.y > 0.7) dst.ground = false
    dst.flash = 0.15
    this.emit('hit', dst.id, dst.id, kind, dst.p)
    if (dst.hp <= 0) {
      dst.dead = R.respawn
      dst.deaths++
      dst.cast = null
      dst.guard = dst.ride = 0
      this.emit('frag', dst.id, dst.id, kind, dst.p)
    }
  }
  mapEvent(dt: number) {
    const e = map.event!, st = this.mapState
    if (e.kind === 'express') {
      const k = Math.floor((this.time + e.warn - e.first) / e.period)
      if (k < 0) return
      const start = e.first + k * e.period,
        reach = bounds.x + 12
      const warning = this.time < start
      if (warning && !st.warning) this.emit('trainWarn', -1)
      st.warning = warning
      st.active = !warning && this.time < start + e.pass
      st.z = e.z
      if (!st.active) return
      if (st.pass !== k) this.emit('train', -1)
      st.pass = k
      st.x = -reach + ((this.time - start) / e.pass) * 2 * reach
      for (const a of this.fighters) {
        if (a.hp <= 0 || a.struckBy === k || Math.abs(a.p.z - e.z) > e.half || a.p.y > 2.4 || Math.abs(a.p.x - st.x) > 6.2) continue
        a.struckBy = k
        const side = Math.sign(a.p.z - e.z) || 1
        this.hazard(a, e.damage, v(9, 7.5, side * 10), 'Express')
      }
    } else if (e.kind === 'tide') {
      const t = this.time - e.first
      const phase = t < 0 ? -1 : t % e.period
      const active = phase >= 0 && phase < e.rise
      if (active && !st.active) this.emit('tide', -1)
      st.active = active
      // The water swells in over 1.5 s and drains over 1.5 s.
      const swell = active ? Math.min(1, phase / 1.5, (e.rise - phase) / 1.5) : 0
      st.level = e.depth * Math.max(0, swell)
    } else if (e.kind === 'spotlight') {
      const window = e.windows.find(([from, to]) => this.remaining <= from && this.remaining > to)
      const active = !!window
      if (active && !st.active) this.emit('spotlight', -1)
      st.active = active
      if (!active) return
      const t = this.time * 0.23
      st.x = Math.sin(t * 1.3) * e.path.x
      st.z = Math.sin(t * 2.1 + 1) * e.path.z
      for (const a of this.fighters)
        if (a.hp > 0 && Math.hypot(a.p.x - st.x, a.p.z - st.z) < e.radius) {
          a.ultimate = Math.min(100, a.ultimate + dt * 6)
          a.energy = Math.min(R.energy, a.energy + dt * R.regen)
        }
    }
  }
}
