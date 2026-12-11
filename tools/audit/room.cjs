// Room element picker on a local wrangler dev (never live): Chromium hosts, WebKit joins by code and switches
// element; checks both browsers grey out the other player's element.   node tools/audit/room.cjs
const { open, S, root, path } = require('./lib.cjs')
const { spawn, execFileSync } = require('child_process')
const PORT = 8795, base = `http://127.0.0.1:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  execFileSync(process.execPath, [path.join(root, 'build.cjs'), path.join(root, 'dist')], { stdio: 'ignore' })
  const dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1'], { cwd: path.join(root, 'server'), stdio: 'ignore', detached: true })
  const bs = []
  try {
    for (let i = 0; ; i++) { try { if ((await fetch(base + '/api/health')).ok) break } catch {} ; if (i > 120) throw Error('no dev'); await sleep(500) }
    const url = `${base}/?server=${base}`
    const host = await open('chromium', url), guest = await open('webkit', url); bs.push(host, guest)
    for (const o of [host, guest]) await o.page.waitForSelector('#online-start', { state: 'visible', timeout: 90000 })
    await host.page.click('.pick:nth-child(1)'); await guest.page.click('.pick:nth-child(1)')
    await host.page.click('#online-start'); await host.page.click('#create')
    await host.page.waitForSelector('#room-code:not(:empty)'); const code = await host.page.textContent('#room-code')
    await guest.page.click('#online-start'); await guest.page.fill('#join-code', code); await guest.page.press('#join-code', 'Enter')
    await guest.page.waitForSelector('#room-fighters', { state: 'visible' }); await sleep(1500)
    const state = (p) => p.evaluate(() => [...document.querySelectorAll('#room-fighters .pick')].map((b) => (b.getAttribute('aria-pressed') === 'true' ? '*' : '') + (b.disabled ? 'x' : '') + b.getAttribute('aria-label')))
    const before = { host: await state(host.page), guest: await state(guest.page) }
    await guest.page.click('#room-fighters .pick[data-fighter="3"]'); await sleep(1500)
    const after = { host: await state(host.page), guest: await state(guest.page), seats: await host.page.$$eval('#seats li', (l) => l.map((x) => x.textContent.trim()).slice(0, 2)) }
    await guest.page.screenshot({ path: `${S}/ui2-room-webkit.png` })
    console.log(JSON.stringify({ before, after, errors: [...host.logs, ...guest.logs].filter((l) => !/404/.test(l)).slice(0, 3) }, null, 0))
  } finally { for (const o of bs) await o.browser.close().catch(() => {}); try { process.kill(-dev.pid, 'SIGTERM') } catch {} }
})()
