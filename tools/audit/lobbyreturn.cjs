// Lobby after a finished match: wins a match as each fighter (?autopilot, after taking a hit) and returns to the
// main menu; the lobby fighter must look as before (it used to stay white from the hit flash).
// Needs dist/ served at 127.0.0.1:8793.   node tools/audit/lobbyreturn.cjs [engine] [tag]
const { open, S } = require('./lib.cjs')
const e = process.argv[2] || 'chromium', tag = process.argv[3] || 'x'
;(async () => { const o = await open(e, 'http://127.0.0.1:8793/?autopilot'); const p = o.page
  await p.waitForSelector('#start:not([disabled])', { timeout: 90000 })
  for (const f of [1, 2, 3, 4]) {
    await p.click(`.pick:nth-child(${f})`)
    await p.click('#start'); await p.waitForTimeout(400); await p.click('#map-grid .map-card'); await p.waitForTimeout(4000)
    // Finish the match: the player wins on the next knockout, and also takes a hit just before.
    await p.evaluate(() => { const m = window.riftMatch(); const foe = m.fighters.find((f) => f !== m.me); m.damage(foe, m.me, 20, m.me.p.clone().set(0, 0, 0)); m.me.score = m.limit - 1; m.damage(m.me, foe, 999, foe.p.clone().set(0, 0, 0)) })
    if (!(await p.waitForSelector('#back', { state: 'visible', timeout: 10000 }).catch(() => null))) { await p.keyboard.press('Escape'); await p.waitForTimeout(400) }
    await p.click('#back'); await p.waitForTimeout(800)
    await p.screenshot({ path: `${S}/white-result-${tag}-${e}-${f}.png` })
  }
  await o.browser.close() })()
