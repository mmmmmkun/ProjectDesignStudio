// 在隔离目录对新版本进行离屏交互与文件一致性检查。
const { start, frame } = require('./launch.cjs')
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto')
const { DatabaseSync } = require('node:sqlite')
const { zipSync, unzipSync, strFromU8, strToU8 } = require('../Source/web/node_modules/fflate')
const { review, exportSheet } = require('../Source/web/excel.cjs')
const id = crypto.randomBytes(10).toString('hex')
let app, page
const wait = async () => {
  await page.waitForTimeout(50)
  await page.evaluate(() => window.studio.flush())
  await page.waitForTimeout(40)
}
const click = (s) => page.locator(s).first().click()
const button = (s) => page.getByRole('button', { name: s, exact: true }).first().click()
const read = () =>
  page.evaluate(async () => {
    const r = await window.studio.read()
    if (!r.ok) throw Error(r.error)
    return { ...JSON.parse(r.body), meta: r.meta }
  })
const rpc = async (op, arg) => {
  const r = await page.evaluate(([op, arg]) => window.studio.resource(op, arg), [op, arg])
  assert(r.ok, r.error)
  return r.value
}
const esc = () => page.keyboard.press('Escape')
const key = (k) => page.keyboard.press(k)
const active = (doc) => doc.data.groups[3].sheets[0]
const meta = async () => (await read()).meta
const row = (i, j) => page.locator('tbody tr').nth(i).locator('td.cell').nth(j)
const log = (...s) => console.log('OK', ...s)
const dialog = (file) => app.dialog(file)
const release = process.argv.includes('--release')
const issues = []
async function launch() {
  ;({ app, page } = await start(id, { release, sample: true }))
  page.on('pageerror', (e) => issues.push(String(e)))
  await page.setViewportSize({ width: 1440, height: 920 })
}
const snap = (name) => frame(app, page, 1440, 920, name)
const digest = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const disk = (f) => {
  const db = new DatabaseSync(f, { readOnly: true })
  try {
    return JSON.parse(db.prepare('select body from drafts where id=1').get().body)
  } finally {
    db.close()
  }
}
const apply = async () => {
  await click('.modal .foot .primary')
  await page.locator('.modal').last().waitFor({ state: 'hidden' })
  await wait()
}
const rc = async (i, j) => {
  await row(i, j).click({ button: 'right' })
  await page.locator('.popup').waitFor()
}
const filterCount = () => page.locator('tbody tr').count()
async function child() {
  let w
  for (let i = 0; i < 65; i++) {
    w = page
      .context()
      .browser()
      .contexts()
      .flatMap((c) => c.pages())
      .find((p) => p !== page && !p.isClosed() && p.url().includes('tauri.localhost'))
    if (w) break
    await page.waitForTimeout(100)
  }
  if (!w)
    throw Error(
      'No secondary view ' +
        (await page
          .locator('body')
          .innerText()
          .then((s) => s.slice(-105)))
    )
  w.setDefaultTimeout(5000)
  w.on('pageerror', (e) => issues.push(String(e)))
  await w.locator('.writerTitle').waitFor()
  return w
}
async function finish(w, selector = '.writerFoot .primary') {
  await w.locator(selector).click()
  await page.locator('.writerShield').waitFor({ state: 'hidden' })
  await wait()
}
async function run() {
  await launch()
  assert.equal(await page.locator('.badge').innerText(), 'V1.01')
  const origin = await read(),
    t = active(origin)
  const original = t.rows[0].data[t.cols[5].id]
  await page.locator('.head').nth(6).click()
  await button('编辑列')
  assert.equal(await page.locator('.typegrid').count(), 0)
  await button('更改')
  assert.deepEqual(await page.locator('.typegrid button').allTextContents(), ['描述式', '文章式'])
  await button('文章式')
  await apply()
  const got = () => read().then(active)
  assert.deepEqual((await got()).rows[0].data[t.cols[5].id], { body: original, title: '' })
  await row(0, 5).click()
  const w = await child()
  assert.equal(await w.locator('.writerBody').inputValue(), original)
  const title = '行动与资源循环',
    secret = '保留全文和自定义符号，回合开始时补充资源。'
  const body =
    '# 设计目标\n' +
    secret +
    '\n\n## 规则\n1. 每回合抽取三张卡牌。\n2. **效果** 结算后进入下一阶段。\n\n---\n\n### 待验证\n- 减少重复操作\n- ~~旧的规则~~\n- *资源消耗*'
  await w.locator('.writerTitle').fill(title)
  await w.locator('.writerBody').fill(body)
  await w.locator('.writerBody').selectText()
  await w.locator('[title="加粗"]').click()
  assert.ok((await w.locator('.writerBody').inputValue()).startsWith('**#'))
  await w.keyboard.press('Control+z')
  assert.equal(await w.locator('.writerBody').inputValue(), body)
  await w.locator('.writerFind input').fill('资源')
  await w.keyboard.press('Enter')
  // 查找会在下一帧定位原文，等到第一处命中被选中再核对选区。
  await w.waitForFunction(() => {
    const el = document.querySelector('.writerBody')
    return el && el.selectionStart === el.value.indexOf('资源') && el.selectionEnd === el.selectionStart + 2
  })
  assert.deepEqual(
    await w.locator('.writerBody').evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd)),
    '资源'
  )
  await w.locator('.writerFind input').fill('')
  await w.getByRole('button', { name: '阅读', exact: true }).click()
  assert.equal(await w.locator('.prose strong').innerText(), '效果')
  assert.equal(await w.locator('.prose li').count(), 5)
  await w.waitForTimeout(700)
  await frame(app, w, 900, 830, 'Article')
  await finish(w)
  const entry = () => got().then((t) => t.rows[0].data[t.cols[5].id])
  assert.deepEqual(await entry(), { title, body })
  await key('Control+z')
  await wait()
  assert.equal((await entry()).body, original)
  await key('Control+y')
  await wait()
  assert.deepEqual(await entry(), { title, body })
  await page.locator('.search input').fill(secret)
  assert.equal(await filterCount(), 1)
  await page.locator('.search input').fill('')
  await click('.addcol')
  await page.locator('.modal input').first().fill('设计记录')
  await button('文章式')
  await apply()
  await row(0, 7).click()
  const w2 = await child()
  await w2.locator('.writerBody').fill('这是一段长文。'.repeat(5000))
  await w2.locator('.writerTitle').fill('变更记录')
  await w2.waitForTimeout(700)
  await finish(w2, '.writerFoot .minor')
  assert.equal((await got()).rows[0].data[(await got()).cols[7].id].body.length, 35000)
  log(
    'native article window, conversion, full-text search, toolbar, reader, 35k text, close, single undo and redo'
  )
  // 标题与正文可分开筛选。普通文字列即使不显示快捷加号，仍应支持右键。
  await page.locator('.head').nth(6).click()
  await button('按此列筛选')
  await page.getByLabel('比较方式').selectOption('titleHas')
  await page.getByLabel('筛选值').fill('行动与资源')
  await apply()
  assert.equal(await filterCount(), 1)
  await click('.bar .tool')
  await page.getByLabel('比较方式').selectOption('bodyHas')
  await page.getByLabel('筛选值').fill(secret)
  await apply()
  assert.equal(await filterCount(), 1)
  await button('清除条件')
  const data = await read(),
    out = exportSheet(data, t.id)
  const key1 = 'xl/worksheets/sheet1.xml',
    zip = unzipSync(out)
  const xml = strFromU8(zip[key1])
  assert.ok(xml.includes(title) && !xml.includes(secret))
  assert.equal(review(data, t.id, out).report.errors, 0)
  zip[key1] = strToU8(xml.replace(title, '破坏标题'))
  assert.match(review(data, t.id, zipSync(zip)).report.issues.join(' '), /文章标题只读/)
  log('Excel title only, title tampering blocked')
  await rc(1, 5)
  await button('添加图标')
  await page.locator('.pickergrid button').nth(6).click()
  await click('.tonegrid button')
  await click('.popup .primary')
  await wait()
  await rc(1, 5)
  await snap('Context')
  await button('按此图标筛选')
  const expected = (await got()).rows.filter((r) =>
    Object.values(r.marks || {}).some((x) => x.name === 'Flame')
  ).length
  assert.ok(expected > 1)
  assert.equal(await filterCount(), expected)
  await button('清除条件')
  await rc(1, 5)
  await button('按此图标及颜色筛选')
  assert.equal(await filterCount(), 1)
  await button('清除条件')
  await click('.project')
  await button('编辑图标注释')
  await page.locator('.noteGrid input').nth(6).fill('资源消耗')
  await snap('IconNotes')
  await apply()
  await click('.bar .tool')
  await page.getByLabel('筛选列').selectOption('icons')
  await page.locator('.filterIcons button').nth(6).click()
  assert.match(await page.locator('.filterIcons button').nth(6).getAttribute('title'), /资源消耗/)
  await page.getByLabel('图标范围').selectOption(t.cols[5].id)
  await apply()
  assert.equal(await filterCount(), 1)
  await click('.bar .tool')
  await page.getByLabel('图标范围').selectOption('')
  await page.getByLabel('比较方式').selectOption('iconAll')
  await page.locator('.filterIcons button').nth(7).click()
  await snap('IconFilter')
  await apply()
  assert.equal(await filterCount(), 1)
  await button('清除条件')
  for (const [op, count] of [
    ['iconNone', 28 - expected],
    ['iconMissing', 0],
    ['iconHas', 28],
  ]) {
    await click('.bar .tool')
    await page.getByLabel('筛选列').selectOption('icons')
    await page.getByLabel('比较方式').selectOption(op)
    if (op === 'iconNone') await page.locator('.filterIcons button').nth(6).click()
    await apply()
    assert.equal(await filterCount(), count)
    await button('清除条件')
  }
  await rc(1, 5)
  await button('修改图标颜色')
  await page.locator('.tonegrid button').nth(3).click()
  await click('.popup .primary')
  await wait()
  assert.equal((await got()).rows[1].marks[t.cols[5].id].color, 3)
  await rc(1, 5)
  await button('移除图标')
  await wait()
  assert.ok(!(await got()).rows[1].marks[t.cols[5].id])
  await rc(2, 5)
  await button('添加图标')
  await page.locator('.pickergrid button').nth(6).click()
  await click('.popup .primary')
  await wait()
  await app.close()
  await launch()
  assert.equal((await read()).data.iconNotes.Flame, '资源消耗')
  assert.deepEqual(await entry(), { title, body })
  assert.equal((await got()).rows[2].marks[t.cols[5].id].name, 'Flame')
  await snap('Main')
  await button('语言/Language')
  await click('[lang="en-US"].languageOption')
  await click('.save')
  assert.ok(
    await page
      .locator('.storage')
      .innerText()
      .then((x) => x.includes('Enable autosave'))
  )
  await button('Cancel')
  await row(0, 5).click()
  const english = await child()
  assert.equal(await english.locator('.writerTitle').inputValue(), title)
  assert.equal(await english.locator('.writerFoot .primary').innerText(), 'Save and close')
  await finish(english, '.writerFoot .minor')
  await rc(0, 5)
  await button('Add icon')
  await page.locator('.pickergrid button').nth(6).click()
  await click('.popup .primary')
  await rc(0, 5)
  await button('Filter by this icon')
  assert.ok((await filterCount()) > 0)
  assert.deepEqual(issues, [])
  console.log('PASS icon scope, all, any, exact color, custom notes, changes and cold reload', id)
}
run()
  .catch(async (e) => {
    console.error(e.stack.slice(0, 1050), issues)
    if (page && !page.isClosed()) {
      console.log((await page.locator('body').innerText()).slice(-390))
      await snap('error').catch(() => {})
      for (const w of page.context().pages())
        if (w !== page && !w.isClosed()) await frame(app, w, 920, 790, 'error-child').catch(() => {})
      if (await page.locator('.writerShield').count()) await rpc('articleDestroy').catch(() => {})
      if (await page.locator('.save.pending').count())
        await page.evaluate(() => window.studio.finish(true)).catch(() => {})
    }
    process.exitCode = 1
  })
  .finally(async () => {
    if (app)
      await app.close().catch((e) => {
        console.error(e.message)
        process.exitCode = 1
      })
  })
