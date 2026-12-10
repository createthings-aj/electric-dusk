// Anatomy check: through every move, how far each wrist, elbow, knee and ankle turns away from the bind pose.
// Rotation is split into twist (about the bone's own length) and swing (bending). Prints the worst cases.
const { open, save, S, fs, start } = require('./lib.cjs')
fs.mkdirSync(S, { recursive: true })
const helpers = fs.readFileSync(__dirname + '/page.js', 'utf8')
const engine = process.argv[2] || 'chromium'
;(async () => {
  const { server, base } = await start()
  const { browser, page, logs } = await open(engine, base + '/hsite/index.html', { dpr: 1 })
  await page.waitForFunction(() => window.A && window.A.ready, null, { timeout: 60000 })
  await page.evaluate(helpers)
  const out = []
  for (let id = 0; id < 4; id++) {
    out.push(await page.evaluate((id) => {
      const T = A.T
      A.start('signal-works', 30, 1)
      for (const k of [0, 1, 2, 3]) if (k !== id) H.park(k)
      const f = A.match.fighters[id], X = -6, Z = -24, yaw = Math.PI / 2
      const rig = A.view.rigs[id]
      let skin = null; rig.root.traverse(o => { if (o.isSkinnedMesh && !skin) skin = o })
      const sk = skin.skeleton, by = n => sk.bones.find(b => b.name === n)
      const bindWorld = b => new T.Matrix4().copy(sk.boneInverses[sk.bones.indexOf(b)]).invert()
      const pairs = []
      for (const side of ['L', 'R']) for (const [p, c, tip] of [['UpperArm', 'Forearm', 'Hand'], ['Forearm', 'Hand', 'Middle'], ['Thigh', 'Shin', 'Foot']]) {
        const P = by(p + '_' + side), C = by(c + '_' + side)
        const tipBone = C.children.find(o => o.name.startsWith(tip)) || C.children.find(o => o.isBone)
        if (!P || !C || !tipBone) continue
        const rest = new T.Quaternion().setFromRotationMatrix(bindWorld(P).invert().multiply(bindWorld(C)))
        // Bone axis in the child's frame: direction to the next joint at bind.
        const axis = new T.Vector3().setFromMatrixPosition(bindWorld(C).invert().multiply(bindWorld(tipBone))).normalize()
        // Supination sign: the twist that lifts the thumb (bind-forward) toward bind-up, for a palm-down hand.
        let sup = 1
        if (c === 'Hand') {
          const th = by('Thumb_' + side), tp = new T.Vector3().setFromMatrixPosition(bindWorld(C).invert().multiply(bindWorld(th)))
          const rot = new T.Matrix4().makeRotationAxis(axis, 0.2), moved = tp.clone().applyMatrix4(rot)
          const R = new T.Matrix4().extractRotation(bindWorld(C))
          sup = moved.applyMatrix4(R).y > tp.clone().applyMatrix4(R).y ? 1 : -1
        }
        const PR = new T.Matrix4().extractRotation(bindWorld(P))
        pairs.push({ name: c + '_' + side, P, C, tipBone, PR, rest, axis, sup, worst: { twist: [0, ''], swing: [0, ''] }, range: {} })
      }
      const inp = (o = {}) => ({ [id]: Object.assign(A.empty(), o) })
      let label = ''
      const sample = () => {
        A.render({ follow: id, fov: 40 }, 1 / 90)
        for (const p of pairs) {
          p.P.updateWorldMatrix(true, false); p.C.updateWorldMatrix(false, false)
          const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().copy(p.P.matrixWorld).invert().multiply(p.C.matrixWorld))
          const d = p.rest.clone().invert().multiply(q)
          const v = new T.Vector3(d.x, d.y, d.z), proj = p.axis.clone().multiplyScalar(v.dot(p.axis))
          const tw = new T.Quaternion(proj.x, proj.y, proj.z, d.w).normalize()
          let tAng = 2 * Math.atan2(proj.dot(p.axis), tw.w === 0 ? 1e-9 : d.w) * 180 / Math.PI
          if (tAng > 180) tAng -= 360; if (tAng < -180) tAng += 360
          const sw = d.clone().multiply(tw.clone().invert())
          const sAng = 2 * Math.acos(Math.min(1, Math.abs(sw.w))) * 180 / Math.PI
          if (Math.abs(tAng) > Math.abs(p.worst.twist[0])) p.worst.twist = [Math.round(tAng), label]
          // Direction of the child bone, seen in the parent's bind orientation (world axes: x side, y up, z forward).
          const a = new T.Vector3().setFromMatrixPosition(p.C.matrixWorld), b = new T.Vector3().setFromMatrixPosition(p.tipBone.matrixWorld)
          const dir = b.sub(a).transformDirection(new T.Matrix4().copy(p.P.matrixWorld).invert()).applyMatrix4(p.PR).normalize()
          const deg = x => Math.round(Math.asin(Math.max(-1, Math.min(1, x))) * 180 / Math.PI)
          const m = { sup: p.sup * tAng, fwd: deg(dir.z), up: deg(dir.y) }
          for (const k in m) { const r = p.range[k] || (p.range[k] = { min: [1e9, ''], max: [-1e9, ''] }); if (m[k] < r.min[0]) r.min = [Math.round(m[k]), label]; if (m[k] > r.max[0]) r.max = [Math.round(m[k]), label] }
          if (sAng > p.worst.swing[0]) p.worst.swing = [Math.round(sAng), label]
        }
      }
      const run = (n, o) => { for (let i = 0; i < n; i++) { A.tick(1, inp(o)); if (i % 2 === 0) sample() } }
      const reset = () => { H.place(id, X, Z, yaw); f.energy = 100; for (let i = 0; i < 30; i++) A.tick(1, inp()) }
      const rel = A.styles[id].release
      label = 'idle'; reset(); run(90)
      label = 'sprint'; reset(); run(80, { z: 1, sprint: true })
      label = 'jump'; reset(); A.tick(1, inp({ jump: true })); run(60)
      label = 'guard'; reset(); A.tick(1, inp({ guard: true })); run(40, { guard: true })
      label = 'quick'; reset(); A.tick(1, inp({ quick: true })); run(40)
      label = 'quick x3'; reset(); for (let k = 0; k < 3; k++) { A.tick(1, inp({ quick: true })); run(24) }
      label = 'signature'; reset(); A.tick(1, inp({ signature: true })); run(Math.round((rel + 0.8) * 90))
      label = 'slide'; run(200); reset(); run(30, { z: 1, sprint: true }); A.tick(1, inp({ slide: true, z: 1, sprint: true })); run(40, { z: 1, sprint: true })
      label = 'dodge'; run(200); reset(); A.tick(1, inp({ dodge: true, x: 1 })); run(30)
      label = 'mobility'; run(200); reset(); A.tick(1, inp({ mobility: true, z: 1 })); run(60, { z: 1 })
      label = 'surge'; run(200); reset(); f.ultimate = 100; A.tick(1, inp({ ultimate: true })); run(Math.round((rel + 0.8) * 90))
      return { fighter: A.styles[id].name, joints: pairs.map(p => ({ joint: p.name, twist: p.worst.twist, swing: p.worst.swing, range: p.range })) }
    }, id))
  }
  fs.writeFileSync(`${S}/shots/joints-${engine}.json`, JSON.stringify(out, null, 1))
  for (const f of out) { console.log(f.fighter); for (const j of f.joints) console.log('  ', j.joint.padEnd(11), 'swing', String(j.swing[0]).padStart(4), j.swing[1].padEnd(10), Object.entries(j.range).map(([k, r]) => k + ' ' + r.min[0] + '(' + r.min[1] + ')..' + r.max[0] + '(' + r.max[1] + ')').join('  ')) }
  console.log(engine, logs.filter(l => !/404/.test(l)).slice(0, 5))
  await browser.close()
  server.close()
})().catch(e => { console.error(e); process.exit(1) })
