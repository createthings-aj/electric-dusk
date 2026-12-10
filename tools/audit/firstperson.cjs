// First-person frames for all four fighters through the game's own camera: idle, walk, quick attack,
// signature at release, guard, sprint, looking up and down. Writes firstperson-<engine>.jpg (4 rows x 8 columns).
const { open, save, S, fs, start } = require('./lib.cjs')
fs.mkdirSync(S + '/shots', { recursive: true })
const helpers = fs.readFileSync(__dirname + '/page.js', 'utf8')
;(async () => {
  const { server, base } = await start()
  for (const engine of process.argv[2] ? [process.argv[2]] : ['chromium', 'webkit']) {
    const { browser, page, logs } = await open(engine, base + '/hsite/index.html')
    await page.waitForFunction(() => window.A && window.A.ready, null, { timeout: 60000 })
    await page.evaluate(helpers)
    // FP='{"scale":..,"forward":..,"down":..}' tries a placement for all four (tuning only).
    if (process.env.FP) await page.evaluate((v) => { globalThis.__fp = [v, v, v, v] }, JSON.parse(process.env.FP))
    save(await page.evaluate(() => {
      H.sheet(8, 4, 640, 360)
      let cell = 0
      for (let id = 0; id < 4; id++) {
        A.start('signal-works', 30, 1)
        A.firstPerson(id)
        for (const k of [0, 1, 2, 3]) if (k !== id) H.park(k)
        const f = A.match.fighters[id], rel = A.styles[id].release
        const X = -6.2, Z = -24, yaw = Math.PI / 2
        const reset = () => { H.place(id, X, Z, yaw); f.pitch = -0.08; f.energy = 100 }
        const T = (n, o = {}) => A.tick(n, { [id]: Object.assign(A.empty(), o) })
        const snap = (label) => { for (let k = 0; k < 3; k++) A.renderOwn(1 / 60); H.cell(cell++, A.styles[id].name + ' · ' + label) }
        reset(); T(60); snap('idle')
        reset(); T(40, { z: 1 }); snap('walk')
        reset(); T(30); let t0 = A.match.time; T(1, { quick: true }); while (A.match.time - t0 < 0.1) T(1); snap(A.styles[id].basic + ' +100ms')
        T(200); reset(); T(2); T(1, { signature: true }); t0 = A.match.time; while (A.match.time - t0 < rel + 0.02) T(1); snap(A.styles[id].move + ' release')
        T(300); reset(); T(2); t0 = A.match.time; T(1, { guard: true }); while (A.match.time - t0 < 0.12) T(1); snap(A.styles[id].guard)
        T(260); reset(); T(50, { z: 1, sprint: true }); snap('sprint')
        reset(); f.pitch = 0.75; T(30); snap('look up'); reset(); f.pitch = -0.75; T(30); snap('look down')
      }
      return H.out(0.92)
    }), `${S}/shots/firstperson-${engine}${process.env.TAG ? '-' + process.env.TAG : ''}.jpg`)
    console.log(engine, logs.filter((l) => !/404/.test(l)).slice(0, 5))
    await browser.close()
  }
  server.close()
})()
