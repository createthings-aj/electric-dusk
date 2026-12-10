// Golden poses (guard G4): world positions of every primary bone for each fighter through its signature,
// a sprint, a jump, a guard and a quick attack, rendered in the real game view code.
//   node tools/audit/poses.cjs record   writes tools/audit/golden-poses.json (only at an approved build)
//   node tools/audit/poses.cjs          compares in Chromium and WebKit and prints the largest change per scenario (mm)
const { build, serve, harness, root, fs, path } = require('./lib.cjs')
const file = path.join(__dirname, 'golden-poses.json'), record = process.argv[2] === 'record'
;(async () => {
  build()
  const { server, base } = await serve()
  let failed = false
  for (const engine of record ? ['chromium'] : ['chromium', 'webkit']) {
    const { browser, page } = await harness(engine, base)
    const poses = await page.evaluate(() => {
      const primary = /^(Root|Hips|Spine|Chest|Neck|Head|Thigh|Shin|Foot|UpperArm|Forearm|Hand)(_[LR])?$/
      const out = { _names: A.view.rigs[0].suit.skeleton.bones.filter(b => primary.test(b.name)).map(b => b.name) }
      for (let id = 0; id < 4; id++) {
        const sample = (name, steps, every, input) => {
          A.start('signal-works', 30, 1)
          for (const k of [0, 1, 2, 3]) if (k !== id) H.park(k)
          H.place(id, -20, -27, Math.PI / 2)
          const f = A.match.fighters[id]
          f.energy = 100
          A.tick(20, { [id]: A.empty() })
          const frames = []
          for (let t = 0; t < steps; t++) {
            A.tick(1, { [id]: Object.assign(A.empty(), input(t)) })
            if (t % every) continue
            A.render({ follow: id })
            const rig = A.view.rigs[id], v = new A.T.Vector3(), p = []
            rig.root.updateMatrixWorld(true)
            for (const b of rig.suit.skeleton.bones) if (primary.test(b.name)) { b.getWorldPosition(v); p.push(+(v.x - f.p.x).toFixed(4), +(v.y - f.p.y).toFixed(4), +(v.z - f.p.z).toFixed(4)) }
            frames.push(p)
          }
          out[A.styles[id].name + ' ' + name] = frames
        }
        sample('signature', Math.ceil((A.styles[id].release + 0.8) * 90), 6, (t) => ({ signature: t === 0 }))
        sample('sprint', 90, 5, () => ({ z: 1, sprint: true }))
        sample('jump', 90, 5, (t) => ({ jump: t < 20 }))
        sample('guard', 60, 5, (t) => ({ guard: t === 0 }))
        sample('attack', 60, 5, (t) => ({ quick: t === 0 }))
      }
      return out
    })
    await browser.close()
    if (record) { fs.writeFileSync(file, JSON.stringify(poses)); console.log('recorded', Object.keys(poses).length, 'scenarios'); continue }
    const golden = JSON.parse(fs.readFileSync(file, 'utf8')), rows = []
    // Elbows (the Forearm bone's origin) are also listed on their own, since the hinge solver is what moves them.
    const names = poses._names, elbow = j => /^Forearm/.test(names[Math.floor(j / 3)]), elbows = []
    for (const k of Object.keys(golden)) {
      if (k === '_names') continue
      let worst = 0, worstElbow = 0
      golden[k].forEach((fr, i) => fr.forEach((x, j) => { const d = Math.abs(x - (poses[k]?.[i]?.[j] ?? Infinity)); if (elbow(j)) worstElbow = Math.max(worstElbow, d); worst = Math.max(worst, d) }))
      rows.push([k, +(worst * 1000).toFixed(1)])
      if (worstElbow > 0.001) elbows.push(k + ' ' + (worstElbow * 1000).toFixed(0) + ' mm')
    }
    if (elbows.length) console.log('   elbows moved: ' + elbows.join(', '))
    const moved = rows.filter(r => r[1] > 1)
    console.log(engine + ': ' + rows.length + ' scenarios, ' + (moved.length ? moved.length + ' changed by more than 1 mm' : 'all within 1 mm'))
    for (const [k, mm] of moved) console.log('   ' + k + ': ' + mm + ' mm')
    if (moved.some(([k]) => / signature$/.test(k))) failed = true
  }
  server.close()
  if (failed) { console.error('FAIL: a signature pose changed'); process.exit(1) }
})().catch(e => { console.error(e); process.exit(1) })
