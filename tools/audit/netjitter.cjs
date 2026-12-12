// Online movement under bad network conditions, against a local server (never the live one).
// Builds dist/, starts `wrangler dev`, then two browsers join one quick match. The "subject" browser moves fast the
// whole time (sprint, bunny hop, slides, mobility, turns) while its WebSocket is shaped, one profile after another:
//   clean      nothing added
//   lag80      80 ms each way, steady
//   jitter60   0 to 60 ms each way, random per message (order kept)
//   jitter150  0 to 150 ms each way
//   burst100   messages held and released together every 100 ms (both ways), like Wi-Fi power saving
//   burst200   the same every 200 ms
//   lowrate    only the uplink held, released every 100 ms (10 packets a second)
//   spike      clean, with a 250 ms stall every 2 s
//   hitch100   clean network; the page's main thread stalls 100 ms every 1.5 s (a frame hitch)
//   fps12      clean network; every frame takes 80 ms (about 12 frames a second)
// The server since 2026-12-11 reports its own counts in each snapshot ("g"): guessed ticks and backlog trims.
//   mouseN     clean network; N mouse-move events a second (mouse8k = 8000), look button held
//   hold0 hold2 tap0 tap2   clean network; attack (0) or signature (2) button held or clicked while moving
// For each it reports what the server did with the subject's inputs, read from the snapshot headers
// (k = server tick, a = last input used): "starved" ticks (the server had no input and reused the last one)
// and "dropped" inputs (the ack jumped past inputs the server never ran), and the size of the position
// corrections the subject's own fighter got.
//   node tools/audit/netjitter.cjs [chromium|webkit] [secondsPerProfile=14] [profile,profile,...]
const { open, root, fs, path } = require('./lib.cjs')
const { spawn, execFileSync } = require('child_process')
const subjectEngine = process.argv[2] === 'webkit' ? 'webkit' : 'chromium'
const seconds = +(process.argv[3] || 14)
const PROFILES = (process.argv[4] || 'clean,lag80,jitter60,jitter150,burst100,burst200,lowrate,spike').split(',')
const PORT = 8794
// LIVE=1: measure against the deployed server instead, in a private room with one player (never a public quick match).
const LIVE = process.env.LIVE === '1'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Runs in the page before the game: wraps WebSocket to shape and record traffic.
const shaper = `(() => {
  const Real = window.WebSocket
  const S = (window.__shape = { profile: 'clean', snaps: [], sends: [], frames: 0 })
  const sched = { up: 0, down: 0 }
  // Local (not network) conditions: hitch100 = a 100 ms main-thread stall every 1.5 s; fps12 = every frame takes 80 ms;
  // mouse8k = 8000 mouse-move events a second, like a high polling-rate gaming mouse with the look button held.
  let lastHitch = 0
  const busy = (ms) => { const until = performance.now() + ms; while (performance.now() < until) { /* stall */ } }
  const tickFrames = (now) => {
    S.frames++
    if (S.profile === 'hitch100' && now - lastHitch > 1500) { lastHitch = now; busy(100) }
    if (S.profile === 'fps12') busy(80)
    requestAnimationFrame(tickFrames)
  }
  // mouseN = N mouse-move events a second, alternating left and right (net zero turn); mouseturn = 200 a second all one way;
  // mdown = only the look button pressed, no movement.
  let owed = 0, lastMouse = performance.now(), flip = 0
  setInterval(() => {
    const p = S.profile, now = performance.now(), dt = now - lastMouse
    lastMouse = now
    // Attacks on a clean network: hold0/hold2 = left/right button held; tap0/tap2 = clicked (every 0.3 s / 1.5 s).
    const canvasA = document.querySelector('canvas')
    const btn = (type, button) => (type === 'mousedown' ? canvasA : window).dispatchEvent(new MouseEvent(type, { button, bubbles: true, cancelable: true }))
    if (S.attack && S.attack !== p) { btn('mouseup', 0); btn('mouseup', 2); S.attack = '' }
    if (canvasA && (p === 'hold0' || p === 'hold2') && S.attack !== p) { S.attack = p; btn('mousedown', +p.slice(4)) }
    if (canvasA && (p === 'tap0' || p === 'tap2')) {
      S.attack = p
      const every = p === 'tap0' ? 300 : 1500
      if (now - (S.tapAt || 0) > every) { S.tapAt = now; btn('mousedown', +p.slice(3)); setTimeout(() => btn('mouseup', +p.slice(3)), 60) }
    }
    if (!p.startsWith('mouse') && p !== 'mdown') return
    const canvas = document.querySelector('canvas')
    if (!S.held && canvas) { S.held = true; canvas.dispatchEvent(new MouseEvent('mousedown', { button: p.endsWith('R') ? 2 : 1, bubbles: true, cancelable: true })) }
    if (p === 'mdown') return
    const rate = p === 'mouseturn' ? 200 : +p.slice(5).replace('R', '').replace('k', '000')
    owed += rate * dt / 1000
    for (; owed >= 1; owed--) window.dispatchEvent(new MouseEvent('mousemove', { movementX: p === 'mouseturn' ? 1 : flip++ % 2 ? 1 : -1, movementY: 0, bubbles: true }))
  }, 1)
  requestAnimationFrame(tickFrames)
  function delay(dir) {
    const p = S.profile, now = performance.now()
    let at = now
    if (p === 'lag80') at = now + 80
    else if (p.startsWith('jitter')) at = now + Math.random() * +p.slice(6)
    else if (p.startsWith('burst')) { const n = +p.slice(5); at = Math.ceil(now / n) * n }
    else if (p === 'lowrate') { if (dir === 'up') at = Math.ceil(now / 100) * 100 }
    else if (p === 'spike') { const ph = now % 2000; if (ph < 250) at = now - ph + 250 }
    at = Math.max(at, sched[dir])
    sched[dir] = at
    return at - now
  }
  // Strict first-in first-out per direction, like the TCP stream under a WebSocket: a message is never delivered
  // before one queued ahead of it (separate timers could swap two messages that fall due within a millisecond).
  const queues = { up: [], down: [] }, timers = { up: 0, down: 0 }
  function pump(dir) {
    const q = queues[dir]
    timers[dir] = 0
    while (q.length && q[0].at <= performance.now()) q.shift().fn()
    if (q.length) timers[dir] = setTimeout(() => pump(dir), Math.max(0, q[0].at - performance.now()))
  }
  const run = (dir, fn) => {
    const d = delay(dir)
    if (d <= 0.5 && !queues[dir].length) return fn()
    queues[dir].push({ at: performance.now() + d, fn })
    if (!timers[dir]) pump(dir)
  }
  window.WebSocket = class extends Real {
    send(data) {
      if (typeof data === 'string' && data.startsWith('{"t":"in"')) { const m = JSON.parse(data); S.sends.push([performance.now(), m.i[0][0], m.i[m.i.length - 1][0]]) }
      run('up', () => { if (this.readyState === 1) super.send(data) })
    }
    set onmessage(fn) {
      super.onmessage = fn && ((e) => run('down', () => {
        const snap = typeof e.data === 'string' && e.data.startsWith('{"t":"snap"') && /"k":(\\d+),"a":(\\d+)(?:,"b":(-?\\d+),"g":\\[(\\d+),(\\d+)\\])?/.exec(e.data)
        const t0 = performance.now()
        fn.call(this, e)
        if (snap) S.snaps.push([t0, +snap[1], +snap[2], performance.now() - t0, snap[4] == null ? null : +snap[4], snap[5] == null ? null : +snap[5], snap[3] == null ? 0 : +snap[3]])
      }))
    }
    get onmessage() { return super.onmessage }
  }
})()`

