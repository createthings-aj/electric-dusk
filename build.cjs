const fs = require('node:fs'),
  path = require('node:path'),
  esbuild = require('esbuild')
const root = __dirname
const result = esbuild.buildSync({
  absWorkingDir: root,
  entryPoints: ['src/startup.ts'],
  loader: { '.woff2': 'dataurl' },
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  legalComments: 'eof',
  write: false,
})
const page = fs.readFileSync(path.join(root, 'src/shell.html'), 'utf8')
const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
const notices = ['Three.txt', 'Barlow-Condensed.txt']
  .map(file => fs.readFileSync(path.join(root, 'licenses', file), 'utf8'))
  .join('\n\n')
const bundled = '<script type="module">' + script + '</script>\n' +
  '<script type="text/plain" id="third-party-notices">' + notices + '</script>\n'
fs.writeFileSync(path.join(root, 'Play.html'), page.replace('</body>', () => bundled + '</body>'))

if (process.argv[2]) {
  const directory = path.resolve(process.argv[2])
  fs.mkdirSync(directory, { recursive: true })
  const bytes = result.outputFiles[0].contents
  const hash = require('node:crypto').createHash('sha256').update(bytes).digest('hex').slice(0, 16)
  const filename = 'arena-' + hash + '.js'
  fs.writeFileSync(path.join(directory, filename), bytes)
  const entry = '<script type="module" src="./' + filename + '"></script>\n'
  fs.writeFileSync(path.join(directory, 'index.html'), page.replace('</body>', () => entry + '</body>'))
  fs.writeFileSync(path.join(directory, 'notices.txt'), notices)
}
