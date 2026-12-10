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
    const [a, b] = await Promise.all([host.page.evaluate(() => window.riftNet()), guest.page.evaluate(() => window.riftNet())])
    const secs = (frames.last - frames.first) / 1000
    console.log(JSON.stringify({
      lag, seconds,
      host: { snaps: a.snaps, k: a.k, pending: a.pending, me: a.me }, guest: { snaps: b.snaps, k: b.k, pending: b.pending, me: b.me },
      frames: { whole: frames.s, delta: frames.d, uncompressedKBps: +(frames.bytes / 1024 / secs).toFixed(1), perSecond: +((frames.s + frames.d) / secs).toFixed(1), inputMessagesPerSecond: +(frames.sent / secs).toFixed(1) },
      viewGapMedian: +gaps.sort((x, y) => x - y)[gaps.length >> 1]?.toFixed(3), viewGapMax: +Math.max(...gaps).toFixed(3),
      moved: a.fighters[a.me] && b.fighters[b.me] ? [a.fighters[a.me].x, b.fighters[b.me].x].map((x) => +x.toFixed(2)) : null,
      missing,
      errors: { host: host.logs.filter((l) => !/WebGL|GPU|AudioContext/.test(l)), guest: guest.logs.filter((l) => !/WebGL|GPU|AudioContext/.test(l)) },
    }, null, 1))
    await host.browser.close(); await guest.browser.close()
  } finally { stop() }
})().catch((e) => { console.error(e); process.exit(1) })
