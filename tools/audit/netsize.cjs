// Runs tools/audit/netsize.ts (bundled like the tests).
const { buildSync } = require('esbuild'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), { execFileSync } = require('node:child_process')
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rift-netsize-')), out = path.join(dir, 'netsize.cjs')
try {
  const b = buildSync({ absWorkingDir: path.join(__dirname, '../..'), entryPoints: ['./tools/audit/netsize.ts'], platform: 'node', bundle: true, write: false })
  fs.writeFileSync(out, b.outputFiles[0].contents)
  execFileSync(process.execPath, [out], { stdio: 'inherit' })
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
