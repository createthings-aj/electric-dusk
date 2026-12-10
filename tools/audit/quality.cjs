// Adaptive resolution in a real offline match. Test-only URL hooks make frames slow on purpose:
// ?slowgpu=N costs N ms per frame at full resolution, scaled by pixel count (so lowering resolution helps);
// ?slowcpu=N costs N ms flat (so it does not). Logs the level once a second.
// Usage: node tools/audit/quality.cjs [chromium|webkit] [gpu ms] [cpu ms] [seconds]
const { open, S, fs, start } = require('./lib.cjs')
fs.mkdirSync(S + '/shots', { recursive: true })
const engine = process.argv[2] || 'chromium', gpu = Number(process.argv[3] || 0), cpu = Number(process.argv[4] || 0), secs = Number(process.argv[5] || 40)
;(async () => {
  const { server, base } = await start()
  const { browser, page, logs } = await open(engine, `${base}/site/index.html?qualitytest&slowgpu=${gpu}&slowcpu=${cpu}${process.env.QUERY || ""}`)
  await page.waitForFunction(() => !document.querySelector('#start').disabled, null, { timeout: 90000 })
  await page.click('.pick:nth-child(1)'); await page.click('#start'); await page.waitForTimeout(500)
  await page.click('#map-grid .map-card'); await page.waitForTimeout(400)
  await page.mouse.move(640, 360); await page.mouse.down(); await page.mouse.up()
  const trace = []
  for (let s = 0; s < secs; s++) {
    // Wander about so the view changes, without starting fights on purpose.
    await page.keyboard.down('KeyW'); await page.mouse.move(640 + 80 * Math.sin(s), 360, { steps: 4 }); await page.waitForTimeout(700); await page.keyboard.up('KeyW'); await page.waitForTimeout(300)
    const q = await page.evaluate(() => window.riftQuality())
    trace.push([s + 1, q.level, +q.ratio.toFixed(3)])
  }
  await page.screenshot({ path: `${S}/shots/quality-${engine}-gpu${gpu}-cpu${cpu}.jpg`, quality: 80 })
  const changes = trace.filter((t, i) => i === 0 || t[1] !== trace[i - 1][1])
  console.log(JSON.stringify({ engine, gpu, cpu, final: trace.at(-1), changes, logs: logs.filter((l) => !/404/.test(l)).slice(0, 5) }))
  await browser.close(); server.close()
})()
