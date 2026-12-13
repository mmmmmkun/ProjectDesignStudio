// 生成可嵌入 Tauri 可执行文件的离线界面和程序图标。
const fs = require('node:fs'),
  path = require('node:path')
const esbuild = require('esbuild')
const out = path.resolve(__dirname, '../dist')
fs.mkdirSync(out, { recursive: true })
fs.copyFileSync('index.html', path.join(out, 'index.html'))
esbuild.buildSync({
  entryPoints: ['src/app.jsx'],
  bundle: true,
  jsx: 'automatic',
  minify: true,
  legalComments: 'eof',
  target: 'chrome120',
  define: { 'process.env.NODE_ENV': '"production"' },
  outfile: path.join(out, 'ui.js'),
})
const { PNG } = require('pngjs')
const src = PNG.sync.read(fs.readFileSync('../icons/studio.png'))
const sizes = [16, 24, 32, 48, 64, 128, 256]
const ico = Buffer.alloc(6 + sizes.length * 16)
ico.writeUInt16LE(1, 2)
ico.writeUInt16LE(sizes.length, 4)
const parts = [ico]
let offset = ico.length
for (const [i, side] of sizes.entries()) {
  const image = new PNG({ width: side, height: side })
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const pix = [0, 0, 0, 0]
      let count = 0
      for (let sy = Math.floor((y * src.height) / side); sy < Math.floor(((y + 1) * src.height) / side); sy++)
        for (
          let sx = Math.floor((x * src.width) / side);
          sx < Math.floor(((x + 1) * src.width) / side);
          sx++
        ) {
          count++
          const at = (sy * src.width + sx) * 4
          for (let c = 0; c < 4; c++) pix[c] += src.data[at + c]
        }
      for (let c = 0; c < 4; c++) image.data[(y * side + x) * 4 + c] = Math.round(pix[c] / count)
    }
  const bytes = PNG.sync.write(image)
  const e = 6 + i * 16
  ico[e] = ico[e + 1] = side % 256
  ico.writeUInt16LE(1, e + 4)
  ico.writeUInt16LE(32, e + 6)
  ico.writeUInt32LE(bytes.length, e + 8)
  ico.writeUInt32LE(offset, e + 12)
  offset += bytes.length
  parts.push(bytes)
}
fs.writeFileSync('../icons/studio.ico', Buffer.concat(parts))
