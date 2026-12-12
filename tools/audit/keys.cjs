// Keyboard handling in a live match, against a local server (a one-player private room, so positions can be read
// through ?nettest). Chromium and WebKit.
//   1. Browser shortcuts made of game keys: for each combination, does the page get the key, does the game call
//      preventDefault, and does the game act on it? (Synthetic keys never reach the browser's own shortcut handling,
//      so this cannot show a tab closing; it shows what the page does and does not ask the browser to cancel.)
//   2. Focus loss with a key held: the window blurs while W is down and no keyup ever arrives.
//   3. A lost keyup with no blur (what macOS does to keys released while Cmd is held): is the key stuck?
//   node tools/audit/keys.cjs
const { open, root, path } = require('./lib.cjs')
const { spawn, execFileSync } = require('child_process')
const PORT = 8796
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const COMBOS = ['Control+w', 'Control+t', 'Control+d', 'Control+s', 'Control+a', 'Control+e', 'Control+f', 'Control+j', 'Control+k', 'Control+Shift+w', 'Control+Shift+d', 'Control+Tab', 'Control+c', 'Alt+d', 'Meta+w', 'Meta+d', 'F5', 'Tab', 'Space']

;(async () => {
  execFileSync(process.execPath, [path.join(root, 'build.cjs'), path.join(root, 'dist')], { stdio: 'ignore' })
  const dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1'], { cwd: path.join(root, 'server'), stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  let devLog = ''
  dev.stdout.on('data', (d) => (devLog += d)); dev.stderr.on('data', (d) => (devLog += d))
  const out = {}, browsers = []
  try {
    for (let i = 0; ; i++) {
      try { if ((await fetch(`http://127.0.0.1:${PORT}/api/health`)).ok) break } catch {}
      if (i > 120) throw Error('wrangler dev did not start:\n' + devLog.slice(-2000))
      await sleep(500)
    }
    for (const engine of ['chromium', 'webkit']) {
      const o = await open(engine, `http://127.0.0.1:${PORT}/?server=http://127.0.0.1:${PORT}&nettest&notrack`)
      browsers.push(o)
      const p = o.page, k = p.keyboard
      await p.waitForSelector('#online-start', { state: 'visible', timeout: 90000 })
      await p.click('#online-start'); await p.click('#create')
      await p.waitForSelector('#room-actions button', { timeout: 20000 }); await p.click('#room-actions button')
      await sleep(600); await p.click('#vote-grid .map-card')
      await p.waitForFunction(() => window.riftNet && window.riftNet() && window.riftNet().snaps > 5, null, { timeout: 60000 })
      await sleep(800)
      // Metres per second over a short window; null if the fighter was knocked out or respawned during it.
      const speed = async (ms = 400) => {
        const read = () => p.evaluate(() => { const n = window.riftNet(); return { ...n.fighters[n.me], t: performance.now() } })
        const a = await read(); await sleep(ms); const b = await read()
        const d = Math.hypot(b.x - a.x, b.z - a.z)
        return a.hp > 0 && b.hp > 0 && d < 8 ? +(d / ((b.t - a.t) / 1000)).toFixed(1) : null
      }
      // Bots knock out a fighter that stands still; each step waits until it is up again.
      const alive = () => p.waitForFunction(() => { const n = window.riftNet(); return n && n.fighters[n.me].hp > 0 }, null, { timeout: 15000 })
      const hp = () => p.evaluate(() => { const n = window.riftNet(); return n.fighters[n.me].hp })
      const paused = () => p.evaluate(() => !document.querySelector('#panel').hidden && document.querySelector('#panel-title').textContent)
      // A listener added after the game's, so it sees whether the game cancelled the browser's default.
      await p.evaluate(() => { window.__keys = []; window.addEventListener('keydown', (e) => window.__keys.push({ code: e.code, ctrl: e.ctrlKey, shift: e.shiftKey, alt: e.altKey, meta: e.metaKey, prevented: e.defaultPrevented })) })
      const r = (out[engine] = { combos: [] })

      // 2. Focus loss with W held, and no keyup.
      await alive()
      await k.down('w'); await sleep(500)
      const before = await speed()
      await p.evaluate(() => window.dispatchEvent(new Event('blur')))
      await sleep(250)
      const pausedByBlur = await paused()
      const whilePaused = await speed()
      await p.click('#continue'); await sleep(350)
      const afterResume = await speed()
      await k.up('w')
      r.blurWithKeyHeld = { speedBefore: before, pausedByBlur, speedWhilePaused: whilePaused, speedAfterResumeKeyStillDown: afterResume, hp: await hp() }

      // 3. A keydown whose keyup never arrives, with no blur.
      await alive(); await sleep(300)
      const idle = await speed(300)
      await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true })))
      // Sampled early and often: a fighter walking forward for long meets a wall.
      await sleep(200)
      const s1 = await speed(250), s2 = await speed(250)
      // Does a later, unrelated key event clear it?
      await k.press('q'); await sleep(100)
      const s3 = await speed(250)
      await k.press('w'); await sleep(200)
      const s4 = await speed(250)
      r.lostKeyup = { idle, movingAt200ms: s1, movingAt450ms: s2, stillMovingAfterAnotherKey: s3, afterPressingWAgain: s4, hp: await hp() }

      // 3b. The real way a key-up goes missing on a Mac: W pressed and released while Cmd is held (macOS sends no
      //     W key-up), then Cmd released. Synthetic events, so no browser shortcut fires.
      await alive(); await sleep(300)
      await p.evaluate(() => {
        const k = (type, code, meta) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, metaKey: meta, bubbles: true, cancelable: true }))
        k('keydown', 'MetaLeft', true); k('keydown', 'KeyW', true)
      })
      await sleep(300)
      const cmdHeld = await speed(250)
      await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'MetaLeft', key: 'Meta', bubbles: true })))
      await sleep(250)
      r.cmdLostKeyup = { speedWhileCmdW: cmdHeld, speedAfterCmdReleased: await speed(250), hp: await hp() }

      // 3c. Leaving the page during a fight asks first (beforeunload is cancelled).
      r.leaveAsks = await p.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented })

      // 4. A key released while the game's own menu is open.
      await alive()
      await k.down('d'); await sleep(300)
      const strafe = await speed(250)
      await k.press('Escape'); await sleep(250)
      const menu = await paused()
      await k.up('d')
      await k.press('Escape'); await sleep(350)
      r.releasedWhilePaused = { speedBefore: strafe, paused: menu, speedAfterResume: await speed(), hp: await hp() }
      await alive()
      // 1. Shortcut combinations.
      for (const combo of COMBOS) {
        await p.evaluate(() => (window.__keys.length = 0))
        await k.press(combo, { delay: 40 })
        await sleep(120)
        const seen = await p.evaluate(() => window.__keys.slice())
        const last = seen[seen.length - 1]
        const state = await paused()
        r.combos.push({ combo, pageGotKey: !!last, gamePreventedDefault: !!last && last.prevented, pausedAfter: state || false })
        if (state) { await p.click('#continue'); await sleep(300) }
      }

      r.errors = o.logs.filter((l) => !/WebGL|GPU|AudioContext|favicon/.test(l)).slice(0, 4)
    }
    console.log(JSON.stringify(out, null, 1))
  } finally {
    for (const o of browsers) await o.browser.close().catch(() => {})
    try { process.kill(-dev.pid, 'SIGTERM') } catch {}
    process.exit(0)
  }
})().catch((e) => { console.error(e); process.exit(1) })
