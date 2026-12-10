// Shared helpers for the audit captures: build, serve, open Chromium or WebKit, save images.
// Playwright is not a project dependency. Point PLAYWRIGHT at an installed copy, e.g.
//   PLAYWRIGHT=/path/to/node_modules/playwright node tools/audit/sheets.cjs
const fs = require('fs'), path = require('path'), http = require('http')
const root = path.resolve(__dirname, '../..'), out = path.join(__dirname, 'out')
const PW = process.env.PLAYWRIGHT || '/Users/AJ/Documents/Codex/2026-12-07/how-x20/work/qa/node_modules/playwright'
const { chromium, webkit } = require(PW)
function build() {
  const { execFileSync } = require('child_process')
  execFileSync(process.execPath, [path.join(root, 'build.cjs'), path.join(out, 'site')], { stdio: 'inherit' })
  const esbuild = require(path.join(root, 'node_modules/esbuild'))
  const dir = path.join(out, 'hsite')
  fs.mkdirSync(dir, { recursive: true })
  const r = esbuild.buildSync({ entryPoints: [path.join(__dirname, 'harness.ts')], bundle: true, format: 'esm', target: 'es2022', write: false, outdir: dir,
    entryNames: 'harness', assetNames: 'assets/[name]-[hash]', publicPath: './', nodePaths: [path.join(root, 'node_modules')],
    loader: { '.woff2': 'dataurl', '.bin': 'file', '.mp3': 'file', '.jpg': 'file' } })
  for (const f of r.outputFiles) { fs.mkdirSync(path.dirname(f.path), { recursive: true }); fs.writeFileSync(f.path, f.contents) }
  const page = fs.readFileSync(path.join(out, 'site/index.html'), 'utf8').replace(/<script type="module" src="[^"]+"><\/script>/, '<style>#lobby,#hud,#panel,#phone-gate,.nameplate,.foe-outline{display:none!important}</style><script type="module" src="./harness.js"></script>')
  fs.writeFileSync(path.join(dir, 'index.html'), page)
}
const types = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.bin': 'application/octet-stream', '.txt': 'text/plain' }
function serve() {
  return new Promise((done) => {
    const server = http.createServer((q, s) => {
      const file = path.join(out, decodeURIComponent(q.url.split('?')[0]))
      if (!file.startsWith(out) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { s.writeHead(404); return s.end() }
      s.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(s)
    }).listen(0, '127.0.0.1', () => done({ server, base: 'http://127.0.0.1:' + server.address().port }))
  })
}
async function open(engine, url, opts = {}) {
  const type = engine === 'webkit' ? webkit : chromium
  const browser = await type.launch({ headless: true, ...(engine === 'chromium' ? { channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] } : {}) })
  const context = await browser.newContext({ viewport: opts.viewport || { width: 1280, height: 720 }, deviceScaleFactor: opts.dpr || 1, hasTouch: !!opts.touch, isMobile: engine === 'chromium' && !!opts.mobile })
  const page = await context.newPage()
  const logs = []
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()) })
  page.on('pageerror', e => logs.push('pageerror: ' + e.message))
  if (opts.init) await page.addInitScript(opts.init)
  await page.goto(url)
  return { browser, context, page, logs }
}
async function harness(engine, base, opts) {
  const o = await open(engine, base + '/hsite/index.html', opts)
  await o.page.waitForFunction(() => window.A && window.A.ready, null, { timeout: 90000 })
  await o.page.evaluate(fs.readFileSync(path.join(__dirname, 'page.js'), 'utf8'))
  return o
}
function save(dataUrl, file) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64')) }
module.exports = { build, serve, open, harness, save, out, root, fs, path }
/** Builds (unless NOBUILD=1) and serves out/. Frame sheets go to out/shots. */
async function start() { if (!process.env.NOBUILD) build(); return serve() }
module.exports.start = start
module.exports.S = path.join(out, 'shots')
