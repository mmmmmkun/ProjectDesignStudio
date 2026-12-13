// 在空白会话验证项目、模板、日期、拖动和兼容性。所有写入都在专用的临时目录。
const { start, frame } = require('./launch.cjs'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path')
const { today, validDate, datePredicate, shiftDate, excelDate } = require('../Source/web/dates.cjs')
const { exportSheet, review } = require('../Source/web/excel.cjs')
const { zipSync, unzipSync, strFromU8, strToU8 } = require('../Source/web/node_modules/fflate')
const id = require('node:crypto').randomBytes(10).toString('hex'),
  release = process.argv.includes('--release')
let app, page
const errors = []
async function launch(options = {}) {
  ;({ app, page } = await start(id, { release, ...options }))
  page.on('pageerror', (err) => errors.push(err.message))
  await page.setViewportSize({ width: 1440, height: 920 })
}
const click = (s) => page.locator(s).first().click()
const key = (k) => page.keyboard.press(k)
const button = (t) => page.getByRole('button', { name: t, exact: true }).first().click()
const read = async () => {
  await page.waitForTimeout(45)
  return page.evaluate(async () => {
    await window.studio.flush()
    const r = await window.studio.read()
    if (!r.ok) throw Error(r.error)
    return { ...JSON.parse(r.body), meta: r.meta }
  })
}
const sheet = async () => (await read()).data.groups[0].sheets[0]
const head = (i) => page.locator('thead .head').nth(i)
const cell = (i, j) => page.locator('tr[data-ordinal="' + i + '"] td.cell').nth(j)
const label = (s) => page.getByLabel(s, { exact: true }).first()
const confirm = async () => {
  await click('.modal .foot .primary')
  await page.locator('.modal').last().waitFor({ state: 'hidden' })
  await read()
}
const addDate = async (name, auto = false) => {
  await page.locator('.modal input').first().fill(name)
  await button('日期式')
  if (auto) await label('新增条目时自动填写当天日期').check()
  await confirm()
}
const todayISO = today()
async function run() {
  assert.ok(validDate('2024-02-29') && !validDate('2025-02-29') && !validDate('2026-13-01'))
  const mid = '2026-01-01'
  for (const [op, yes, no] of [
    ['thisWeek', '2025-12-29', '2026-01-05'],
    ['nextSeven', '2026-01-08', mid],
    ['pastSeven', '2025-12-25', mid],
    ['thisMonth', mid, '2025-12-31'],
    ['yesterday', '2025-12-31', mid],
    ['tomorrow', '2026-01-02', mid],
    ['dateToday', mid, '2025-12-31'],
  ]) {
    const ok = datePredicate({ op }, mid)
    assert(ok(yes) && !ok(no) && !ok(''), op)
  }
  assert.equal(excelDate('60', true, false), null)
  assert.equal(excelDate('61', true, false), '1900-03-01')
  assert.equal(excelDate('0', true, true), '1904-01-01')
  await launch()
  const root = app.dir,
    initial = await read()
  assert.equal(initial.meta.untitled, true)
  assert.equal(initial.data.name, '未命名项目')
  assert.equal((await sheet()).rows.length, 0)
  assert.equal(initial.meta.recent.length, 0)
  assert.equal(await page.locator('.branding').textContent(), '项目编制工坊')
  await frame(app, page, 1440, 920, 'Blank')
  await app.close()
  assert(!fs.existsSync(initial.meta.file))
  await launch()
  await click('.addcol')
  await addDate('预计完成日期')
  await click('.bar .add')
  assert.equal(
    await cell(0, 3)
      .innerText()
      .then((x) => x.trim()),
    '—'
  )
  await cell(0, 3).click()
  assert.equal(await label('输入日期').inputValue(), todayISO)
  await key('Escape')
  const deadline = (await sheet()).cols[3].id
  assert.equal((await sheet()).rows[0].data[deadline], '')
  await cell(0, 3).click()
  await label('输入日期').fill('2025-02-29')
  assert(await page.locator('.calendar .primary').isDisabled())
  await label('输入日期').fill('2024-02-29')
  await button('确定')
  await cell(0, 3).click()
  assert.equal(await label('输入日期').inputValue(), '2024-02-29')
  await button('今天')
  await frame(app, page, 1440, 920, 'Calendar')
  await button('确定')
  await head(2).click()
  await button('在左侧插入列')
  await addDate('创建日期', true)
  const created = (await sheet()).cols[1].id
  assert.equal((await sheet()).rows[0].data[created], '')
  await click('.bar .add')
  assert.equal((await sheet()).rows[1].data[created], todayISO)
  await page.locator('thead .head').filter({ hasText: '说明' }).click()
  await button('在右侧插入列')
  await page.locator('.modal input').first().fill('负责人')
  await confirm()
  assert.deepEqual(
    (await sheet()).cols.map((c) => c.name),
    ['名称', '创建日期', '说明', '负责人', '已完成', '预计完成日期']
  )
  await cell(1, 5).click()
  await label('输入日期').fill(shiftDate(todayISO, -1))
  await button('确定')
  await click('.bar .add')
  await head(6).click()
  await button('按此列筛选')
  const compare = () => label('比较方式')
  await compare().selectOption('dateBefore')
  await button('使用今天')
  await confirm()
  assert.equal(await page.locator('tr[data-identity]').count(), 1)
  for (const [op, n] of [
    ['dateToday', 1],
    ['isEmpty', 1],
    ['notEmpty', 2],
    ['dateAfter', 1],
    ['dateRange', 2],
    ['sameYear', 2],
  ]) {
    await click('.bar .tool')
    await compare().selectOption(op)
    if (op === 'dateAfter' || op === 'dateRange') await label('筛选值').fill(shiftDate(todayISO, -1))
    if (op === 'dateRange') await label('结束日期').fill(todayISO)
    if (op === 'sameYear') await label('筛选值').fill(todayISO.slice(0, 4))
    await confirm()
    assert.equal(
      await page.locator('tr[data-identity]').count(),
      op === 'sameYear' && todayISO.endsWith('01-01') ? 1 : n,
      op
    )
  }
  await button('清除条件')
  await head(6).click()
  await button('升序')
  assert.equal(
    (await page.locator('tbody tr[data-identity]').first().locator('td.date').last().innerText()).trim(),
    shiftDate(todayISO, -1)
  )
  await button('清除条件')
  const data = await read(),
    t = await sheet()
  const bytes = exportSheet(data, t.id)
  assert.equal(review(data, t.id, bytes).report.errors, 0)
  const files = unzipSync(bytes),
    name = 'xl/worksheets/sheet1.xml',
    xml = strFromU8(files[name])
  files[name] = strToU8(xml.replace(todayISO, '2023-02-29'))
  assert.match(review(data, t.id, zipSync(files)).report.issues.join(' '), /日期/)
  const bad = structuredClone(data)
  delete bad.meta
  bad.data.groups[0].sheets[0].rows[0].data[deadline] = '2026-02-29'
  assert.equal((await page.evaluate((d) => window.studio.write(JSON.stringify(d)), bad)).ok, false)
  const fixed = structuredClone(data)
  delete fixed.meta
  assert.equal((await page.evaluate((d) => window.studio.write(JSON.stringify(d)), fixed)).ok, true)
  console.log(
    'OK date editor, empty, defaults, leap years, real filters, sorting, workbook, invalid dates refused'
  )
  await click('[title="偏好设置"]')
  await button('常规设置')
  await frame(app, page, 1440, 920, 'General')
  await key('Escape')
  await page.setViewportSize({ width: 800, height: 650 })
  await page.locator('main.grid').evaluate((el) => (el.scrollLeft = el.scrollWidth))
  assert((await page.locator('.addcol').boundingBox()).x < 10)
  await click('.addcol')
  await key('Escape')
  await page.setViewportSize({ width: 1440, height: 920 })
  const getWidths = () =>
    page.locator('th').evaluateAll((list) => list.map((el) => el.getBoundingClientRect().width))
  const b = await page.locator('.resizer').nth(2).boundingBox(),
    w1 = await getWidths()
  await page.mouse.move(b.x + 2, b.y + 15)
  await page.mouse.down()
  await page.mouse.move(b.x - 98, b.y + 15, { steps: 9 })
  await page.mouse.up()
  const w2 = await getWidths()
  assert.equal(w2[3], w1[3] - 100)
  assert.equal(w1[2], w2[2])
  await page.setViewportSize({ width: 1760, height: 940 })
  assert.deepEqual(await getWidths(), w2)
  await page.setViewportSize({ width: 1440, height: 920 })
  await cell(0, 0).click({ button: 'right' })
  await button('添加图标')
  assert.deepEqual(
    await page.locator('.pickergrid button').evaluateAll((list) => list.slice(0, 6).map((b) => b.title)),
    ['圆形', '方形', '菱形', '三角形', '对勾', '旗帜']
  )
  await frame(app, page, 1440, 920, 'Symbols')
  await page.locator('.pickergrid button').nth(3).click()
  await click('.popup .primary')
  const go = async (a, b, ratio) => {
    const pos = async (i) => page.locator('tr[data-ordinal="' + i + '"] .index').boundingBox()
    const p = await pos(a),
      q = await pos(b)
    await page.mouse.move(p.x + 45, p.y + p.height * 0.5)
    await page.mouse.down()
    await page.mouse.move(q.x + 45, q.y + q.height * ratio, { steps: 8 })
  }
  const ids = async () => (await sheet()).rows.map((r) => r.id)
  const [a, c, e] = await ids()
  await go(0, 2, 0.5)
  await frame(app, page, 1440, 920, 'Swap')
  await page.mouse.up()
  assert.deepEqual(await ids(), [e, c, a])
  await key('Control+z')
  assert.deepEqual(await ids(), [a, c, e])
  await go(0, 2, 0.87)
  await frame(app, page, 1440, 920, 'Insert')
  await page.mouse.up()
  assert.deepEqual(await ids(), [c, e, a])
  await key('Control+z')
  assert.deepEqual(await ids(), [a, c, e])
  await key('Control+y')
  assert.deepEqual(await ids(), [c, e, a])
  await go(2, 0, 0.12)
  await page.mouse.up()
  assert.deepEqual(await ids(), [a, c, e])
  await go(2, 0, 0.5)
  await key('Escape')
  await page.mouse.up()
  assert.deepEqual(await ids(), [a, c, e])
  await page.evaluate(() => window.__finish())
  await button('取消')
  console.log(
    'OK frozen add, left/right insertion, column shrink, 36 icons, exact swap/insert, both directions, undo/redo/cancel'
  )
  if (!release) {
    const saved = path.join(root, '项目.gdesign')
    app.dialog(null, null)
    await key('Control+s')
    assert.equal((await read()).meta.untitled, true)
    app.dialog(saved)
    await key('Control+s')
    await page.waitForFunction(() => !document.querySelector('.save').title.includes('Ctrl+S'))
    assert.equal((await read()).meta.file, saved)
    assert.equal((await read()).data.name, '项目')
    assert(!fs.existsSync(data.meta.file))
    const custom = path.join(root, '我的模板')
    fs.mkdirSync(custom)
    await click('[title="偏好设置"]')
    await button('常规设置')
    await label('启动方式').selectOption('recent')
    app.dialog(custom)
    await button('选择目录')
    await confirm()
    await click('.project')
    await button('保存为模板')
    await page.locator('.modal input').fill('交付')
    await button('保存模板')
    await read()
    const out = path.join(custom, '交付.gtemplate')
    assert(fs.existsSync(out))
    assert.equal(JSON.parse(fs.readFileSync(out)).groups[0].sheets[0].cols[1].defaultToday, true)
    await app.close()
    await launch()
    assert.equal((await read()).meta.file, saved)
    assert.equal((await read()).data.name, '项目')
    assert.equal((await read()).meta.templatePath, custom)
    assert.deepEqual(await ids(), [a, c, e])
    assert.equal((await sheet()).rows[0].data[deadline], todayISO)
    assert.equal((await sheet()).cols[2].width, w2[3])
    assert.equal((await sheet()).rows[0].marks[t.cols[0].id].name, 'Triangle')
    await click('[title="偏好设置"]')
    await button('常规设置')
    await label('启动方式').selectOption('blank')
    await button('恢复默认目录')
    await confirm()
    await app.close()
    await launch()
    assert.equal((await read()).meta.untitled, true)
    assert(fs.existsSync(saved) && fs.existsSync(out))
    await app.close()
    await launch({ args: [saved] })
    assert.equal((await read()).meta.file, saved)
    assert.equal((await read()).data.name, '项目')
    console.log(
      'OK unnamed project first-save/cancel, custom templates, last vs blank startup, explicit file, cold reload'
    )
  } else {
    await page.evaluate(() => window.__finish())
    await button('不保存')
  }
  assert.deepEqual(errors, [])
  console.log('PASS project', id)
}
run()
  .catch(async (e) => {
    console.error(e.stack.slice(0, 1250), errors)
    await page?.screenshot({ path: path.join(app.dir, 'error.png') }).catch(() => {})
    await page?.evaluate(() => window.studio.finish(true)).catch(() => {})
    process.exitCode = 1
  })
  .finally(async () => {
    await app?.close().catch((e) => {
      console.error(e)
      process.exitCode = 1
    })
  })
