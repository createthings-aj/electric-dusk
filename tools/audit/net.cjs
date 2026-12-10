// Online check against a local server: builds dist/, starts `wrangler dev` in server/, then a Chromium host and a
// WebKit guest join one quick match and play it for a while (?nettest, ?lag=N each way).
// Reports snapshot messages (whole vs delta, uncompressed bytes per second, from Chromium's WebSocket frames),
// whether both browsers agree on every fighter's position, and console errors.
//   node tools/audit/net.cjs [lagMs=0] [seconds=25]
const { open, root, fs, path } = require('./lib.cjs')
const { spawn, execFileSync } = require('child_process')
const lag = +(process.argv[2] || 0), seconds = +(process.argv[3] || 25), PORT = 8787
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  execFileSync(process.execPath, [path.join(root, 'build.cjs'), path.join(root, 'dist')], { stdio: 'ignore' })
  const dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1'], { cwd: path.join(root, 'server'), stdio: ['ignore', 'pipe', 'pipe'] })
  let devLog = ''
  dev.stdout.on('data', (d) => (devLog += d)); dev.stderr.on('data', (d) => (devLog += d))
  const stop = () => { try { process.kill(-dev.pid) } catch {} ; dev.kill('SIGTERM') }
  try {
    for (let i = 0; ; i++) {
      try { if ((await fetch(`http://127.0.0.1:${PORT}/api/health`)).ok) break } catch {}
      if (i > 120) throw Error('wrangler dev did not start:\n' + devLog.slice(-2000))
      await sleep(500)
    }
    const url = `http://127.0.0.1:${PORT}/?server=http://127.0.0.1:${PORT}&nettest&lag=${lag}`
    const host = await open('chromium', url), guest = await open('webkit', url)
    const missing = []
    for (const o of [host, guest]) o.page.on('response', (r) => { if (r.status() >= 400) missing.push(r.status() + ' ' + r.url()) })
    const frames = { s: 0, d: 0, bytes: 0, first: 0, last: 0, sent: 0 }
    const cdp = await host.page.context().newCDPSession(host.page)
    await cdp.send('Network.enable')
    cdp.on('Network.webSocketFrameSent', ({ response }) => { if (response.payloadData.startsWith('{"t":"in"') && frames.first) frames.sent++ })
    cdp.on('Network.webSocketFrameReceived', ({ response }) => {
      const p = response.payloadData
      if (!p.startsWith('{"t":"snap"')) return
      const now = Date.now(); frames.first ||= now; frames.last = now
      frames.bytes += p.length
      if ('d' in JSON.parse(p)) frames.d++; else frames.s++
    })
    for (const o of [host, guest]) {
      await o.page.waitForSelector('#online-start', { state: 'visible', timeout: 90000 })
      await o.page.click('#online-start')
      await o.page.click('#quick')
      await sleep(1500)
    }
    // Both vote for the first map, which ends the vote; then the countdown runs.
    for (const o of [host, guest]) await o.page.click('#vote-grid .map-card').catch(() => {})
    for (const o of [host, guest]) await o.page.waitForFunction(() => window.riftNet && window.riftNet() && window.riftNet().snaps > 5, null, { timeout: 60000 })
    // Hold forward and strafe on the host, sprint and jump on the guest, so both move.
    await host.page.keyboard.down('w'); await guest.page.keyboard.down('w'); await guest.page.keyboard.down('d')
    const gaps = []
    const t0 = Date.now()
    while (Date.now() - t0 < seconds * 1000) {
      await sleep(1000)
      const [a, b] = await Promise.all([host.page.evaluate(() => window.riftNet()), guest.page.evaluate(() => window.riftNet())])
      // Compare at matching server ticks only roughly: report the largest position gap between the two views.
      if (a && b) gaps.push(Math.max(...a.fighters.map((f, i) => Math.hypot(f.x - b.fighters[i].x, f.z - b.fighters[i].z))))
      if (Math.random() < 0.3) await guest.page.keyboard.press('Space')
    }
    // On-screen jumps: sample drawn positions every frame for 10 s and take the second difference
    // (a steady walk or turn gives ~0; a correction shows as a spike). Respawns (moves over 3 m) are skipped.
    const jumps = async (page) => page.evaluate(() => new Promise((done) => {
      const seen = [], offs = []; const t0 = performance.now()
      const grab = () => { const n = window.riftNet(); if (n) { seen.push([...n.drawn.filter((_, i) => i !== n.me), n.fighters[n.me].hp > 0 ? n.eye : null]); offs.push([n.correctionCount, n.offsets]) } if (performance.now() - t0 < 10000) requestAnimationFrame(grab); else done({ seen, offs }) }
      requestAnimationFrame(grab)
    })).then(({ seen, offs }) => {
      // Correction glide: the largest frame-to-frame change of a drawn offset on frames without a new correction.
      let glide = 0, glides = 0
      for (let t = 1; t < offs.length; t++) if (offs[t][0] === offs[t - 1][0]) offs[t][1].forEach((o, i) => {
        const p = offs[t - 1][1][i], d = Math.hypot(o[0] - p[0], o[1] - p[1], o[2] - p[2])
        if (d > 1e-6) glides++
        glide = Math.max(glide, d)
      })
      let rival = 0, own = 0, over = 0
      for (let t = 2; t < seen.length; t++) seen[t].forEach((p, i) => {
        const a = seen[t - 1][i], b = seen[t - 2][i]
        if (!p || !a || !b) return // own view while knocked out
        if (Math.hypot(p[0] - a[0], p[2] - a[2]) > 3 || Math.hypot(a[0] - b[0], a[2] - b[2]) > 3) return
        const j = Math.hypot(p[0] - 2 * a[0] + b[0], p[1] - 2 * a[1] + b[1], p[2] - 2 * a[2] + b[2])
        if (i === seen[t].length - 1) own = Math.max(own, j); else rival = Math.max(rival, j)
        if (j > 0.1) over++
      })
      return { glideStepMax: +glide.toFixed(3), glideFrames: glides, frames: seen.length, rivalMax: +rival.toFixed(3), ownMax: +own.toFixed(3), spikesOver10cm: over }
    })
    await Promise.all([host.page.evaluate(() => window.riftNet()), guest.page.evaluate(() => window.riftNet())])
    const [jh, jg] = await Promise.all([jumps(host.page), jumps(guest.page)])
    const corr = async (page) => page.evaluate(() => { const n = window.riftNet(); return { me: n.me, humans: n.humans, c: n.corrections } }).then(({ me, humans, c }) => {
      const pick = (f) => c.filter(([i, d]) => f(i) && d > 1e-4 && d < 2.5).map(([, d]) => d).sort((x, y) => x - y)
      const sum = (v) => v.length ? { nonzero: v.length, p50: +v[v.length >> 1].toFixed(3), p95: +v[Math.floor(v.length * 0.95)].toFixed(3), max: +v[v.length - 1].toFixed(3) } : null
      return { own: sum(pick((i) => i === me)), humanRivals: sum(pick((i) => i !== me && humans.includes(i))), bots: sum(pick((i) => i !== me && !humans.includes(i))) }
    })
    const [ch, cg] = await Promise.all([corr(host.page), corr(guest.page)])
    const [a, b] = await Promise.all([host.page.evaluate(() => window.riftNet()), guest.page.evaluate(() => window.riftNet())])
    const secs = (frames.last - frames.first) / 1000
    console.log(JSON.stringify({
      lag, seconds,
      host: { snaps: a.snaps, k: a.k, pending: a.pending, me: a.me }, guest: { snaps: b.snaps, k: b.k, pending: b.pending, me: b.me },
      frames: { whole: frames.s, delta: frames.d, uncompressedKBps: +(frames.bytes / 1024 / secs).toFixed(1), perSecond: +((frames.s + frames.d) / secs).toFixed(1), inputMessagesPerSecond: +(frames.sent / secs).toFixed(1) },
      viewGapMedian: +gaps.sort((x, y) => x - y)[gaps.length >> 1]?.toFixed(3), viewGapMax: +Math.max(...gaps).toFixed(3),
      moved: a.fighters[a.me] && b.fighters[b.me] ? [a.fighters[a.me].x, b.fighters[b.me].x].map((x) => +x.toFixed(2)) : null,
      missing,
      jumps: { host: jh, guest: jg },
      corrections: { host: ch, guest: cg },
      errors: { host: host.logs.filter((l) => !/WebGL|GPU|AudioContext/.test(l)), guest: guest.logs.filter((l) => !/WebGL|GPU|AudioContext/.test(l)) },
    }, null, 1))
    const shots = path.join(__dirname, 'out/shots/shots'); fs.mkdirSync(shots, { recursive: true })
    await host.page.screenshot({ path: path.join(shots, `net-host-chromium-lag${lag}.jpg`), quality: 85 })
    await guest.page.screenshot({ path: path.join(shots, `net-guest-webkit-lag${lag}.jpg`), quality: 85 })
    await host.browser.close(); await guest.browser.close()
  } finally { stop() }
})().catch((e) => { console.error(e); process.exit(1) })
