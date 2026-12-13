// 用独立偏好目录验证实际桌面程序。正式构建只执行无需原生选取文件的部分。
const { start, frame } = require('./launch.cjs')
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto'),
  assert = require('node:assert/strict')
const { exportSheet, review } = require('../Source/web/excel.cjs')
const { setLanguage, tr } = require('../Source/web/locale.cjs')
const { zipSync, unzipSync, strFromU8, strToU8 } = require('../Source/web/node_modules/fflate')
const zh = require('../Source/Locales/zh-CN.json'),
  en = require('../Source/Locales/en-US.json')
const release = process.argv.includes('--release')
const id = crypto.randomBytes(10).toString('hex')
let app, page
const errors = []
const hash = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const click = (s) => page.locator(s).first().click()
const button = (name) => page.getByRole('button', { name, exact: true }).first().click()
const key = (k) => page.keyboard.press(k)
const read = () =>
  page.evaluate(async () => {
    await window.studio.flush()
    return window.studio.read()
  })
const rpc = (op, arg) => page.evaluate(([op, arg]) => window.studio.resource(op, arg), [op, arg])
const lang = () => page.locator('html').getAttribute('lang')
const cell = () => page.locator('tbody td.cell').first()
// 以保存后的文件本身为依据，避免仅用内存状态判定内容没有变化。
async function switchTo(code) {
  const old = await lang()
  const before = await read(),
    digest = hash(before.meta.file)
  const rev = fs.statSync(before.meta.file).mtimeMs
  await button('语言/Language')
  assert.equal(await page.locator('[role=menuitemradio][aria-checked=true]').getAttribute('lang'), old)
  assert.deepEqual(await page.locator('.languageOption').allTextContents(), ['简体中文', 'English'])
  await click('.languageOption[lang="' + code + '"]')
  await page.waitForFunction((code) => document.documentElement.lang === code, code)
  await page.waitForTimeout(90)
  const after = await read()
  assert.equal(after.meta.prefs.language, code)
  assert.equal(after.body === before.body, true)
  assert.equal(after.meta.file, before.meta.file)
  assert.equal(hash(after.meta.file), digest)
  assert.equal(fs.statSync(after.meta.file).mtimeMs, rev)
  assert.equal((await rpc('language')).value, code)
  assert.equal(await page.locator('.languageBtn').innerText(), '语言/Language')
  console.log('OK', old, '->', code, 'unchanged file and timestamp', digest)
}
async function open() {
  ;({ app, page } = await start(id, { release, sample: true }))
  page.on('pageerror', (e) => errors.push(e.message))
}
// 验证缩放后的可用宽度以及常见窗口宽度，右侧窗口按钮和双语入口不重叠。
async function layout(w, h, name) {
  await page.setViewportSize({ width: w, height: h })
  await page.waitForTimeout(100)
  const measurements = await page.evaluate(() => {
    const rect = (s) => document.querySelector(s).getBoundingClientRect()
    const shown = [...document.querySelectorAll('header button,.bar button')].filter((b) => b.offsetWidth)
    const input = document.querySelector('.bar .search input')
    const ctx = document.createElement('canvas').getContext('2d')
    ctx.font = getComputedStyle(input).font
    return {
      prompt: ctx.measureText(input.placeholder).width,
      covered: shown
        .filter((b) => {
          const r = b.getBoundingClientRect()
          return !b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        })
        .map((b) => b.title || b.innerText),
      right: rect('header button[title="Preferences"],header button[title="偏好设置"]').right,
      limit: rect('.win-buttons').left,
      project: rect('.project').width,
      tools: rect('.density').right,
      search: rect('.bar .search input').width,
    }
  })
  if (name) await frame(app, page, w, h, name)
  console.log('layout', w, h, JSON.stringify(measurements))
  assert.deepEqual(measurements.covered, [])
  assert.ok(
    measurements.right <= measurements.limit &&
      measurements.project >= 56 &&
      measurements.tools <= w &&
      measurements.search >= measurements.prompt
  )
}
// 比对词条和参数，分别从两种界面导出后在另一种语言下校验。
function checkResources(doc) {
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort())
  const slots = (s) => (s.match(/\{\d+\}/g) || []).sort()
  for (const k in zh) {
    assert.ok(zh[k] && en[k])
    assert.deepEqual(slots(zh[k]), slots(en[k]), k)
  }
  assert.equal(setLanguage('unknown'), 'zh-CN')
  assert.equal(tr('manage', '{1} $&'), '管理{1} $&')
  const tab = doc.data.groups[3].sheets[0]
  const chinese = exportSheet(doc, tab.id)
  setLanguage('en-US')
  const english = exportSheet(doc, tab.id)
  assert.equal(review(doc, tab.id, chinese).report.errors, 0)
  const key = 'xl/worksheets/sheet1.xml'
  const files = unzipSync(chinese)
  assert.equal(strFromU8(files[key]) === strFromU8(unzipSync(english)[key]), true)
  const xml = strFromU8(files[key]).replace('<v>1</v>', '<f>1+0</f><v>1</v>')
  files[key] = strToU8(xml)
  const invalid = zipSync(files)
  assert.match(review(doc, tab.id, invalid).report.issues.join(' '), /Formulas are prohibited/)
  setLanguage('zh-CN')
  assert.match(review(doc, tab.id, invalid).report.issues.join(' '), /禁止公式/)
  assert.equal(review(doc, tab.id, english).report.errors, 0)
  console.log(
    'OK keys, placeholders, fallback, bidirectional Excel and formula rejection',
    Object.keys(en).length
  )
  return invalid
}
async function run() {
  await open()
  assert.equal(await lang(), 'zh-CN')
  assert.equal((await read()).meta.file.startsWith(app.dir), true)
  const before = await read(),
    original = JSON.parse(before.body)
  const invalid = checkResources(original)
  await button('语言/Language')
  await page.setViewportSize({ width: 920, height: 580 })
  await page.waitForTimeout(100)
  const gap = () =>
    page.evaluate(() =>
      Math.abs(
        document.querySelector('.languageBtn').getBoundingClientRect().right -
          document.querySelector('.popup').getBoundingClientRect().right
      )
    )
  assert.ok((await gap()) < 2)
  await frame(app, page, 1440, 920, 'LanguageMenu')
  assert.ok((await gap()) < 2)
  await key('ArrowDown')
  assert.equal(await page.evaluate(() => document.activeElement.lang), 'en-US')
  await key('Escape')
  assert.equal(await page.evaluate(() => document.activeElement.className), 'languageBtn')
  assert.equal(await page.locator('.languageOption').count(), 0)
  await key('ArrowDown')
  await key('End')
  await key('Enter')
  await page.waitForFunction(() => document.documentElement.lang === 'en-US')
  await switchTo('zh-CN')
  console.log('OK menu anchor after resize, Escape, keyboard switching')
  await switchTo('en-US')
  assert.ok((await page.title()).endsWith('Project Design Studio'))
  assert.equal(await cell().innerText(), '火球术')
  await layout(1440, 920, 'English')
  await layout(1121, 700)
  await layout(960, 620, 'EnglishNarrow')
  await layout(921, 580)
  await layout(920, 580)
  await layout(851, 580)
  await layout(781, 510)
  await layout(780, 520)
  await layout(634, 400, 'EnglishCompact')
  await layout(1440, 920)
  await click('[title="Preferences"]')
  await button('Mist')
  await frame(app, page, 1250, 820, 'EnglishPreferences')
  await button('Reset defaults')
  await button('Apply')
  assert.equal((await read()).meta.prefs.language, 'en-US')
  await click('[title=Help]')
  assert.match(await page.locator('.modal').innerText(), /Your language choice/)
  await button('Got it')
  await click('.mediaBtn')
  assert.match(await page.locator('.modal').innerText(), /Pack all images/)
  await frame(app, page, 1250, 820, 'EnglishImages')
  await button('Done')
  await click('.symbolbtn')
  const icons = await page.locator('.pickergrid button').evaluateAll((list) => list.map((x) => x.title))
  assert.equal(icons.length, 36)
  assert.ok(icons.every((x) => /^[a-z ]+$/i.test(x)))
  await key('Escape')
  await click('.addcol')
  assert.deepEqual(await page.locator('.typegrid button').allTextContents(), [
    'Text',
    'Tags',
    'Number',
    'Boolean',
    'Image',
    'Article',
    'Date',
  ])
  await button('Tags')
  await frame(app, page, 1250, 820, 'EnglishColumn')
  await click('.modal .foot .primary')
  assert.match(await page.locator('.modal').innerText(), /Enter a column name/)
  await button('Cancel')
  await click('.project')
  assert.match(await page.locator('.popup').innerText(), /New blank project/)
  await button('New project from template')
  assert(await page.getByRole('radio', { name: 'Built-in template · Game design' }).isChecked())
  assert(await page.getByRole('button', { name: 'Browse other templates' }).isVisible())
  await frame(app, page, 1100, 740, 'EnglishTemplates')
  await key('Escape')
  assert.equal((await rpc('invalidOperation')).error, en.unknown)
  if (!release) {
    const file = path.join(app.dir, 'formula.xlsx')
    fs.writeFileSync(file, invalid)
    app.dialog(file)
    await button('Excel')
    await button('Import and validate')
    await page.locator('.reportlist').waitFor()
    assert.match(await page.locator('.reportlist').innerText(), /Formulas are prohibited/)
    await button('Back to sheet')
  }
  console.log('OK English help, preferences, images, icons, column, project, native errors and Excel')
  await page.locator('.head').nth(5).click()
  await button('Filter by this column')
  await page.getByLabel('Operator').selectOption({ label: 'Greater than' })
  await page.getByLabel('Value', { exact: true }).fill('3')
  await frame(app, page, 1250, 820, 'EnglishFilter')
  await button('Apply filters')
  const count = await page.locator('tbody tr').count()
  assert.ok(count > 0 && count < 28)
  await layout(634, 400)
  await layout(1440, 920)
  await switchTo('zh-CN')
  assert.equal(await page.locator('tbody tr').count(), count)
  await button('清除条件')
  const custom = '筛选 / Filter {0} · 语言/Language'
  await cell().dblclick()
  await page.locator('.incell').fill(custom)
  await key('Enter')
  await click('.index')
  await button('编辑颜色注释')
  await page.getByLabel('颜色 1', { exact: true }).fill('保存')
  await button('保存注释')
  await key('Escape')
  await switchTo('en-US')
  assert.equal(await cell().innerText(), custom)
  assert.equal(JSON.parse((await read()).body).data.notes[0], '保存')
  await click('.index')
  assert.ok((await page.locator('.swatch').first().innerText()).includes('保存'))
  await key('Escape')
  await key('Control+z')
  await key('Control+z')
  await page.waitForTimeout(100)
  assert.equal(await cell().innerText(), '火球术')
  assert.equal((await read()).body === before.body, true)
  console.log('OK filter, authored content and undo history survive switching')
  await app.close()
  await open()
  assert.equal(await lang(), 'en-US')
  assert.equal((await read()).body === before.body, true)
  if (!release) {
    const dest = path.join(app.dir, 'blank.gdesign')
    app.dialog(dest)
    await key('Control+n')
    await page.locator('.modal input').fill('保存')
    await button('Choose location and create')
    await page.locator('.project b').getByText('保存', { exact: true }).waitFor()
    const blank = await read()
    assert.equal(blank.meta.file, dest)
    assert.equal(await lang(), 'en-US')
    assert.deepEqual(
      JSON.parse(blank.body).data.groups[0].sheets[0].cols.map((c) => c.name),
      ['Name', 'Description', 'Complete']
    )
    await switchTo('zh-CN')
    assert.equal(await page.locator('.project b').innerText(), '保存')
    assert.equal(await page.locator('.head').nth(1).innerText(), 'Name')
  } else await switchTo('zh-CN')
  assert.equal((await rpc('invalidOperation')).error, zh.unknown)
  await app.close()
  await open()
  assert.equal(await lang(), 'zh-CN')
  assert.deepEqual(errors, [])
  console.log('PASS cold restarts in both languages', id)
}
run()
  .catch(async (e) => {
    console.error(e.stack.slice(0, 1100))
    if (page && !page.isClosed()) {
      await page.screenshot({ path: path.join(app.dir, 'language-error.png') }).catch(() => {})
      console.error(await page.evaluate(() => document.body.innerText.slice(-300)).catch(() => null))
    }
    process.exitCode = 1
  })
  .finally(async () => {
    if (app) await app.close()
  })
