// Clipping pass: each fighter alone, filmed close in the poses where clothes are most likely to poke through
// (run extremes, jump, guard, quick attack, signature release, slide, dodge), from the front-quarter and the side.
const { open, save, S, fs, start } = require('./lib.cjs')
fs.mkdirSync(S, { recursive: true })
const helpers = fs.readFileSync(__dirname + '/page.js', 'utf8')
const engine = process.argv[2] || 'chromium'
;(async () => {
  const { server, base } = await start()
  const { browser, page, logs } = await open(engine, base + '/hsite/index.html', { dpr: 1 })
  await page.waitForFunction(() => window.A && window.A.ready, null, { timeout: 60000 })
  await page.evaluate(helpers)
  for (let id = 0; id < 4; id++) {
    const sheet = await page.evaluate((id) => {
      A.start('signal-works', 30, 1)
      for (const k of [0, 1, 2, 3]) if (k !== id) H.park(k)
      const f = A.match.fighters[id], X = -6, Z = -24, yaw = Math.PI / 2
      const inp = (o = {}) => ({ [id]: Object.assign(A.empty(), o) })
      const T = (n, o) => { for (let i = 0; i < n; i++) A.tick(1, inp(o)) }
      H.sheet(6, 4, 400, 540)
      let cell = 0
      // Two views per pose: front-quarter (row a) and side (row b), framed on the fighter's current position.
      const snap = (label) => {
        for (const [k, a] of [[0, 0.55], [1, -1.35]]) {
          const c = f.p, d = 4.6
          A.render({ from: [c.x + Math.sin(yaw + a) * d, 1.0 + c.y, c.z + Math.cos(yaw + a) * d], at: [c.x, 0.9 + c.y, c.z], fov: 26 })
          H.stage(true); A.renderer.render(A.scene, A.camera); H.unstage()
          H.cell(Math.floor(cell / 6) * 12 + (cell % 6) + k * 6, label + (k ? ' · side' : ''), [370, 0, 540, 720])
        }
        cell++
      }
      const reset = () => { H.place(id, X, Z, yaw); f.energy = 100; T(30) }
      reset(); T(1, { z: 1, sprint: true }); T(40, { z: 1, sprint: true }); snap('sprint a')
      T(9, { z: 1, sprint: true }); snap('sprint b')
      reset(); T(1, { jump: true }); T(14); snap('jump rise'); T(22); snap('jump peak')
      reset(); T(1, { guard: true }); T(12, { guard: true }); snap('guard')
      reset(); T(1, { quick: true }); T(7); snap('quick')
      reset(); T(1, { signature: true }); const rel = A.styles[id].release; const t0 = A.match.time; while (A.match.time - t0 < rel + 0.02) T(1); snap('signature release')
      T(200); reset(); T(30, { z: 1, sprint: true }); T(1, { slide: true, z: 1, sprint: true }); T(10, { z: 1, sprint: true }); snap('slide')
      T(200); reset(); T(1, { dodge: true, x: 1 }); T(8); snap('dodge')
      T(200); reset(); T(1, { mobility: true, z: 1 }); T(12, { z: 1 }); snap('mobility')
      T(200); reset(); f.ultimate = 100; T(1, { ultimate: true }); const u0 = A.match.time; while (A.match.time - u0 < rel * 0.6) T(1); snap('surge')
      T(200); reset(); T(60); snap('idle')
      return H.out(0.9)
    }, id)
    save(sheet, `${S}/shots/clips-${['air', 'water', 'earth', 'fire'][id]}-${engine}.jpg`)
  }
  console.log(engine, logs.filter(l => !/404/.test(l)).slice(0, 5))
  await browser.close()
  server.close()
})().catch(e => { console.error(e); process.exit(1) })
