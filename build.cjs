const fs = require('node:fs'),
  path = require('node:path'),
  esbuild = require('esbuild')
const root = __dirname
// The build's version: the git commit, with "+" when built from uncommitted changes. Shown in the lobby and sent
// with beta reports (src/telemetry.ts).
let version = 'local'
try {
  const git = (args) => require('node:child_process').execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
  version = git(['rev-parse', '--short', 'HEAD']) + (git(['status', '--porcelain', '--', 'src', 'build.cjs']) ? '+' : '')
} catch {}
// The logo is inlined so it shows before any script loads. Drop the XML prolog and editor metadata.
const logo = fs
  .readFileSync(path.join(root, 'src/brand/rift-riot-logo.svg'), 'utf8')
  .replace(/<\?xml[^>]*>\s*/, '')
  .replace(/<!--[\s\S]*?-->\s*/g, '')
  .replace(/<metadata>[\s\S]*?<\/metadata>/, '')
  .replace(/<g>\s*<\/g>\s*/g, '')
  .replace('<svg ', '<svg role="img" aria-label="Rift Riot" ')
const page = fs.readFileSync(path.join(root, 'src/shell.html'), 'utf8').replace('<!--rift-riot-logo-->', () => logo)
const notices = ['Three.txt', 'Barlow-Condensed.txt']
  .map((file) => fs.readFileSync(path.join(root, 'licenses', file), 'utf8'))
  .join('\n\n')
const options = {
  absWorkingDir: root,
  entryPoints: ['src/startup.ts'],
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  legalComments: 'eof',
  write: false,
  define: { __RIFT_VERSION__: JSON.stringify(version) },
}

// Play.html: one self-contained file with every asset embedded, for offline play.
const single = esbuild.buildSync({ ...options, loader: { '.woff2': 'dataurl', '.bin': 'dataurl', '.mp3': 'dataurl', '.jpg': 'dataurl' } })
const script = single.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
const bundled =
  '<script type="module">' + script + '</script>\n' +
  '<script type="text/plain" id="third-party-notices">' + notices + '</script>\n'
fs.writeFileSync(path.join(root, 'Play.html'), page.replace('</body>', () => bundled + '</body>'))

// The website: a small script plus content-hashed binary assets that download in parallel.
if (process.argv[2]) {
  const directory = path.resolve(process.argv[2])
  fs.mkdirSync(directory, { recursive: true })
  const site = esbuild.buildSync({
    ...options,
    outdir: directory,
    entryNames: 'arena-[hash]',
    assetNames: 'assets/[name]-[hash]',
    publicPath: './',
    loader: { '.woff2': 'dataurl', '.bin': 'file', '.mp3': 'file', '.jpg': 'file' },
  })
  let entry = ''
  for (const file of site.outputFiles) {
    fs.mkdirSync(path.dirname(file.path), { recursive: true })
    fs.writeFileSync(file.path, file.contents)
    if (file.path.endsWith('.js')) entry = path.basename(file.path)
  }
  const tag = '<script type="module" src="./' + entry + '"></script>\n'
  fs.writeFileSync(path.join(directory, 'index.html'), page.replace('</body>', () => tag + '</body>'))
  fs.writeFileSync(path.join(directory, 'notices.txt'), notices)
  fs.copyFileSync(path.join(root, 'src/privacy.html'), path.join(directory, 'privacy.html'))
  // Tab and home-screen icons (src/brand).
  for (const f of ['favicon.svg', 'favicon.ico', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'])
    fs.copyFileSync(path.join(root, 'src/brand', f), path.join(directory, f))
}
