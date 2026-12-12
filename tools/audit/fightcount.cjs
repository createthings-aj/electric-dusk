// The 3, 2, 1, Fight! countdown at the start of an online fight, against a local wrangler dev.
// Chromium makes a private room and WebKit joins it. For each browser: the countdown text over time, whether any
// fighter moves before Fight!, when the first snapshot arrives, that holding W moves the fighter afterwards,
// and the corrections in the first seconds. Saves frames to tools/audit/out/fightcount/.
//   node tools/audit/fightcount.cjs
const path = require('path'), fs = require('fs')
const { open, root } = require('./lib.cjs')
const { spawn, execFileSync } = require('child_process')
const PORT = 8798
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const shots = path.join(__dirname, 'out', 'fightcount')
// Records the countdown text, snapshot arrivals and fighter positions from the moment the start message arrives.
const watch = `(() => {
  const W = (window.__count = { start: 0, texts: [], firstSnap: 0, moves: [] })
  const Real = window.WebSocket
  window.WebSocket = function (...a) {
    const ws = new Real(...a)
    ws.addEventListener('message', (e) => {
      if (typeof e.data !== 'string') return
      if (e.data.startsWith('{"t":"start"')) W.start = performance.now()
      else if (e.data.startsWith('{"t":"snap"') && W.start && !W.firstSnap) W.firstSnap = performance.now()
    })
    return ws
  }
  window.WebSocket.prototype = Real.prototype
  Object.assign(window.WebSocket, { OPEN: 1, CLOSED: 3, CONNECTING: 0, CLOSING: 2 })
  let last = ''
  const poll = () => {
    if (W.start) {
      const el = document.querySelector('#countdown'), t = el && !el.hidden ? el.textContent : ''
      if (t !== last) { W.texts.push([Math.round(performance.now() - W.start), t]); last = t }
      const n = window.riftNet && window.riftNet()
      if (n) W.moves.push([Math.round(performance.now() - W.start), n.fighters.map((f) => [+f.x.toFixed(3), +f.z.toFixed(3)])])
    }
    requestAnimationFrame(poll)
  }
  requestAnimationFrame(poll)
})()`
;(async () => {
  fs.mkdirSync(shots, { recursive: true })
  execFileSync(process.execPath, [path.join(root, 'build.cjs'), path.join(root, 'dist')], { stdio: 'ignore' })
  const dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1'], { cwd: path.join(root, 'server'), stdio: 'ignore', detached: true })
  const browsers = []
  try {
    for (let i = 0; ; i++) {
      try { if ((await fetch(`http://127.0.0.1:${PORT}/api/health`)).ok) break } catch {}
      if (i > 120) throw Error('wrangler dev did not start')
      await sleep(500)
    }
    const url = `http://127.0.0.1:${PORT}/?server=http://127.0.0.1:${PORT}&nettest&notrack`
    const host = await open('chromium', url, { init: watch }), guest = await open('webkit', url, { init: watch })
    browsers.push(host, guest)
    for (const o of browsers) await o.page.waitForSelector('#online-start', { state: 'visible', timeout: 90000 })
    await host.page.click('#online-start'); await host.page.click('#create')
    await host.page.waitForSelector('#room-actions button', { timeout: 30000 })
    const code = (await host.page.textContent('#room-code')).trim()
    await guest.page.click('#online-start')
    await guest.page.fill('#join-code', code)
    await guest.page.click('#join-form button')
    await sleep(2000)
    await host.page.click('#room-actions button')
    await host.page.waitForFunction(() => /Vote for a map/.test(document.querySelector('#vote-status').textContent), null, { timeout: 20000 })
    for (const o of browsers) await o.page.click('#vote-grid .map-card')
    // Frames through the countdown (host), timed from the start message.
    await host.page.waitForFunction(() => window.__count.start > 0, null, { timeout: 30000 })
    const t0 = Date.now()
    for (const [ms, name] of [[300, '1-three'], [1300, '2-two'], [2300, '3-one'], [3150, '4-fight']]) {
      await sleep(Math.max(0, ms - (Date.now() - t0)))
      await host.page.screenshot({ path: path.join(shots, `${name}.png`) })
    }
    await sleep(1500)
    for (const o of browsers) await o.page.keyboard.down('w')
    await sleep(2500)
    for (const o of browsers) await o.page.keyboard.up('w')
    const out = {}
    for (const [engine, o] of [['chromium', host], ['webkit', guest]]) {
      const r = await o.page.evaluate(() => {
        const W = window.__count, n = window.riftNet()
        const before = W.moves.filter(([t]) => t < 2900), first = before[0], lastB = before[before.length - 1]
        let moved = 0
        if (first && lastB) first[1].forEach(([x, z], i) => { moved = Math.max(moved, Math.hypot(lastB[1][i][0] - x, lastB[1][i][1] - z)) })
        const me = n.me, end = W.moves[W.moves.length - 1][1][me], atGo = W.moves.find(([t]) => t >= 4500)
        return { texts: W.texts, firstSnapshotMs: Math.round(W.firstSnap - W.start), maxMoveBeforeFightM: +moved.toFixed(3),
          wMovedM: atGo ? +Math.hypot(end[0] - atGo[1][me][0], end[1] - atGo[1][me][1]).toFixed(2) : null,
          correctionsOver10cm: n.corrections.filter(([i, d]) => i === me && d > 0.1).length, pace: n.pace }
      })
      out[engine] = { ...r, errors: o.logs.filter((l) => !/WebGL|GPU|AudioContext|favicon/.test(l)).slice(0, 3) }
    }
    console.log(JSON.stringify(out, null, 1))
  } finally {
    for (const o of browsers) await o.browser.close().catch(() => {})
    try { process.kill(-dev.pid, 'SIGTERM') } catch {}
    process.exit(0)
  }
})().catch((e) => { console.error(e); process.exit(1) })
