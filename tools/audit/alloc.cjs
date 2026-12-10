// Garbage by function: a four-bot match played in the harness (sim ticks plus full renders) under Chromium's
// sampling heap profiler, counting objects that were later collected. Prints the top allocating functions
// with their source file, so render-side and sim-side garbage can be told apart.
const { open, start, S, fs } = require('./lib.cjs')
const seconds = +(process.argv[2] || 12)
;(async () => {
  const { server, base } = await start()
  const { browser, page } = await open('chromium', base + '/hsite/index.html')
  await page.waitForFunction(() => window.A && window.A.ready, null, { timeout: 60000 })
  const cdp = await page.context().newCDPSession(page)
  // Warm up for 15 game seconds (shader programs, baked wave frames, first casts) so only steady-state garbage is counted.
  await page.evaluate(async () => { A.start('signal-works', 30, 1); for (let k = 0; k < 1350; k++) { A.tick(1); if (k % 3 === 0) A.render({ follow: 0, fov: 70 }, 1 / 60); if (k % 90 === 0) await new Promise(r => setTimeout(r, 30)) } })
  await cdp.send('HeapProfiler.enable')
  await cdp.send('HeapProfiler.startSampling', { samplingInterval: 2048, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true })
  const ms = await page.evaluate(async (seconds) => {
    // 60 fps of renders, 90 Hz of sim ticks, like the game.
    const t0 = performance.now(); let acc = 0
    for (let f = 0; f < seconds * 60; f++) {
      acc += 1.5; while (acc >= 1) { A.tick(1); acc-- }
      A.render({ follow: 0, fov: 70 }, 1 / 60)
      if (f % 30 === 0) await new Promise(r => setTimeout(r, 0))
    }
    return performance.now() - t0
  }, seconds)
  const { profile } = await cdp.send('HeapProfiler.stopSampling')
  const self = new Map()
  const walk = (n) => {
    const f = n.callFrame, key = (f.functionName || '(anon)') + ' ' + (f.url.split('/').pop() || '') + ':' + (f.lineNumber + 1)
    const size = n.selfSize || 0
    if (size) self.set(key, (self.get(key) || 0) + size)
    for (const c of n.children || []) walk(c)
  }
  walk(profile.head)
  const total = [...self.values()].reduce((a, b) => a + b, 0)
  const rows = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25)
  console.log(`total ${(total / 1e6).toFixed(1)} MB in ${(ms / 1000).toFixed(1)} s of play = ${(total / 1e6 / (seconds)).toFixed(2)} MB per game second`)
  for (const [k, v] of rows) console.log(((v / total) * 100).toFixed(1).padStart(5) + '%  ' + (v / 1e6 / seconds).toFixed(2).padStart(5) + ' MB/s  ' + k)
  fs.writeFileSync(`${S}/alloc.json`, JSON.stringify(rows))
  await browser.close(); server.close()
})().catch(e => { console.error(e); process.exit(1) })
