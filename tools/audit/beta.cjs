// Beta features end to end, against a local server (never the live one):
//   ping readout in an online match, the in-game feedback form (sent through the server to a local stand-in for the Google Form), the lobby version label and privacy page, error and match reports reaching the database, and the server's abuse limits.
// Chromium hosts and WebKit joins.   node tools/audit/beta.cjs
const { open, S, root, fs, path } = require('./lib.cjs')
const { spawn, execFileSync } = require('child_process')
const PORT = 8791, base = `http://127.0.0.1:${PORT}`
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const out = {}
// A stand-in for the Google Form: the server sends feedback here during this check, never to the real form.
const http = require('http'), qs = require('querystring')
const formPosts = []
const FORM_PORT = 8797
http.createServer((req, res) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => { formPosts.push({ path: req.url, ...qs.parse(b) }); res.end('ok') }) }).listen(FORM_PORT, '127.0.0.1')
;(async () => {
  execFileSync(process.execPath, [path.join(root, 'build.cjs'), path.join(root, 'dist')], { stdio: 'ignore' })
  const server = path.join(root, 'server')
  // A fresh local database for this check.
  fs.rmSync(path.join(server, '.wrangler/state/v3/d1'), { recursive: true, force: true })
  execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'riftriot-beta', '--local'], { cwd: server, stdio: 'ignore' })
  const dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--var', `FEEDBACK_FORM_POST:http://127.0.0.1:${FORM_PORT}/formResponse`], { cwd: server, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  let devLog = ''
  dev.stdout.on('data', (d) => (devLog += d)); dev.stderr.on('data', (d) => (devLog += d))
  const browsers = []
  try {
    for (let i = 0; ; i++) {
      try { if ((await fetch(base + '/api/health')).ok) break } catch {}
      if (i > 120) throw Error('wrangler dev did not start:\n' + devLog.slice(-2000))
      await sleep(500)
    }
    // ── Server limits, from a plain client ──
    const code = (await (await fetch(base + '/api/create', { method: 'POST' })).json()).code
    const probe = (send) => new Promise((done) => {
      const ws = new WebSocket(`ws://127.0.0.1:${PORT}/api/room/${code}`)
      const got = []
      ws.onopen = () => send(ws)
      ws.onmessage = (e) => got.push(JSON.parse(e.data))
      ws.onclose = (e) => done({ code: e.code, got })
      setTimeout(() => { try { ws.close() } catch {} ; done({ code: 'open', got }) }, 4000)
    })
    const big = await probe((ws) => ws.send(JSON.stringify({ t: 'ping', c: 1, pad: 'x'.repeat(9000) })))
    const flood = await probe((ws) => { for (let i = 0; i < 600; i++) ws.send(JSON.stringify({ t: 'ping', c: i })) })
    const named = await probe((ws) => { ws.send(JSON.stringify({ t: 'hello', id: 'probe-name', name: 'F_u_c_k', fighter: 0 })); setTimeout(() => ws.close(1000), 600) })
    out.limits = {
      oversizedClosedWith: big.code,
      floodClosedWith: flood.code, floodPongs: flood.got.filter((m) => m.t === 'pong').length,
      offensiveNameShownAs: named.got.filter((m) => m.t === 'state').at(-1)?.state.seats.find((s) => s.id === 'probe-name')?.name,
    }

    // ── Two browsers, one online match ──
    const url = `${base}/?server=${base}&nettest&telemetrytest`
    const host = await open('chromium', url), guest = await open('webkit', url)
    browsers.push(host, guest)
    out.version = await host.page.textContent('#version')
    out.privacyStatus = (await fetch(base + '/privacy.html')).status
    for (const o of [host, guest]) {
      await o.page.waitForSelector('#online-start', { state: 'visible', timeout: 90000 })
      await o.page.click('#online-start'); await o.page.click('#quick'); await sleep(1500)
    }
    for (const o of [host, guest]) await o.page.click('#vote-grid .map-card').catch(() => {})
    for (const o of [host, guest]) await o.page.waitForFunction(() => window.riftNet && window.riftNet() && window.riftNet().snaps > 5, null, { timeout: 60000 })
    await sleep(5000)
    out.ping = {}
    for (const [name, o] of [['chromium', host], ['webkit', guest]]) {
      out.ping[name] = await o.page.evaluate(() => ({ shown: !document.querySelector('#ping-wrap').hidden, text: document.querySelector('#ping').textContent, tone: document.querySelector('#ping-wrap').className }))
      await o.page.screenshot({ path: `${S}/beta-hud-${name}.png` })
    }
    // A thrown error in the page is reported.
    await host.page.evaluate(() => setTimeout(() => { throw new Error('beta-check error') }))
    // Feedback from the pause menu: typing "p" in it must not resume the match, it asks for a type first, then it sends.
    await host.page.keyboard.press('Escape'); await sleep(400)
    await host.page.click('#feedback-pause'); await sleep(300)
    await host.page.keyboard.type('Testing p from the pause menu')
    await host.page.click('#feedback-send'); await sleep(200)
    const noKind = await host.page.textContent('#feedback-note')
    await host.page.click('#feedback-kinds [data-kind="I found a bug"]')
    await host.page.fill('#feedback-email', 'tester@example.com')
    await host.page.screenshot({ path: `${S}/beta-feedback-form-chromium.png` })
    await host.page.click('#feedback-send')
    await host.page.waitForSelector('#feedback.sent .feedback-thanks', { timeout: 10000 }).catch(() => {})
    await host.page.screenshot({ path: `${S}/beta-feedback-sent-chromium.png` })
    const sent = await host.page.evaluate(() => document.querySelector('#feedback').classList.contains('sent'))
    await sleep(3000)
    const bad = await host.page.evaluate(async (u) => (await fetch(u + '/api/feedback', { method: 'POST', body: JSON.stringify({ kind: 'Not a choice', text: 'x' }) })).status, base)
    out.feedback = {
      noKindNote: noKind, sent, closedItself: await host.page.evaluate(() => document.querySelector('#feedback').hidden),
      stillPaused: await host.page.evaluate(() => !document.querySelector('#panel').hidden), badKindStatus: bad, formPosts,
    }
    await host.page.screenshot({ path: `${S}/beta-pause-chromium.png` })
    await sleep(1200)
    // Leave the match from both, which sends the match-end records, then let the room record its end.
    for (const o of [host, guest]) { await o.page.keyboard.press('Escape').catch(() => {}); await sleep(300); await o.page.click('#back').catch(() => {}) }
    await sleep(3000)
    out.consoleErrors = { chromium: host.logs.filter((l) => /error/i.test(l) && !/beta-check|404/.test(l)).slice(0, 3), webkit: guest.logs.filter((l) => /error/i.test(l) && !/beta-check|404/.test(l)).slice(0, 3) }
    for (const o of browsers.splice(0)) await o.browser.close()
    await sleep(1500)
    const rows = (sql) => JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'riftriot-beta', '--local', '--json', '--command', sql], { cwd: server, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0].results
    out.database = {
      events: rows("SELECT kind, browser, COUNT(*) AS n FROM events GROUP BY kind, browser ORDER BY kind"),
      error: rows("SELECT data FROM events WHERE kind = 'error' LIMIT 1")[0]?.data,
      matchEnd: rows("SELECT data FROM events WHERE kind = 'end' LIMIT 1")[0]?.data,
    }
    const serverErrors = devLog.split('\n').filter((l) => /error|exception|uncaught/i.test(l) && !/favicon/.test(l)).slice(0, 6)
    out.serverLogErrors = serverErrors.length ? serverErrors : 'none'
    console.log(JSON.stringify(out, null, 1))
  } finally {
    for (const o of browsers) await o.browser.close().catch(() => {})
    try { process.kill(-dev.pid, 'SIGTERM') } catch {}
    process.exit(0)
  }
})()
