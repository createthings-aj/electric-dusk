import * as T from 'three'

// Secondary motion for scarves, sashes and hair: each listed bone carries a tail point that follows the body
// on a damped spring, and the bone is turned toward it. Render only: it runs after the clip, locomotion and
// procedural offsets are applied, writes nothing but the listed bones, and never reads back into the sim.
// The rest pose is the spring's equilibrium, so a fighter standing still looks exactly as authored.

export type SpringSpec = {
  bone: string
  /** Natural frequency in Hz: higher is stiffer. */
  hz: number
  /** Damping ratio: 1 settles without overshoot, lower swings more. */
  damping: number
  /** How far the tail trails behind a body running at 8 m/s, in radians. */
  trail: number
  /** Largest swing away from the rest direction, in radians. */
  limit: number
  /**
   * Long ribbons: aim by the far tip instead of the centre of mass, and swing only about the body's
   * left-right axis (lift and trail), since a ribbon that curls to both sides would throw one end forward if it twisted.
   */
  tip?: boolean
}

const STEP = 1 / 120
const v1 = new T.Vector3(),
  v2 = new T.Vector3(),
  head = new T.Vector3(),
  rest = new T.Vector3(),
  dir = new T.Vector3(),
  local = new T.Vector3(),
  inv = new T.Quaternion(),
  world = new T.Quaternion(),
  turn = new T.Quaternion(),
  part = new T.Quaternion(),
  m = new T.Matrix4(),
  side = new T.Vector3(),
  cross = new T.Vector3(),
  p = new T.Vector3()

