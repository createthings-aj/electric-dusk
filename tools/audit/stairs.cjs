// Runs tools/audit/stairs.ts (bundled with esbuild, like the tests): bunny-hop momentum on every stair flight.
//   node tools/audit/stairs.cjs             in Node
//   node tools/audit/stairs.cjs --browsers  the same script inside Chromium and WebKit, to confirm the engines agree
const { buildSync } = require('esbuild'); const fs = require('fs'), path = require('path'), os = require('os')
const { execFileSync } = require('child_process')
const root = path.resolve(__dirname, '../..')
const browsers = process.argv.includes('--browsers')
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rift-stairs-'))
const b = buildSync({ absWorkingDir: root, entryPoints: ['tools/audit/stairs.ts'], platform: browsers ? 'browser' : 'node', format: browsers ? 'iife' : 'cjs', bundle: true, write: false, loader: { '.jpg': 'empty', '.mp3': 'empty', '.bin': 'empty', '.woff2': 'empty' } })
const file = path.join(dir, 's.cjs')
fs.writeFileSync(file, b.outputFiles[0].contents)
;(async () => {
  try {
    if (!browsers) return execFileSync(process.execPath, [file], { stdio: 'inherit' })
    const { chromium, webkit } = require(process.env.PLAYWRIGHT || '/Users/AJ/Documents/Codex/2026-12-07/how-x20/work/qa/node_modules/playwright')
    const outs = {}
    for (const [name, type] of [['chromium', chromium], ['webkit', webkit]]) {
      const br = await type.launch(); const page = await br.newPage(); const lines = []
      page.on('console', (m) => lines.push(m.text())); page.on('pageerror', (e) => lines.push('ERROR ' + e.message))
      await page.setContent('<html><body></body></html>'); await page.addScriptTag({ path: file }); await page.waitForTimeout(300)
      outs[name] = lines.join('\n'); await br.close()
    }
    console.log(outs.chromium)
    console.log(outs.chromium === outs.webkit ? '\nWebKit output is identical to Chromium.' : '\nWEBKIT DIFFERS:\n' + outs.webkit)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})()
