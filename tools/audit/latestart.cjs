// A fight that starts before the arena has loaded: the player must still be in it (not left watching a bot play
// their fighter). Slows every arena asset by SLOW ms (default 12000), joins a private room and votes at once,
// against a local wrangler dev. Chromium and WebKit.
//   node tools/audit/latestart.cjs            (ROOT=<checkout> to test another checkout's build and server)
const path = require('path')
const { open } = require('./lib.cjs')
const { spawn, execFileSync } = require('child_process')
const root = process.env.ROOT ? path.resolve(process.env.ROOT) : path.resolve(__dirname, '../..')
const PORT = 8797, SLOW = +process.env.SLOW || 12000
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  execFileSync(process.execPath, [path.join(root, 'build.cjs'), path.join(root, 'dist')], { stdio: 'ignore' })
  const dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1'], { cwd: path.join(root, 'server'), stdio: 'ignore', detached: true })
  const out = {}
  try {
    for (let i = 0; ; i++) {
      try { if ((await fetch(`http://127.0.0.1:${PORT}/api/health`)).ok) break } catch {}
      if (i > 120) throw Error('wrangler dev did not start')
      await sleep(500)
    }
    for (const engine of ['chromium', 'webkit']) {
      const o = await open(engine, 'about:blank')
      const p = o.page
      let slowed = 0
      await p.route(/\.(glb|gltf|bin|png|jpe?g|webp|ktx2|hdr|exr)(\?|$)/, async (r) => { slowed++; await sleep(SLOW); await r.continue() })
      await p.goto(`http://127.0.0.1:${PORT}/?server=http://127.0.0.1:${PORT}&nettest&notrack`)
      await p.waitForSelector('#online-start', { state: 'visible', timeout: 90000 })
      const t0 = Date.now()
      await p.click('#online-start'); await p.click('#create')
      await p.waitForSelector('#room-actions button', { timeout: 30000 }); await sleep(800)
      await p.click('#room-actions button')
      await p.waitForFunction(() => /Vote for a map/.test(document.querySelector('#vote-status').textContent), null, { timeout: 20000 })
      await p.click('#vote-grid .map-card')
      const inFight = await p.waitForFunction(() => window.riftNet && window.riftNet() && window.riftNet().snaps > 5, null, { timeout: SLOW + 30000 }).then(() => true, () => false)
      out[engine] = { assetsSlowed: slowed, inFight, secondsFromJoin: +((Date.now() - t0) / 1000).toFixed(1), errors: o.logs.filter((l) => !/WebGL|GPU|AudioContext|favicon/.test(l)).slice(0, 3) }
      await o.browser.close()
    }
    console.log(JSON.stringify(out, null, 1))
  } finally {
    try { process.kill(-dev.pid, 'SIGTERM') } catch {}
    process.exit(0)
  }
})().catch((e) => { console.error(e); process.exit(1) })
