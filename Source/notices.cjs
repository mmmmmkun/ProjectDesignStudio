// 按实际构建的 Windows 依赖收集本地发行许可和来源，不把开发工具打入程序。
const fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process')
const notices = new Map(),
  summary = [],
  unresolved = []
const content = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').trim()
const add = (name, text) => {
  if (!text) return
  if (!notices.has(text)) notices.set(text, new Set())
  notices.get(text).add(name)
}
const dependencies = cp
  .execFileSync(
    'cargo',
    [
      'tree',
      '--locked',
      '--offline',
      '-e',
      'normal,no-proc-macro',
      '--prefix',
      'none',
      '--format',
      '{p}|{l}',
    ],
    { encoding: 'utf8' }
  )
  .split(/\r?\n/)
  .map((l) => l.replace(/ \(\*\)$/, ''))
const registries = path.join(process.env.CARGO_HOME, 'registry/src')
const roots = fs.readdirSync(registries).map((p) => path.join(registries, p))
const licenses = (dir) =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((f) => f.isFile() && /^(licen[sc]e|copyright|notice|copying)([.-].*)?$/i.test(f.name))
    .map((f) => content(path.join(dir, f.name)))
for (const line of [...new Set(dependencies)].sort()) {
  const parts = /^(\S+) v(\S+)\|(.+)$/.exec(line)
  if (!parts) continue
  const [, n, v, l] = parts
  const base = roots.map((p) => path.join(p, n + '-' + v)).find((p) => fs.existsSync(p))
  if (!base) throw Error('missing dependency ' + n)
  const texts = licenses(base)
  if (n === 'alloc-stdlib') texts.push(content('alloc-stdlib.LICENSE'))
  if (n === 'webview2-com' || n === 'webview2-com-sys') texts.push(content('webview2-rs.LICENSE'))
  const name = n + ' ' + v
  if (!texts.length) unresolved.push(name + ' ' + l)
  for (const text of texts) add(name, text)
  summary.push(name + '   ' + l + '   https://crates.io/crates/' + n + '/' + v)
}
for (const name of [
  'react',
  'react-dom',
  'scheduler',
  'lucide-react',
  'fflate',
  'saxes',
  'xmlchars',
  '@noble/hashes',
]) {
  const base = path.join(__dirname, 'web/node_modules', name),
    pkg = require(path.join(base, 'package.json'))
  const texts = licenses(base)
  if (name === 'saxes') texts.push(content(path.join(__dirname, 'saxes.LICENSE')))
  for (const text of texts) add(name, text)
  summary.push(name + ' ' + pkg.version + '   ' + pkg.license + '   https://www.npmjs.com/package/' + name)
}
const output = [
  '项目编制工坊 V1.01 | Third-party software notices',
  'SQLite is in the public domain. https://www.sqlite.org/copyright.html',
  'Microsoft Edge WebView2 Runtime is provided separately on Windows. https://developer.microsoft.com/microsoft-edge/webview2/',
  ...summary,
  '',
  ...[...notices]
    .map(([text, names]) => [...names].join(', ') + '\n\n' + text)
    .join('\n\n-------------------\n\n')
    .split('\n'),
].join('\r\n')
fs.writeFileSync('../Release/ThirdPartyNotices.txt', output)
if (unresolved.length) throw Error(unresolved.join(', '))
console.log(summary.length, Buffer.byteLength(output), 'Packages without separate license text:', unresolved)
