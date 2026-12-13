// 以独立手工保存或第三方程序改写的文件验证兼容性。
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto')
const { exportSheet, review } = require('../Source/web/excel.cjs')
const [op, dir] = process.argv.slice(2),
  file = (n) => path.join(dir, n)
const meta = file('baseline.json')
if (op === 'make') {
  fs.mkdirSync(dir, { recursive: true })
  const doc = { projectId: crypto.randomUUID(), data: require('../Source/web/src/seed.js').seed() }
  const sheet = doc.data.groups[3].sheets[0],
    dateId = crypto.randomUUID()
  sheet.cols.push({ name: '交付日期', type: 'date', width: 158, id: dateId, options: [] })
  for (const row of sheet.rows) row.data[dateId] = '2024-02-29'
  fs.writeFileSync(meta, JSON.stringify(doc), { flag: 'wx' })
  fs.writeFileSync(file('fixture.xlsx'), exportSheet(doc, doc.data.groups[3].sheets[0].id), { flag: 'wx' })
} else {
  const doc = JSON.parse(fs.readFileSync(meta))
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.xlsx'))) {
    const { report, next } = review(doc, doc.data.groups[3].sheets[0].id, fs.readFileSync(file(name)))
    if (name === 'edited.xlsx') {
      const sheet = next?.data.groups[3].sheets[0]
      if (!sheet || sheet.rows[0].data[sheet.cols.at(-1).id] !== '2026-12-13')
        throw Error('Excel date import')
      if (!report.changes.some((msg) => msg.includes('2024-02-29 → 2026-12-13')))
        throw Error('Date preview mismatch')
      console.log('OK numeric Excel date', sheet.rows[0].data[sheet.cols.at(-1).id])
    }
    console.log(name, JSON.stringify(report).slice(0, 700))
    if (
      name.includes('reject')
        ? !report.errors
        : report.errors || (!name.includes('fixture') && report.modified !== 1)
    )
      process.exitCode = 1
  }
}
