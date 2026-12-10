const { open, save, S, fs, start } = require('./lib.cjs')
fs.mkdirSync(S, { recursive: true })
const helpers = fs.readFileSync(__dirname + '/page.js', 'utf8')
const engine = process.argv[2] || 'chromium'
;(async () => {
  const { server, base } = await start()
  const { browser, page, logs } = await open(engine, base + '/hsite/index.html')
  await page.waitForFunction(() => window.A && window.A.ready, null, { timeout: 60000 })
  await page.evaluate(helpers)
  for (let id = 0; id < 4; id++) {
    const r = await page.evaluate((id) => {
      A.start('signal-works', 30, 1)
      const dummy = (id + 1) % 4, yaw = Math.PI / 2, Z = -24, AX = -6.2
      for (const k of [0, 1, 2, 3]) if (k !== id && k !== dummy) H.park(k)
      const f = A.match.fighters[id], d = A.match.fighters[dummy], rel = A.styles[id].release
      const gap = Math.min(3.2, A.styles[id].range - 0.5)
      const reset = (g = gap) => { H.place(id, AX, Z, yaw); H.place(dummy, AX + g, Z, -yaw); d.hp = d.maxHealth; f.energy = 100 }
      const inp = (o) => ({ [id]: Object.assign(A.empty(), o), [dummy]: A.empty() })
      const cam = { from: [AX + 1.6, 1.25, Z + 6.4], at: [AX + 1.6, 0.95, Z], fov: 36 }
      const crop = [160, 90, 960, 540]
      H.sheet(6, 5, 480, 270)
      let cell = 0; const ev = []
      const T = (n, o = {}) => { for (const e of A.tick(n, inp(o))) if (!['land', 'jump'].includes(e.type)) ev.push(e) }
      const snap = (label) => { A.render(cam); H.cell(cell++, label, crop) }
      reset(); T(20)
      // Row 1: quick attack
      let t0 = A.match.time; T(1, { quick: true })
      for (const n of [1, 4, 8, 13, 20, 30]) { T(n - Math.round((A.match.time - t0) * 90)); snap(A.styles[id].basic + ' +' + Math.round((A.match.time - t0) * 1000) + 'ms') }
      // Row 2: signature around release
      reset(); T(120); reset(); T(2)
      T(1, { signature: true }); t0 = A.match.time
      for (const a of [0.08, rel - 0.12, rel + 0.02, rel + 0.1, rel + 0.22, rel + 0.45]) { while (A.match.time - t0 < a) T(1); snap(A.styles[id].move + ' t=' + (A.match.time - t0).toFixed(2) + 's' + (Math.abs(a - rel - 0.02) < 0.001 ? ' RELEASE' : '')) }
      const hp1 = d.hp
      // Row 3: KO from signature (dummy at 5 hp)
      T(380); reset(); T(2); d.hp = 5
      T(1, { signature: true }); t0 = A.match.time
      let ko = -1
      while (A.match.time - t0 < rel + 1.2 && ko < 0) { T(1); if (d.hp <= 0) ko = A.match.time }
      snap('KO +0ms'); for (const n of [3, 6, 12, 30, 60]) { T(n - Math.round((A.match.time - ko) * 90)); snap('KO +' + Math.round((A.match.time - ko) * 1000) + 'ms') }
      // Row 4: guard and mobility
      T(300); reset(); for (const k of [0, 1, 2, 3]) if (k !== id) H.park(k); T(2)
      t0 = A.match.time; T(1, { guard: true }); for (const n of [2, 10, 30]) { T(n - Math.round((A.match.time - t0) * 90)); snap(A.styles[id].guard + ' +' + Math.round((A.match.time - t0) * 1000) + 'ms') }
      T(260); H.place(id, AX, Z, yaw); T(2)
      t0 = A.match.time; T(1, { mobility: true, z: 1 }); for (const n of [3, 10, 22]) { T(n - Math.round((A.match.time - t0) * 90), { z: 1 }); cam.from[0] = f.p.x + 1.6; cam.at[0] = f.p.x + 1.6; snap(A.styles[id].mobility + ' +' + Math.round((A.match.time - t0) * 1000) + 'ms') }
      // Row 5: slide, dodge, surge
      T(200); H.place(id, AX, Z, yaw); cam.from[0] = cam.at[0] = AX + 1.6; T(30, { z: 1, sprint: true })
      t0 = A.match.time; T(1, { slide: true, z: 1, sprint: true }); for (const n of [4, 16]) { T(n - Math.round((A.match.time - t0) * 90), { z: 1, sprint: true }); cam.from[0] = cam.at[0] = f.p.x; snap('slide +' + Math.round((A.match.time - t0) * 1000) + 'ms') }
      T(200); H.place(id, AX, Z, yaw); cam.from[0] = cam.at[0] = AX + 1.6; T(2)
      t0 = A.match.time; T(1, { dodge: true, x: 1 }); for (const n of [4, 14]) { T(n - Math.round((A.match.time - t0) * 90)); cam.from[0] = cam.at[0] = f.p.x + 1; snap('dodge +' + Math.round((A.match.time - t0) * 1000) + 'ms') }
      T(200); H.place(id, AX, Z, yaw); cam.from[0] = cam.at[0] = AX + 1.6; f.ultimate = 100; T(2)
      T(1, { ultimate: true }); t0 = A.match.time; for (const a of [rel * 0.5, rel + 0.1]) { while (A.match.time - t0 < a) T(1); snap('Surge t=' + (A.match.time - t0).toFixed(2) + 's') }
      return { sheet: H.out(0.9), ev: ev.filter(e => e.type !== 'spawn'), hpAfterSig: hp1, ko: ko > 0 }
    }, id)
    save(r.sheet, `${S}/shots/combat-${['air', 'water', 'earth', 'fire'][id]}-${engine}.jpg`)
    console.log(id, 'ko', r.ko, 'dummy hp after signature', r.hpAfterSig, [...new Set(r.ev.map(e => e.type))].join(','))
  }
  console.log(engine, logs.filter(l => !/404/.test(l)).slice(0, 5))
  await browser.close()
  server.close()
})().catch(e => { console.error(e); process.exit(1) })
