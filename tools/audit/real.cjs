const { open, S, fs, start } = require('./lib.cjs')
fs.mkdirSync(S, { recursive: true })
const engine = process.argv[2] || 'chromium', throttle = Number(process.argv[3] || 0), tag = engine + (throttle ? '-cpu' + throttle + 'x' : '')
const init = () => { window.__ft = []; const raf = window.requestAnimationFrame.bind(window); let last = 0; window.requestAnimationFrame = (cb) => raf((t) => { if (window.__rec) { if (last) window.__ft.push(t - last); last = t } else last = 0; cb(t) }) }
const stats = (a) => { const s = [...a].sort((x, y) => x - y), q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))]; return { n: a.length, mean: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2), p50: +q(.5).toFixed(1), p95: +q(.95).toFixed(1), p99: +q(.99).toFixed(1), max: +s.at(-1).toFixed(1), over20: a.filter(x => x > 20).length, over33: a.filter(x => x > 33.4).length } }
;(async () => {
  const { server, base } = await start()
  const t0 = Date.now()
  const { browser, page, context, logs } = await open(engine, base + '/site/index.html', { init })
  let cdp
  if (engine === 'chromium') { cdp = await context.newCDPSession(page); await cdp.send('Performance.enable'); if (throttle) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle }) }
  await page.waitForFunction(() => !document.querySelector('#start').disabled, null, { timeout: 90000 })
  const out = { tag, loadMs: Date.now() - t0 }
  const shot = (n) => page.screenshot({ path: `${S}/shots/ui-${n}-${tag}.png` })
  await page.waitForTimeout(600); await shot('lobby')
  await page.click('.pick:nth-child(4)'); await page.waitForTimeout(500); await shot('lobby-fire')
  await page.click('#guide'); await page.waitForTimeout(400); await shot('help'); await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  await page.click('.pick:nth-child(1)')
  await page.click('#start'); await page.waitForTimeout(500); await shot('maps')
  await page.click('#map-grid .map-card'); await page.waitForTimeout(400)
  await page.mouse.move(640, 360); await page.mouse.down(); await page.mouse.up()
  await page.waitForTimeout(1500); await shot('hud-start')
  // Play: sprint around, look, attack. Record frame times.
  const heap = []
  const sample = async () => { if (!cdp) return; const m = (await cdp.send('Performance.getMetrics')).metrics; heap.push([Date.now(), m.find(x => x.name === 'JSHeapUsedSize').value]) }
  await page.evaluate(() => { window.__ft = []; window.__rec = true })
  await page.keyboard.down('KeyW'); await page.keyboard.down('ShiftLeft')
  const secs = Number(process.argv[4] || 24)
  for (let i = 0; i < secs * 5; i++) {
    await page.mouse.down(); await page.mouse.move(640 + 60 * Math.sin(i / 3), 360 + 8 * Math.sin(i / 5), { steps: 2 }); await page.mouse.up()
    if (i % 7 === 3) await page.keyboard.press('Space')
    if (i % 23 === 11) await page.keyboard.press('KeyE')
    if (i % 31 === 5) await page.mouse.click(640, 360, { button: 'right' })
    if (i % 41 === 20) await page.keyboard.press('KeyQ')
    if (i === 40) await shot('hud-a'); if (i === 80) await shot('hud-b')
    if (i === 60) { await page.keyboard.down('Tab'); await page.waitForTimeout(250); await shot('tab'); await page.keyboard.up('Tab') }
    await sample(); await page.waitForTimeout(170)
  }
  await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft')
  const ft = await page.evaluate(() => { window.__rec = false; return window.__ft })
  out.frames = stats(ft)
  if (heap.length) { let drops = 0, grown = 0, biggest = 0; for (let i = 1; i < heap.length; i++) { const d = heap[i][1] - heap[i - 1][1]; if (d < -200000) { drops++; biggest = Math.max(biggest, -d) } else if (d > 0) grown += d } out.heap = { startMB: +(heap[0][1] / 1e6).toFixed(1), endMB: +(heap.at(-1)[1] / 1e6).toFixed(1), gcDrops: drops, biggestDropMB: +(biggest / 1e6).toFixed(1), allocMBperSec: +(grown / 1e6 / ((heap.at(-1)[0] - heap[0][0]) / 1000)).toFixed(2) } }
  await shot('hud-end')
  await page.keyboard.press('Escape'); await page.waitForTimeout(400); await shot('pause')
  out.dom = await page.evaluate(() => ({ nodes: document.querySelectorAll('*').length, canvas: [document.querySelector('canvas').width, document.querySelector('canvas').height], dpr: devicePixelRatio }))
  out.logs = logs.filter(l => !/404/.test(l)).slice(0, 8)
  console.log(JSON.stringify(out))
  fs.writeFileSync(`${S}/shots/real-${tag}.json`, JSON.stringify({ ...out, ft }))
  await browser.close()
  server.close()
})().catch(e => { console.error(e); process.exit(1) })
