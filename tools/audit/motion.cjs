const { open, save, S, fs, start } = require('./lib.cjs')
fs.mkdirSync(S, { recursive: true })
const helpers = fs.readFileSync(__dirname + '/page.js', 'utf8')
const engine = process.argv[2] || 'chromium'
;(async () => {
  const { server, base } = await start()
  const { browser, page, logs } = await open(engine, base + '/hsite/index.html')
  await page.waitForFunction(() => window.A && window.A.ready, null, { timeout: 60000 })
  await page.evaluate(helpers)
  const out = {}
  for (let id = 0; id < 4; id++) {
    const r = await page.evaluate((id) => {
      A.start('signal-works', 30, 1)
      const others = [0, 1, 2, 3].filter(k => k !== id)
      for (const k of others) H.park(k)
      const X = -20, Z = -27, yaw = Math.PI / 2
      H.place(id, X, Z, yaw)
      const f = A.match.fighters[id]
      const inp = (o) => ({ [id]: Object.assign(A.empty(), o) })
      A.tick(20, inp({}))
      const cam = () => ({ from: [f.p.x + 0.6, 1.0, Z + 6.5], at: [f.p.x + 0.6, 0.9, Z], fov: 24 })
      const crop = [400, 60, 480, 600]
      H.sheet(10, 4, 288, 360)
      let cell = 0
      const foot = { R: [], L: [] }, log = []
      const rec = (phase) => { const a = H.bone(id, 'Foot_R'), b = H.bone(id, 'Foot_L'); log.push({ phase, t: A.match.time, x: f.p.x, v: Math.hypot(f.vel.x, f.vel.z), ground: f.ground, stride: f.stride, fr: a, fl: b, hip: H.bone(id, 'Hips')[1], landingAge: f.landingAge, load: f.landingLoad }) }
      // Row 1: idle -> sprint start, every 3 ticks (33 ms)
      for (let k = 0; k < 10; k++) { H.solo(cam()); H.cell(cell++, 'start +' + Math.round(k * 3 / 90 * 1000) + 'ms v=' + Math.hypot(f.vel.x, f.vel.z).toFixed(1), crop); rec('start'); for (let j = 0; j < 3; j++) { A.tick(1, inp({ z: 1, sprint: true })); if (j < 2) { A.render(cam()); rec('start') } } }
      // steady run for measurement (render each tick so bones update)
      for (let k = 0; k < 60; k++) { A.tick(1, inp({ z: 1, sprint: true })); A.render(cam()); rec('run') }
      // Row 2: one run cycle, every 3 ticks
      for (let k = 0; k < 10; k++) { H.solo(cam()); H.cell(cell++, 'run v=' + Math.hypot(f.vel.x, f.vel.z).toFixed(1), crop); for (let j = 0; j < 3; j++) { A.tick(1, inp({ z: 1, sprint: true })); A.render(cam()); rec('run') } }
      // Row 3: stop: release input
      for (let k = 0; k < 10; k++) { H.solo(cam()); H.cell(cell++, 'stop +' + Math.round(k * 3 / 90 * 1000) + 'ms v=' + Math.hypot(f.vel.x, f.vel.z).toFixed(1), crop); for (let j = 0; j < 3; j++) { A.tick(1, inp({})); A.render(cam()); rec('stop') } }
      // Row 4: jump from standstill and land, every 6 ticks
      A.tick(30, inp({}))
      let jumped = false
      for (let k = 0; k < 10; k++) { H.solo(cam()); H.cell(cell++, 'jump +' + Math.round(k * 9 / 90 * 1000) + 'ms y=' + f.p.y.toFixed(2), crop); for (let j = 0; j < 9; j++) { A.tick(1, inp({ jump: !jumped || (k < 2) })); jumped = true; A.render(cam()); rec('jump') } }
      return { sheet: H.out(0.9), log, walk: A.kits[id].walk, sprint: A.kits[id].sprint }
    }, id)
    save(r.sheet, `${S}/shots/motion-${['air', 'water', 'earth', 'fire'][id]}-${engine}.jpg`)
    out[id] = { log: r.log, sprint: r.sprint }
  }
  fs.writeFileSync(`${S}/shots/motion-${engine}.json`, JSON.stringify(out))
  console.log(engine, logs.filter(l => !/404/.test(l)).slice(0, 5))
  await browser.close()
  server.close()
})().catch(e => { console.error(e); process.exit(1) })
