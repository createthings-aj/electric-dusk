const { buildSync } = require('esbuild')
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { execFileSync } = require('node:child_process')
const dir = mkdtempSync(join(tmpdir(), 'electric-dusk-tests-'))
try {
  const test = join(dir, 'match.cjs')
  const bundle = buildSync({
    absWorkingDir: __dirname,
    entryPoints: ['tests/match.ts'],
    platform: 'node',
    bundle: true,
    write: false,
  })
  writeFileSync(test, bundle.outputFiles[0].contents)
  execFileSync(process.execPath, [test], { stdio: 'inherit' })
} finally {
  rmSync(dir, { recursive: true, force: true })
}