export function springBones(mesh: T.SkinnedMesh, specs: SpringSpec[], tracked: Set<T.Object3D>) {
  const skeleton = mesh.skeleton,
    position = mesh.geometry.getAttribute('position'),
    joints = mesh.geometry.getAttribute('skinIndex'),
    weights = mesh.geometry.getAttribute('skinWeight')
  const chain = specs
    .map((spec) => {
      const index = skeleton.bones.findIndex((b) => b.name === spec.bone)
      if (index < 0) return null
      const bone = skeleton.bones[index]
      // The tail is the centre of the vertices this bone carries, in the bone's own space at bind time.
      const centre = new T.Vector3(),
        pivot = new T.Vector3(),
        far = new T.Vector3()
      let n = 0,
        near = Infinity,
        reach = 0
      for (let i = 0; i < position.count; i++)
        for (let k = 0; k < 4; k++)
          if (joints.getComponent(i, k) === index && weights.getComponent(i, k) > 0.5) {
            p.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix).applyMatrix4(skeleton.boneInverses[index])
            centre.add(p)
            n++
            if (p.lengthSq() > reach) {
              reach = p.lengthSq()
              far.copy(p)
            }
            if (p.lengthSq() < near) {
              near = p.lengthSq()
              pivot.copy(p)
            }
            break
          }
      if (!n) return null
      centre.divideScalar(n)
      // A ribbon curls, so its centre can sit on a different side from its visible end.
      if (spec.tip) centre.copy(far)
      // A piece swings about where it attaches (its vertex nearest the joint), not the joint itself:
      // Air's scarf bone sits mid-chest, below the knot at the neck.
      if (pivot.length() < 0.04) pivot.set(0, 0, 0)
      // Hair that sits close to its pivot still needs a lever long enough to read a direction from.
      if (centre.distanceTo(pivot) < 0.06) centre.sub(pivot).setLength(0.06).add(pivot)
      const k = (2 * Math.PI * spec.hz) ** 2
      return {
        ...spec,
        bone,
        tailLocal: centre,
        pivot,
        axis: centre.clone().sub(pivot).normalize(),
        length: centre.distanceTo(pivot),
        restP: bone.position.clone(),
        stiffness: k,
        friction: 2 * spec.damping * Math.sqrt(k),
        // Steady trailing offset is drag * speed / stiffness; solve for the drag that gives \`trail\` at 8 m/s.
        drag: (k * centre.length() * Math.sin(spec.trail)) / 8,
        restQ: bone.quaternion.clone(),
        base: new T.Quaternion(),
        tail: new T.Vector3(),
        vel: new T.Vector3(),
        lastHead: new T.Vector3(),
        ready: false,
      }
    })
    .filter((j) => j !== null)
  // Parents before children, so a chain bends from its root.
  chain.sort((a, b) => depth(a.bone) - depth(b.bone))
  return {
    /** Advance by dt seconds. `body` is the fighter's velocity (m/s). `reset` snaps every tail to rest. */
    update(dt: number, body: T.Vector3, reset = false) {
      for (const j of chain) j.base.copy(tracked.has(j.bone) ? j.bone.quaternion : j.restQ)
      const steps = Math.min(8, Math.ceil(dt / STEP)),
        h = steps ? dt / steps : 0
      for (const j of chain) {
        const bone = j.bone
        bone.quaternion.copy(j.base)
        bone.position.copy(j.restP)
        bone.updateWorldMatrix(false, false)
        head.copy(j.pivot).applyMatrix4(bone.matrixWorld)
        rest.copy(j.tailLocal).applyMatrix4(bone.matrixWorld)
        // A respawn or teleport: start again from rest instead of whipping across the map.
        if (reset || !j.ready || head.distanceToSquared(j.lastHead) > 1) {
          j.tail.copy(rest)
          j.vel.copy(body)
          j.ready = true
        }
        j.lastHead.copy(head)
        for (let s = 0; s < steps; s++) {
          // Spring toward rest, damping against the body's own motion, and still air dragging on the tail.
          v1.subVectors(rest, j.tail).multiplyScalar(j.stiffness)
          v2.subVectors(j.vel, body).multiplyScalar(-j.friction)
          v1.add(v2).addScaledVector(j.vel, -j.drag)
          j.vel.addScaledVector(v1, h)
          j.tail.addScaledVector(j.vel, h)
        }
        if (j.tip) {
          // Hinge: keep only the swing about the body's left-right axis.
          side.setFromMatrixColumn(mesh.matrixWorld, 0).normalize()
          const rd = v2.subVectors(rest, head)
          rd.addScaledVector(side, -rd.dot(side)).normalize()
          dir.subVectors(j.tail, head)
          dir.addScaledVector(side, -dir.dot(side)).normalize()
          const a = Math.atan2(cross.crossVectors(rd, dir).dot(side), rd.dot(dir))
          j.tail.subVectors(rest, head).applyAxisAngle(side, a).add(head)
        }
        // Keep the tail on its lever; past half the limit the swing eases into it instead of hitting a wall.
        dir.subVectors(j.tail, head).normalize()
        const restDir = v2.subVectors(rest, head).normalize()
        const angle = Math.acos(Math.min(1, Math.max(-1, dir.dot(restDir))))
        const knee = j.limit * 0.5
        if (angle > knee) {
          const eased = knee + (j.limit - knee) * Math.tanh((angle - knee) / (j.limit - knee))
          turn.setFromUnitVectors(restDir, dir)
          dir.copy(restDir).applyQuaternion(part.identity().slerp(turn, eased / angle))
        }
        j.tail.copy(head).addScaledVector(dir, j.length)
        // Turn the bone so its rest axis points at the tail.
        // Into the bone's own space through its full matrix: the imported rig can carry a mirrored scale,
        // which a rotation-only decompose gets wrong.
        m.copy(bone.matrixWorld).invert()
        local.copy(j.tail).applyMatrix4(m).sub(j.pivot).normalize()
        turn.setFromUnitVectors(j.axis, local)
        bone.quaternion.copy(j.base).multiply(turn)
        // Turning about the joint moved the attachment point; slide the bone back so it stays put.
        v1.copy(j.pivot).applyQuaternion(turn).sub(j.pivot).negate().applyQuaternion(j.base)
        bone.position.copy(j.restP).add(v1)
        bone.updateWorldMatrix(false, false)
      }
    },
    /** For checks: the simulated tail and where the bone's tail actually ended up, in world space. */
    probe() {
      return chain.map((j) => ({ bone: j.bone.name, tail: j.tail.toArray(), tip: j.tailLocal.clone().applyMatrix4(j.bone.matrixWorld).toArray(), head: j.pivot.clone().applyMatrix4(j.bone.matrixWorld).toArray() }))
    },
    /** For checks: how far each bone has swung from rest, in radians. */
    swing() {
      return chain.map((j) => ({ bone: j.bone.name, angle: 2 * Math.acos(Math.min(1, Math.abs(inv.copy(j.base).invert().multiply(j.bone.quaternion).w))) }))
    },
  }
}
function depth(o: T.Object3D) {
  let d = 0
  while (o.parent) {
    o = o.parent
    d++
  }
  return d
}

/** The wide trouser hems: a short, well-damped swing that trails the shin. */
const hems: SpringSpec[] = ['Hem_L', 'Hem_R'].map((bone) => ({ bone, hz: 3.2, damping: 0.55, trail: 0.08, limit: 0.34 }))
/** Per fighter: Air's scarf, Water's face locks, Fire's bob and sash, and everyone's trouser hems. */
export const springSpecs: SpringSpec[][] = [
  [{ bone: 'Scarf', hz: 2.2, damping: 0.45, trail: 0.5, limit: 0.9, tip: true }, ...hems],
  // Water's buns are part of the approved head (bound to it); her long face locks swing instead.
  [...['Lock_L', 'Lock_R'].map((bone) => ({ bone, hz: 3.0, damping: 0.5, trail: 0.18, limit: 0.35 })), ...hems],
  hems,
  [{ bone: 'Bob', hz: 3.4, damping: 0.55, trail: 0.1, limit: 0.16 }, { bone: 'Sash', hz: 2.5, damping: 0.45, trail: 0.4, limit: 0.75, tip: true }, ...hems],
]
