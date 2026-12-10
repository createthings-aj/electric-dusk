import * as T from 'three'

/**
 * Makes every elbow a true hinge on top of the finished pose, without moving the shoulder,
 * the wrist or the hand. An elbow only bends forward in its own plane; when an animated pose
 * bends it sideways or backward, the arm is re-solved: the elbow swings around the
 * shoulder-to-wrist line and the upper arm rolls until the bend lies in the hinge plane,
 * choosing the solution closest to the animated upper arm. The hand keeps its exact world
 * position and orientation (wrist limits run afterwards).
 */
const STEPS = 48
const q1 = new T.Quaternion(), q2 = new T.Quaternion(), q3 = new T.Quaternion(), qa = new T.Quaternion()
const v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), side = new T.Vector3()

export function elbowHinges(mesh: T.SkinnedMesh) {
  const sk = mesh.skeleton
  const bindWorld = (b: T.Bone) => new T.Matrix4().copy(sk.boneInverses[sk.bones.indexOf(b)]).invert()
  const by = (n: string) => sk.bones.find((b) => b.name === n)
  const arms = []
  for (const side of ['L', 'R']) {
    const upper = by('UpperArm_' + side), fore = by('Forearm_' + side), hand = by('Hand_' + side)
    if (!upper || !fore || !hand || fore.parent !== upper || hand.parent !== fore) continue
    const U = bindWorld(upper), F = bindWorld(fore)
    const uAxis = fore.position.clone().normalize()
    const fAxis = hand.position.clone().normalize()
    // Hinge direction: body-forward seen in the upper arm's bind frame, square to the bone.
    const fwd = new T.Vector3(0, 0, 1).applyQuaternion(new T.Quaternion().setFromRotationMatrix(U).invert())
    fwd.addScaledVector(uAxis, -fwd.dot(uAxis)).normalize()
    const restF = new T.Quaternion().setFromRotationMatrix(U.clone().invert().multiply(F))
    arms.push({ upper, fore, hand, uAxis, fAxis, fwd, restF, restInvF: restF.clone().invert(), restDir: fAxis.clone().applyQuaternion(restF) })
  }
  const S = new T.Vector3(), E = new T.Vector3(), W = new T.Vector3(), axis = new T.Vector3()
  const Tw = new T.Quaternion(), Qu = new T.Quaternion(), Qh = new T.Quaternion(), Qp = new T.Quaternion(), best = new T.Quaternion()

  /** Upper-arm world rotation for swivel `psi`, rolled so the wrist lies in the hinge plane. */
  const solve = (a: (typeof arms)[number], psi: number, out: T.Quaternion) => {
    q1.setFromAxisAngle(axis, psi)
    out.copy(q1).multiply(Qu)
    // Elbow position for this swivel; wrist direction from it, in the swivelled upper arm's frame.
    v1.copy(E).sub(S).applyQuaternion(q1).add(S)
    v2.copy(W).sub(v1).applyQuaternion(q2.copy(out).invert())
    v2.addScaledVector(a.uAxis, -v2.dot(a.uAxis))
    if (v2.lengthSq() < 1e-10) return 0
    v2.normalize()
    v3.crossVectors(a.fwd, v2)
    const roll = Math.atan2(v3.dot(a.uAxis), a.fwd.dot(v2))
    out.multiply(q3.setFromAxisAngle(a.uAxis, roll))
    return out.angleTo(Qu)
  }

  return {
    /** Call with world matrices current, after the pose and before wrist limits. */
    apply() {
      for (const a of arms) {
        a.upper.getWorldPosition(S); a.fore.getWorldPosition(E); a.hand.getWorldPosition(W)
        axis.copy(W).sub(S)
        if (axis.lengthSq() < 1e-8) continue
        axis.normalize()
        // Already a forward hinge bend? Then leave the arm exactly as animated.
        a.upper.getWorldQuaternion(Qu)
        v2.copy(W).sub(E).applyQuaternion(q2.copy(Qu).invert())
        const along = v2.dot(a.uAxis)
        side.copy(v2).addScaledVector(a.uAxis, -along)
        const off = Math.atan2(v3.crossVectors(side, a.fwd).length(), side.dot(a.fwd))
        if (side.length() < 1e-4 * v2.length() || off < 0.035) continue
        a.hand.getWorldQuaternion(Qh)
        // The forearm's own turn about its length (pronation/supination) is kept as animated.
        q1.copy(a.restInvF).multiply(a.fore.quaternion)
        const along2 = q1.x * a.fAxis.x + q1.y * a.fAxis.y + q1.z * a.fAxis.z
        Tw.set(a.fAxis.x * along2, a.fAxis.y * along2, a.fAxis.z * along2, q1.w).normalize()
        // Closest solution to the animated upper arm over the swivel circle, then refine.
        let bestPsi = 0, bestCost = Infinity
        for (let k = 0; k < STEPS; k++) {
          const psi = (k / STEPS) * 2 * Math.PI - Math.PI, c = solve(a, psi, qa)
          if (c < bestCost) { bestCost = c; bestPsi = psi }
        }
        for (let h = Math.PI / STEPS; h > 1e-3; h /= 2) {
          const lo = bestPsi - h, hi = bestPsi + h, cl = solve(a, lo, qa), ch = solve(a, hi, qa)
          if (cl < bestCost && cl <= ch) { bestCost = cl; bestPsi = lo } else if (ch < bestCost) { bestCost = ch; bestPsi = hi }
        }
        solve(a, bestPsi, best)
        // Upper arm: new world rotation into its parent's space.
        a.upper.parent!.getWorldQuaternion(Qp)
        a.upper.quaternion.copy(Qp.invert()).multiply(best)
        a.upper.updateMatrixWorld(true)
        // Forearm: a pure hinge from its bind relation plus its own animated turn, aimed at the unchanged wrist.
        v2.copy(W).sub(a.fore.getWorldPosition(v1)).applyQuaternion(q2.copy(best).invert()).normalize()
        a.fore.quaternion.copy(q1.setFromUnitVectors(a.restDir, v2)).multiply(a.restF).multiply(Tw)
        a.fore.updateMatrixWorld(true)
        // Hand: same world orientation as animated.
        a.fore.getWorldQuaternion(q3)
        a.hand.quaternion.copy(q3.invert()).multiply(Qh)
        a.hand.updateMatrixWorld(true)
      }
    },
  }
}
