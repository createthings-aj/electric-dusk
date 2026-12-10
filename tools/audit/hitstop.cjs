// Hit-stop trial: every 60 fps frame of each fighter's signature landing on a dummy, with hit-stop off and on.
// Writes frames to out/hitstop/<fighter>-<off|on>/NNN.jpg and, with ffmpeg, hitstop-<engine>.mp4 (off left, on right).
const { open, S, fs, start } = require('./lib.cjs')
const { execFileSync } = require('child_process')
const helpers = fs.readFileSync(__dirname + '/page.js', 'utf8')
const engine = process.argv[2] || 'chromium'
const D = S + '/hitstop'
;(async () => {
  const { server, base } = await start()
  const { browser, page, logs } = await open(engine, base + '/hsite/index.html')
  await page.waitForFunction(() => window.A && window.A.ready, null, { timeout: 60000 })
  await page.evaluate(helpers)
  const names = ['air', 'water', 'earth', 'fire'], hits = {}
  for (let id = 0; id < 4; id++) for (const on of [false, true]) {
    const r = await page.evaluate(([id, on]) => {
      A.view.hitStop = on
      A.start('signal-works', 30, 1)
      const dummy = (id + 1) % 4, yaw = Math.PI / 2, Z = -24, AX = -6.2
      for (const k of [0, 1, 2, 3]) if (k !== id && k !== dummy) H.park(k)
      const f = A.match.fighters[id], d = A.match.fighters[dummy]
      const gap = Math.min(3.2, A.styles[id].range - 0.5)
      const reset = () => { H.place(id, AX, Z, yaw); H.place(dummy, AX + gap, Z, -yaw); d.hp = d.maxHealth; f.energy = 100 }
      const inp = (o) => ({ [id]: Object.assign(A.empty(), o), [dummy]: A.empty() })
      reset(); A.tick(120, inp({})); reset(); A.tick(2, inp({}))
      const cam = { from: [AX + gap / 2, 1.3, Z + 5.2], at: [AX + gap / 2, 1.0, Z], fov: 40 }
      A.render(cam)
      A.tick(1, inp({ signature: true }))
      const t0 = A.match.time, frames = []
      let hitAt = -1
      for (let k = 0; k < 112; k++) {
        while (A.match.time < t0 + k / 60) { A.tick(1, inp({})); if (hitAt < 0 && d.hp < d.maxHealth) hitAt = k }
        A.render(cam, 1 / 60)
        if (k < 30) continue
        const src = A.renderer.domElement, c = document.createElement('canvas'); c.width = 640; c.height = Math.round(640 * src.height / src.width)
        const g = c.getContext('2d'); g.drawImage(src, 0, 0, c.width, c.height); g.font = 'bold 22px sans-serif'; g.fillStyle = '#fff'
        g.fillText((on ? 'hit-stop' : 'off') + ' · ' + A.styles[id].move + (hitAt >= 0 && k >= hitAt ? '  (hit +' + Math.round((k - hitAt) * 1000 / 60) + ' ms)' : ''), 12, 28)
        frames.push(c.toDataURL('image/jpeg', 0.88))
      }
      return { frames, hitAt: hitAt - 30, damage: d.maxHealth - d.hp }
    }, [id, on])
    const dir = `${D}/${names[id]}-${on ? 'on' : 'off'}`
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true })
    r.frames.forEach((u, k) => fs.writeFileSync(`${dir}/${String(k).padStart(3, '0')}.jpg`, Buffer.from(u.split(',')[1], 'base64')))
    hits[names[id]] = { hitFrame: r.hitAt, damage: r.damage }
  }
  console.log(engine, JSON.stringify(hits), logs.filter((l) => !/404/.test(l)).slice(0, 5))
  await browser.close(); server.close()
  try {
    const parts = names.map((n) => `${D}/${n}.mp4`)
    for (const n of names)
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '60', '-i', `${D}/${n}-off/%03d.jpg`, '-framerate', '60', '-i', `${D}/${n}-on/%03d.jpg`,
        '-filter_complex', "[0][1]hstack,tpad=stop_mode=clone:stop_duration=0.6",
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', `${D}/${n}.mp4`])
    fs.writeFileSync(`${D}/list.txt`, parts.map((p) => `file '${p}'`).join('\n'))
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', `${D}/list.txt`, '-c', 'copy', `${S}/shots/hitstop-${engine}.mp4`])
    console.log('wrote', `${S}/shots/hitstop-${engine}.mp4`)
  } catch (e) { console.log('ffmpeg step failed:', String(e).slice(0, 300)) }
})()
