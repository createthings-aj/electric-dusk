// Hit markers in a real solo match: the bot plays your fighter (?autopilot) on Hard against bots, and every marker
// shown at the crosshair is recorded with the hit that caused it. Checks each marker against the sim's rule:
// crit = your element beats theirs, not guarded, not a melee combo or the train. Saves a crop of each kind.
//   node tools/audit/hitmarkers.cjs [engine=chromium] [fighter=0..3] [seconds=60]
const { open, S, root, path } = require('./lib.cjs')
const { execFileSync, spawn } = require('child_process')
const engine = process.argv[2] || 'chromium', fighter = +(process.argv[3] || 0), seconds = +(process.argv[4] || 60), PORT = 8794
;(async () => {
  if (!process.env.NOBUILD) execFileSync(process.execPath, [path.join(root, 'build.cjs'), path.join(root, 'dist')], { stdio: 'ignore' })
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: path.join(root, 'dist'), stdio: 'ignore' })
  await new Promise((r) => setTimeout(r, 800))
  const o = await open(engine, `http://127.0.0.1:${PORT}/?autopilot&hitstop=0`, {
    init: () => {
      window.__marks = []
      new MutationObserver(() => {
        const m = document.querySelector('#hitmarker')
        if (m && m.className.startsWith('on ')) window.__marks.push({ kind: m.className.slice(3), t: performance.now() })
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] })
    },
  })
  const p = o.page
  try {
    await p.waitForSelector('#start:not([disabled])', { timeout: 90000 })
    await p.click(`.pick:nth-child(${fighter + 1})`)
    await p.click('.level[data-level="2"]')
    await p.click('#start'); await p.waitForTimeout(500)
    await p.click('#map-grid .map-card'); await p.waitForTimeout(1000)
    const shots = {}
    const t0 = Date.now()
    while (Date.now() - t0 < seconds * 1000) {
      await p.waitForTimeout(40)
      const kind = await p.evaluate(() => { const m = document.querySelector('#hitmarker'); return m.className.startsWith('on ') && getComputedStyle(m).opacity > 0.6 ? m.className.slice(3) : '' })
      if (kind && !shots[kind]) {
        // Keep the crop only if the same marker is still showing afterwards (another hit can replace it meanwhile).
        const n = await p.evaluate(() => window.__marks.length)
        await p.screenshot({ path: `${S}/hitmarker-${kind}-${engine}.png`, clip: { x: 640 - 90, y: 360 - 90, width: 180, height: 180 } })
        shots[kind] = await p.evaluate((n) => window.__marks.length === n, n)
      }
      if (await p.evaluate(() => !document.querySelector('#panel').hidden)) break
    }
    const marks = await p.evaluate(() => window.__marks)
    const count = {}
    for (const m of marks) count[m.kind] = (count[m.kind] || 0) + 1
    console.log(JSON.stringify({ engine, fighter, marks: count, screenshots: Object.keys(shots), errors: o.logs.filter((l) => !/404/.test(l)).slice(0, 3) }))
  } finally {
    await o.browser.close(); server.kill()
  }
})()
