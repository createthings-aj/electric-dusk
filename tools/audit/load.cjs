// Load test against a local server (never the live one): N private rooms, each with two scripted WebSocket clients
// that vote, then play by sending inputs about 30 times a second (bots fill the other seats). Ramps through room
// counts and reports, per level, how steadily snapshots arrive (the server sends one every 5 ticks = 55.6 ms),
// ping round trips, and the local server's CPU.
//   node tools/audit/load.cjs [levels=10,25,50] [secondsPerLevel=25]
// Note: wrangler dev runs every room in one local process on one core, so this measures rooms per core, the worst
// case. On Cloudflare each room is its own Durable Object and rooms are spread across machines.
const { root, path } = require('./lib.cjs')
const { spawn, execFileSync } = require('child_process')
const levels = (process.argv[2] || '10,25,50').split(',').map(Number), seconds = +(process.argv[3] || 25), PORT = 8790
const base = `http://127.0.0.1:${PORT}`
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const quantile = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(q * s.length))].toFixed(1) : 0 }

function client(code, n, stats) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/api/room/${code}`)
  const id = 'load-' + code + '-' + n
  let seq = 0, lastSnap = 0, timer = 0, pinger = 0, playing = false
  const c = { ws, close: () => { clearInterval(timer); clearInterval(pinger); try { ws.close() } catch {} } }
  ws.onopen = () => {
    ws.send(JSON.stringify({ t: 'hello', id, name: 'Load' + n, fighter: n, delta: true }))
    pinger = setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ t: 'ping', c: performance.now() })), 2000)
  }
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data)
    if (m.t === 'pong') { if (stats.on) stats.ping.push(performance.now() - m.c); return }
    if (m.t === 'state') {
      c.state = m.state
      if (m.state.phase === 'gathering' && m.state.seats.length === 2 && m.state.seats[0].id === id) ws.send(JSON.stringify({ t: 'start' }))
      if (m.state.phase === 'voting' && !m.state.seats.find((s) => s.id === id)?.vote) ws.send(JSON.stringify({ t: 'vote', map: 'signal-works' }))
      return
    }
    if (m.t === 'start' && !playing) {
      playing = true
      stats.started++
      let t = 0
      timer = setInterval(() => {
        if (ws.readyState !== 1) return
        t++
        const i = []
        for (let k = 0; k < 3; k++) {
          const b = (t % 40 === 0 ? 1 << 6 : 0) | (t % 23 === 0 ? 1 : 0) | (t % 9 < 4 ? 1 << 1 : 0)
          i.push([++seq, Math.sin(t / 20), Math.cos(t / 17), b, (t / 30) % 6.28, 0])
        }
        ws.send(JSON.stringify({ t: 'in', i }))
      }, 33)
      return
    }
    if (m.t === 'snap') {
      const now = performance.now()
      if (lastSnap && stats.on) stats.gaps.push(now - lastSnap)
      lastSnap = now
      if (stats.on) stats.snaps++
    }
    if (m.t === 'end') { playing = false; clearInterval(timer) }
  }
  ws.onerror = () => stats.errors++
  ws.onclose = (e) => { if (e.code !== 1000 && e.code !== 1005) stats.closes.push(e.code) }
  return c
}

function cpuOf(pattern) {
  try {
    const out = execFileSync('ps', ['-Ao', 'pcpu,command'], { encoding: 'utf8' })
    return out.split('\n').filter((l) => l.includes(pattern)).reduce((s, l) => s + parseFloat(l), 0)
  } catch { return -1 }
}

;(async () => {
  execFileSync(process.execPath, [path.join(root, 'build.cjs'), path.join(root, 'dist')], { stdio: 'ignore' })
  execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'riftriot-beta', '--local'], { cwd: path.join(root, 'server'), stdio: 'ignore' })
  const dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1'], { cwd: path.join(root, 'server'), stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  let devLog = ''
  dev.stdout.on('data', (d) => (devLog += d)); dev.stderr.on('data', (d) => (devLog += d))
  const stop = () => { try { process.kill(-dev.pid, 'SIGTERM') } catch {} }
  const clients = []
  try {
    for (let i = 0; ; i++) {
      try { if ((await fetch(base + '/api/health')).ok) break } catch {}
      if (i > 120) throw Error('wrangler dev did not start:\n' + devLog.slice(-2000))
      await sleep(500)
    }
    const results = []
    for (const rooms of levels) {
      const stats = { on: false, gaps: [], ping: [], snaps: 0, started: 0, errors: 0, closes: [] }
      for (let r = 0; r < rooms; r++) {
        const { code } = await (await fetch(base + '/api/create', { method: 'POST' })).json()
        clients.push(client(code, 0, stats), client(code, 1, stats))
        await sleep(40)
      }
      // Wait for the votes and countdowns, then measure.
      for (let i = 0; i < 40 && stats.started < rooms * 2; i++) await sleep(500)
      await sleep(2000)
      stats.on = true
      const cpu = []
      for (let s = 0; s < seconds; s++) { await sleep(1000); cpu.push(cpuOf('workerd')) }
      stats.on = false
      results.push({
        rooms, sockets: rooms * 2, playing: stats.started,
        snapGapMs: { p50: quantile(stats.gaps, 0.5), p95: quantile(stats.gaps, 0.95), p99: quantile(stats.gaps, 0.99), max: quantile(stats.gaps, 1) },
        snapsPerSocketPerSec: +(stats.snaps / (rooms * 2) / seconds).toFixed(1),
        pingMs: { p50: quantile(stats.ping, 0.5), p95: quantile(stats.ping, 0.95) },
        serverCpuPct: { mean: +(cpu.reduce((a, b) => a + b, 0) / cpu.length).toFixed(0), max: Math.max(...cpu) },
        errors: stats.errors, unexpectedCloses: stats.closes.length,
      })
      console.log(JSON.stringify(results.at(-1)))
      for (const c of clients.splice(0)) c.close()
      await sleep(4000)
    }
    const errors = devLog.split('\n').filter((l) => /error|exception|uncaught/i.test(l) && !/favicon/.test(l)).slice(0, 8)
    console.log('server log errors:', errors.length ? errors : 'none')
  } finally {
    for (const c of clients) c.close()
    stop()
  }
})()
