import * as T from 'three'

/**
 * Keeps each hand inside what a human wrist and forearm can do, on top of the finished pose.
 * It only turns the Hand bone about the wrist, so the wrist position, the arm and every move's
 * hand path stay exactly as animated; only how the hand is turned changes when a pose overshoots.
 *
 * Limits are measured from the bind pose (palm down, thumb forward):
 * - forearm turn: up to 110 degrees of supination (palm turning up) and 25 of pronation;
 * - wrist bend: 70 degrees of extension, 75 of flexion;
 * - sideways tilt: 22 degrees toward the thumb, 30 toward the little finger.
 */
const SUP = [-25, 110], EXT = [-75, 70], RADIAL = [-30, 22]
const rad = Math.PI / 180

export function wristLimits(mesh: T.SkinnedMesh) {
  const sk = mesh.skeleton
  const bindWorld = (b: T.Bone) => new T.Matrix4().copy(sk.boneInverses[sk.bones.indexOf(b)]).invert()
  const by = (n: string) => sk.bones.find((b) => b.name === n)
  const hands = []
  for (const side of ['L', 'R']) {
    const hand = by('Hand_' + side), forearm = by('Forearm_' + side), thumb = by('Thumb_' + side)
    const tip = hand && (hand.children.find((o) => o.name.startsWith('Middle')) as T.Bone | undefined)
    if (!hand || !forearm || !thumb || !tip || hand.parent !== forearm) continue
    const H = bindWorld(hand), F = bindWorld(forearm)
    const rest = new T.Quaternion().setFromRotationMatrix(F.clone().invert().multiply(H))
    const axis = new T.Vector3().setFromMatrixPosition(H.clone().invert().multiply(bindWorld(tip))).normalize()
    // Twist that lifts the thumb toward bind-up is supination.
    const R = new T.Matrix4().extractRotation(H)
    const t0 = new T.Vector3().setFromMatrixPosition(H.clone().invert().multiply(bindWorld(thumb)))
    const t1 = t0.clone().applyAxisAngle(axis, 0.2)
    const sup = t1.applyMatrix4(R).y > t0.clone().applyMatrix4(R).y ? 1 : -1
    // Forearm bind orientation: maps forearm-local directions onto body axes (x side, y up, z forward).
    const toBody = new T.Quaternion().setFromRotationMatrix(F)
    hands.push({ hand, rest, restInv: rest.clone().invert(), axis, sup, toBody, fromBody: toBody.clone().invert() })
  }
  const d = new T.Quaternion(), tw = new T.Quaternion(), twInv = new T.Quaternion(), sw = new T.Quaternion(), v = new T.Vector3(), dir = new T.Vector3()
  const clamp = (x: number, [lo, hi]: number[]) => Math.min(hi * rad, Math.max(lo * rad, x))
  return {
    /** Call after the pose is final and before spring bones. */
    apply() {
      for (const h of hands) {
        d.copy(h.restInv).multiply(h.hand.quaternion)
        if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w)
        // Split into twist about the hand's own length and swing (the bend).
        v.set(d.x, d.y, d.z)
        const along = v.dot(h.axis)
        tw.set(h.axis.x * along, h.axis.y * along, h.axis.z * along, d.w).normalize()
        sw.copy(d).multiply(twInv.copy(tw).invert())
        let twist = 2 * Math.atan2(along, d.w)
        if (twist > Math.PI) twist -= 2 * Math.PI
        // Bend, read on body axes in the forearm's frame.
        dir.copy(h.axis).applyQuaternion(sw).applyQuaternion(h.rest).applyQuaternion(h.toBody)
        const out = Math.sign(dir.x) || 1
        const up = Math.asin(Math.max(-1, Math.min(1, dir.y))), fwd = Math.asin(Math.max(-1, Math.min(1, dir.z)))
        const upC = clamp(up, EXT), fwdC = clamp(fwd, RADIAL), twC = clamp(h.sup * twist, SUP) * h.sup
        if (upC === up && fwdC === fwd && twC === twist) continue
        dir.set(0, Math.sin(upC), Math.sin(fwdC))
        dir.x = out * Math.sqrt(Math.max(0, 1 - dir.y * dir.y - dir.z * dir.z))
        dir.applyQuaternion(h.fromBody).applyQuaternion(h.restInv).normalize()
        sw.setFromUnitVectors(h.axis, dir)
        tw.setFromAxisAngle(h.axis, twC)
        h.hand.quaternion.copy(h.rest).multiply(sw).multiply(tw)
      }
    },
  }
}