;(async () => {
  let dev = null, devLog = ''
  const browsers = []
  try {
    if (!LIVE) {
      execFileSync(process.execPath, [path.join(root, 'build.cjs'), path.join(root, 'dist')], { stdio: 'ignore' })
      dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1'], { cwd: path.join(root, 'server'), stdio: ['ignore', 'pipe', 'pipe'], detached: true })
      dev.stdout.on('data', (d) => (devLog += d)); dev.stderr.on('data', (d) => (devLog += d))
      for (let i = 0; ; i++) {
        try { if ((await fetch(`http://127.0.0.1:${PORT}/api/health`)).ok) break } catch {}
        if (i > 120) throw Error('wrangler dev did not start:\n' + devLog.slice(-2000))
        await sleep(500)
      }
    }
    const url = LIVE ? 'https://riftriot.online/?nettest&notrack' : `http://127.0.0.1:${PORT}/?server=http://127.0.0.1:${PORT}&nettest&notrack`
    const subject = await open(subjectEngine, url, { init: shaper })
    const other = LIVE ? null : await open(subjectEngine === 'chromium' ? 'webkit' : 'chromium', url)
    browsers.push(subject); if (other) browsers.push(other)
    const players = other ? [subject, other] : [subject]
    // Room messages (not snapshots or inputs), printed if the run fails.
    const roomLog = []
    subject.page.on('websocket', (w) => { w.on('framereceived', (f) => { const t = String(f.payload); if (!t.startsWith('{"t":"snap"') && !t.includes('pong')) roomLog.push('< ' + t.slice(0, 140)) }); w.on('framesent', (f) => { const t = String(f.payload); if (!t.startsWith('{"t":"in"') && !t.includes('ping')) roomLog.push('> ' + t.slice(0, 140)) }); w.on('close', () => roomLog.push('closed')) })
    process.on('exit', () => { if (process.exitCode) console.error(roomLog.slice(-14).join('\n')) })
    const stacks = []
    subject.page.on('pageerror', (e) => { if (stacks.length < 3) stacks.push({ at: Date.now(), profile: current, stack: String(e.stack).split('\n').slice(0, 6).join(' | ') }) })
    let current = 'setup'
    for (const o of players) {
      await o.page.waitForSelector('#online-start', { state: 'visible', timeout: 90000 })
      await o.page.click('#online-start')
      await o.page.click(LIVE ? '#create' : '#quick')
      await sleep(1500)
    }
    if (LIVE) {
      await subject.page.waitForSelector('#room-actions button', { timeout: 30000 }); await sleep(2500)
      await subject.page.click('#room-actions button')
      await subject.page.waitForFunction(() => /Vote for a map/.test(document.querySelector('#vote-status').textContent), null, { timeout: 20000 })
    }
    for (const o of players) await o.page.click('#vote-grid .map-card').catch(() => {})
    for (const o of players) await o.page.waitForFunction(() => window.riftNet && window.riftNet() && window.riftNet().snaps > 5, null, { timeout: 60000 })
    const k = subject.page.keyboard
    if (other) { await other.page.keyboard.down('w'); await other.page.keyboard.down('d') }
    // Fast, sustained movement: sprint forward, jump held (bunny hop), with slides, the mobility move and turns.
    await k.down('Shift'); await k.down('w'); await k.down('Space')
    let driving = true
    const drive = (async () => {
      for (let n = 0; driving; n++) {
        await sleep(500)
        if (n % 3 === 0) { await k.down('ArrowLeft'); await sleep(260); await k.up('ArrowLeft') }
        if (n % 4 === 1) await k.press('c')
        if (n % 6 === 2) await k.press('e')
      }
    })()
    const results = []
    for (const profile of PROFILES) {
      current = profile
      await subject.page.evaluate((p) => { window.__shape.profile = p }, profile)
      await sleep(2500) // let the new conditions settle
      const start = await subject.page.evaluate(() => { const S = window.__shape; S.snaps.length = 0; S.sends.length = 0; S.frames = 0; return { c: window.riftNet().correctionCount, t: performance.now() } })
      const samples = []
      const t0 = Date.now()
      while (Date.now() - t0 < seconds * 1000) {
        await sleep(200)
        const n = await subject.page.evaluate(() => { const n = window.riftNet(); return n && { pending: n.pending, p: n.fighters[n.me], t: performance.now() } })
        if (n) samples.push(n)
      }
      const end = await subject.page.evaluate(() => { const S = window.__shape, n = window.riftNet(); return { snaps: S.snaps.slice(), sends: S.sends.slice(), frames: S.frames, count: n.correctionCount, corrections: n.corrections, me: n.me, t: performance.now() } })
      const secs = (end.t - start.t) / 1000
      // What the server did with the inputs, from consecutive snapshot headers.
      let starved = 0, dropped = 0, starvedSnaps = 0, droppedSnaps = 0
      const first = end.snaps[0], last = end.snaps[end.snaps.length - 1]
      // A server that reports its own counts (g: guessed ticks, backlog trims) is read directly: its ack also
      // advances on guessed ticks, so the header arithmetic below would always read zero.
      const reported = first && first[4] != null
      if (reported) { starved = last[4] - first[4]; dropped = last[5] - first[5] }
      else for (let i = 1; i < end.snaps.length; i++) {
        const dk = end.snaps[i][1] - end.snaps[i - 1][1], da = end.snaps[i][2] - end.snaps[i - 1][2]
        if (da < dk) { starved += dk - da; starvedSnaps++ }
        if (da > dk) { dropped += da - dk; droppedSnaps++ }
      }
      const paced = end.snaps.filter((x) => x[6]).length / Math.max(1, end.snaps.length)
      const added = Math.min(end.corrections.length, end.count - start.c)
      const fresh = (added > 0 ? end.corrections.slice(-added) : []).filter(([i]) => i === end.me).map(([, d]) => d).filter((d) => d < 2.5).sort((a, b) => a - b)
      const big = (m) => fresh.filter((d) => d > m).length
      let dist = 0, moving = 0
      for (let i = 1; i < samples.length; i++) {
        const a = samples[i - 1], b = samples[i], d = Math.hypot(b.p.x - a.p.x, b.p.z - a.p.z), dt = (b.t - a.t) / 1000
        if (d < 8 && a.p.hp > 0 && b.p.hp > 0) { dist += d; moving += dt }
      }
      const pend = samples.map((s) => s.pending).sort((a, b) => a - b)
      const cost = end.snaps.map((x) => x[3]).sort((x, y) => x - y)
      const gapsMs = end.snaps.slice(1).map((x, i) => x[0] - end.snaps[i][0]).sort((x, y) => x - y)
      results.push({
        profile, seconds: +secs.toFixed(1), fps: +(end.frames / secs).toFixed(0),
        snapshotsPerSecond: +(end.snaps.length / secs).toFixed(1), inputMessagesPerSecond: +(end.sends.length / secs).toFixed(1),
        serverTicksPerSecond: last && first ? +((last[1] - first[1]) / ((last[0] - first[0]) / 1000)).toFixed(1) : null,
        clientTicksPerSecond: end.sends.length > 1 ? +((end.sends[end.sends.length - 1][2] - end.sends[0][2]) / ((end.sends[end.sends.length - 1][0] - end.sends[0][0]) / 1000)).toFixed(1) : null,
        counts: reported ? 'server-reported: starved = guessed ticks, drop = backlog trims' : 'from acks: starved = reused-input ticks, drop = skipped inputs', pacedShare: +paced.toFixed(2),
        starvedTicks: starved, starvedPerSecond: +(starved / secs).toFixed(1), droppedInputs: dropped, droppedPerSecond: +(dropped / secs).toFixed(1), snapshotsWithDrops: droppedSnaps,
        snapshotHandlingMs: cost.length ? { median: +cost[cost.length >> 1].toFixed(2), p95: +cost[Math.floor(cost.length * 0.95)].toFixed(2), max: +cost[cost.length - 1].toFixed(2) } : null,
        snapshotGapMs: gapsMs.length ? { median: +gapsMs[gapsMs.length >> 1].toFixed(1), p95: +gapsMs[Math.floor(gapsMs.length * 0.95)].toFixed(1), max: +gapsMs[gapsMs.length - 1].toFixed(1) } : null,
        pendingMedian: pend[pend.length >> 1], pendingMax: pend[pend.length - 1],
        ownSpeed: moving ? +(dist / moving).toFixed(1) : null,
        ownCorrections: { over1cm: big(0.01), over10cm: big(0.1), over50cm: big(0.5), perSecondOver10cm: +(big(0.1) / secs).toFixed(2), p95: fresh.length ? +fresh[Math.floor(fresh.length * 0.95)].toFixed(3) : 0, max: fresh.length ? +fresh[fresh.length - 1].toFixed(3) : 0, totalMetres: +fresh.reduce((s, d) => s + d, 0).toFixed(2) },
      })
      console.error(JSON.stringify(results[results.length - 1]))
    }
    driving = false
    await drive
    const errors = { subject: subject.logs.filter((l) => !/WebGL|GPU|AudioContext|favicon/.test(l)).slice(0, 5), other: other ? other.logs.filter((l) => !/WebGL|GPU|AudioContext|favicon/.test(l)).slice(0, 5) : [] }
    console.log(JSON.stringify({ subject: subjectEngine, server: LIVE ? 'live' : 'local', ping: await subject.page.evaluate(() => { const t = document.querySelector('#ping, .ping'); return t ? t.textContent : null }), results, errors, firstErrorStacks: stacks }, null, 1))
  } catch (e) {
    console.error('FAILED: ' + (e && e.stack || e))
    for (const o of browsers) console.error('page logs:', o.logs.slice(-10).join('\n'))
    for (const o of browsers) console.error('page state:', await o.page.evaluate(() => ({ status: document.querySelector('#vote-status')?.textContent, online: !document.querySelector('#online')?.hidden, net: window.riftNet ? JSON.stringify(window.riftNet() && { snaps: window.riftNet().snaps }) : null })).catch((x) => String(x)))
    process.exitCode = 1
  } finally {
    for (const o of browsers) await o.browser.close().catch(() => {})
    if (dev) try { process.kill(-dev.pid, 'SIGTERM') } catch {}
    process.exit(process.exitCode || 0)
  }
})().catch((e) => { console.error(e); process.exit(1) })
