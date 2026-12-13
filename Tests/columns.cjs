// 用临时示例复核列编辑、标签配色与保存。正式程序不调用系统文件选择器。
const { start, frame } = require('./launch.cjs')
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path')
const id = require('node:crypto').randomBytes(10).toString('hex'),
  release = process.argv.includes('--release')
let app, page
const errors = []
async function launch() {
  ;({ app, page } = await start(id, { sample: true, release }))
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 1120, height: 720 })
}
const loc = (s) => page.locator(s)
const button = (name) => page.getByRole('button', { name, exact: true }).first().click()
const key = (k) => page.keyboard.press(k)
async function read() {
  await page.waitForTimeout(80)
  const r = await page.evaluate(async () => {
    await window.studio.flush()
    return window.studio.read()
  })
  assert(r.ok, r.error)
  return { ...JSON.parse(r.body), meta: r.meta }
}
const sheet = async () => (await read()).data.groups[3].sheets[0]
// 大表滚动会主动收起表头菜单。先将目标列移入视口，等滚动事件完成再单击。
const menu = async (i) => {
  const head = loc('.head').nth(i)
  await head.evaluate(async (el) => {
    el.scrollIntoView({ block: 'nearest', inline: 'center' })
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
  })
  await head.click()
}
async function edit(i, title) {
  await menu(i)
  await button('编辑列')
  assert.equal(await loc('.currentType .typeValue').innerText(), title)
  assert.equal(await loc('.typegrid').count(), 0)
}
const current = () => loc('tbody tr[data-ordinal="0"] td.cell').nth(1)
const tone = (el) => el.evaluate((e) => e.style.getPropertyValue('--tag-color'))
const save = async () => {
  await loc('.modal .foot .primary').click()
  await loc('.modal').waitFor({ state: 'hidden' })
  await read()
}
const pick = async (name, n) => {
  await button('设置「' + name + '」的颜色')
  const sw = loc('.tagSwatches button')
  assert.equal(await sw.count(), 20)
  await sw.nth(n).click()
  assert.equal(await sw.nth(n).getAttribute('aria-pressed'), 'true')
}
async function layout() {
  const measured = await page.evaluate(() => {
    const boxes = [
      ...document.querySelectorAll(
        '.typegrid button,.tagSwatches button,.tagOption,.currentType,.columnFields'
      ),
    ]
    return boxes
      .filter((b) => b.scrollWidth > b.clientWidth + 1)
      .map((b) => [b.innerText, b.scrollWidth, b.clientWidth])
  })
  assert.deepEqual(measured, [])
}
async function run() {
  await launch()
  const baseline = await sheet(),
    first = baseline.cols[1],
    auto = await tone(current().locator('span.tag'))
  assert.equal(auto, '#b0bdce')
  for (const [n, k] of [
    [1, '描述式'],
    [4, '数字式'],
    [7, '布尔式'],
    [3, '标签式'],
  ]) {
    await edit(n, k)
    await layout()
    await key('Escape')
  }
  await edit(2, '标签式')
  assert.equal(await loc('.currentType button').count(), 0)
  await frame(app, page, 1120, 720, 'Column')
  await pick('普通', 0)
  await frame(app, page, 1120, 720, 'TagColors')
  await layout()
  await button('取消')
  assert.equal(await tone(current().locator('span.tag')), auto)
  await edit(2, '标签式')
  await button('删除标签「普通」')
  assert.match(await loc('.modal .err').innerText(), /使用/)
  await pick('普通', 0)
  await pick('传说', 19)
  await save()
  assert.deepEqual((await sheet()).cols[1].tagColors, { 普通: 0, 传说: 19 })
  assert.deepEqual((await sheet()).rows, baseline.rows)
  const changed = await tone(current().locator('span.tag'))
  assert.equal(changed, '#d28c94')
  await key('Control+z')
  assert.deepEqual((await sheet()).cols[1], first)
  await key('Control+y')
  assert.equal((await sheet()).cols[1].tagColors.普通, 0)
  await current().click()
  assert.equal(await tone(loc('.popup .tag').first()), changed)
  await key('Escape')
  await menu(2)
  await button('按此列筛选')
  assert.equal(
    await loc('.choices i')
      .first()
      .evaluate((el) => el.style.backgroundColor),
    'rgb(210, 140, 148)'
  )
  await loc('.choices button').first().click()
  await save()
  assert.equal(
    await loc('tr[data-identity]').count(),
    baseline.rows.filter((r) => r.data[first.id][0] === '普通').length
  )
  console.log('OK edit shows current type, 20 colors, cancel, used option, undo/redo, menu and filter')
  await app.close()
  await launch()
  assert.equal(await tone(current().locator('span.tag')), changed)
  await loc('.addcol').click()
  await loc('.modal input').first().fill('验收类别')
  await button('标签式')
  const input = loc('.modal input[placeholder*="输入标签"]')
  await input.fill('普通、临时、__proto__')
  await key('Enter')
  await pick('普通', 2)
  await pick('临时', 3)
  await button('删除标签「临时」')
  await pick('__proto__', 4)
  await frame(app, page, 920, 580, 'Narrow')
  await layout()
  await save()
  const add = (await sheet()).cols.at(-1)
  assert.deepEqual(add.options, ['普通', '__proto__'])
  assert.deepEqual(add.tagColors, { 普通: 2, ['__proto__']: 4 })
  assert.equal((await sheet()).cols[1].tagColors.普通, 0)
  await edit(8, '标签式')
  await button('更改')
  assert.equal(await loc('.typegrid button').count(), 7)
  await layout()
  await button('日期式')
  assert.equal(await loc('.tagbox').count(), 0)
  await save()
  assert.equal((await sheet()).cols.at(-1).tagColors, undefined)
  await loc('[title="偏好设置"]').click()
  await button('雾蓝白')
  await button('应用')
  await edit(2, '标签式')
  await button('设置「普通」的颜色')
  await frame(app, page, 1160, 760, 'LightTags')
  await layout()
  await button('自动配色')
  await save()
  assert.equal(await tone(current().locator('span.tag')), auto)
  assert.deepEqual((await sheet()).cols[1].tagColors, { 传说: 19 })
  await loc('.languageBtn').click()
  await loc('.languageOption[lang="en-US"]').click()
  await page.waitForFunction(() => document.documentElement.lang === 'en-US')
  await loc('.addcol').click()
  await frame(app, page, 920, 580, 'NewColumn')
  await layout()
  await key('Escape')
  await menu(2)
  await button('Edit column')
  await button('Set color for 普通')
  await layout()
  await key('Escape')
  console.log(
    'OK cold open, independent same-name tags, deletion, automatic color, empty column retype, light theme and English'
  )
  if (!release) {
    await loc('.languageBtn').click()
    await loc('.languageOption[lang="zh-CN"]').click()
    await page.waitForFunction(() => document.documentElement.lang === 'zh-CN')
    await loc('.project').click()
    await button('保存为模板')
    await loc('.modal input').fill('配色检查')
    await button('保存模板')
    const f = path.join((await read()).meta.templatePath, '配色检查.gtemplate')
    const data = JSON.parse(fs.readFileSync(f))
    assert.deepEqual(data.groups[3].sheets[0].cols[1].tagColors, { 传说: 19 })
    await loc('.project').click()
    await button('从模板创建项目')
    await page.getByRole('radio', { name: '配色检查' }).check()
    await button('创建项目')
    await loc('.modal').waitFor({ state: 'hidden' })
    assert.equal((await sheet()).rows.length, 0)
    assert.deepEqual((await sheet()).cols[1].tagColors, { 传说: 19 })
    console.log('OK template round trip')
  }
  assert.deepEqual(errors, [])
  console.log('PASS column editor and tag colors', id)
}
run()
  .catch(async (e) => {
    console.error(e.stack.slice(0, 1400), errors)
    await page?.screenshot({ path: path.join(app.dir, 'error.png') }).catch(() => {})
    await page?.evaluate(() => window.studio.finish(true)).catch(() => {})
    process.exitCode = 1
  })
  .finally(async () => {
    await app?.close().catch((e) => {
      console.error(e.message)
      process.exitCode = 1
    })
  })
