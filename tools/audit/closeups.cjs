const { open, save, S, fs, start } = require('./lib.cjs')
fs.mkdirSync(S, { recursive: true })
const helpers = fs.readFileSync(__dirname + '/page.js', 'utf8')
;(async () => {
  const { server, base } = await start()
  for (const engine of ['chromium', 'webkit']) {
    const { browser, page, logs } = await open(engine, base + '/hsite/index.html', { dpr: 1 })
    await page.waitForFunction(() => window.A && window.A.ready, null, { timeout: 60000 })
    await page.evaluate(helpers)
    await page.evaluate(() => { A.start('signal-works', 30, 1) })
    // In-arena close-ups: real lighting/backdrop. 4 fighters x front/side/back.
    save(await page.evaluate(() => {
      H.sheet(4, 3, 640, 720)
      const X = -3.5, Z = -24
      ;[0, Math.PI / 2, Math.PI].forEach((a, row) => { for (let i = 0; i < 4; i++) {
        for (let k = 0; k < 4; k++) H.place(k, k === i ? X : 40 + k * 3, k === i ? Z : 26, a)
        A.tick(2, H.still([0, 1, 2, 3]))
        A.render({ from: [X, 1.05, Z + 5.2], at: [X, 0.92, Z], fov: 21 })
        H.cell(row * 4 + i, A.styles[i].name + ' · ' + ['front', 'side', 'back'][row], [320, 0, 640, 720])
      } })
      return H.out(0.93)
    }), `${S}/shots/closeups-${engine}.jpg`)
    // Head + shoulder outline detail at 2x zoom (fov 8)
    save(await page.evaluate(() => {
      H.sheet(4, 2, 640, 720)
      const X = -3.5, Z = -24
      ;[0.5, 2.3].forEach((a, row) => { for (let i = 0; i < 4; i++) {
        for (let k = 0; k < 4; k++) H.place(k, k === i ? X : 40 + k * 3, k === i ? Z : 26, a)
        A.tick(2, H.still([0, 1, 2, 3]))
        A.render({ from: [X, 1.45, Z + 5.2], at: [X, 1.42, Z], fov: 8.5 })
        H.cell(row * 4 + i, A.styles[i].name + ' · head/shoulder detail', [320, 0, 640, 720])
      } })
      return H.out(0.93)
    }), `${S}/shots/detail-${engine}.jpg`)
    // Gameplay distance along the south lane, real FOV 78: 4, 8, 14, 22 m. Full frame, plus 3x magnified inset of the fighters.
    save(await page.evaluate(() => {
      H.sheet(2, 2, 1280, 720)
      const X = -18, Z = -27
      for (let i = 0; i < 4; i++) H.place(i, X, Z - 1.05 + i * 0.7, Math.PI / 2 + 0.4)
      A.tick(2, H.still([0, 1, 2, 3]))
      ;[4, 8, 14, 22].forEach((d, k) => { A.render({ from: [X + d, 1.48, Z], at: [X, 1.0, Z], fov: 78 }); H.cell(k, 'in-game fov 78 · ' + d + ' m · 1280x720') })
      return H.out(0.93)
    }), `${S}/shots/distance-${engine}.jpg`)
    console.log(engine, logs.filter(l => !/404/.test(l)).slice(0, 5))
    await browser.close()
  }
  server.close()
})().catch(e => { console.error(e); process.exit(1) })
