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
  const sample = (await meta()).file,
    initial = digest(sample)
  const custom = path.join(app.dir, '档案')
  fs.mkdirSync(custom, { recursive: true })
  const edit = async (name) => {
    await row(0, 0).dblclick()
    await page.locator('.incell').fill(name)
    await key('Enter')
    await wait()
  }
  const title = (f) => {
    const t = active(disk(f))
    return t.rows[0].data[t.cols[0].id]
  }
  const settings = () => click('header .save')
  const check = (label) => page.getByLabel(label, { exact: true })
  await settings()
  assert.ok((await page.locator('.destination').innerText()).includes(path.join(app.dir, 'Backups')))
  await check('启用自动保存').uncheck()
  await check('最多保留份数').fill('2')
  await check('自动备份间隔').selectOption('1')
  await snap('Saving')
  await apply()
  await edit('未落盘的修改')
  assert.equal(initial, digest(sample))
  assert.equal(await page.locator('.save').innerText(), '未保存')
  assert.equal((await meta()).staged, true)
  const first = (await meta()).backups[0]
  assert.equal(path.dirname(path.dirname(first)), path.join(app.dir, 'Backups'))
  assert.equal(title(first), '火球术')
  if (!release) {
    await rpc('advance')
    await rpc('tick')
    const second = (await meta()).backups[0]
    assert.equal(title(second), '未落盘的修改')
    assert.equal(initial, digest(sample))
  }
  await page.evaluate(() => window.__finish())
  await button('取消')
  assert.equal(await row(0, 0).innerText(), '未落盘的修改')
  await key('Control+s')
  await wait()
  assert.equal(title(sample), '未落盘的修改')
  assert.equal(await page.locator('.save').innerText(), '已保存')
  const next = digest(sample)
  log('manual mode, cancel close, independent backup, same-folder default, Ctrl+S')
  if (!release) {
    await settings()
    dialog(custom)
    await button('自定义位置')
    await page.waitForFunction((p) => document.querySelector('.destination').innerText.includes(p), custom)
    await apply()
    await edit('迁移后')
    assert.equal(next, digest(sample))
    for (let i = 0; i < 4; i++) await rpc('backup')
    assert.equal((await meta()).backups.filter((s) => s.startsWith(custom)).length, 2)
    assert.ok(fs.existsSync(first))
    assert.ok((await rpc('showBackup')).startsWith(custom))
    await settings()
    await check('启用自动备份').uncheck()
    await apply()
    const old = (await meta()).backups
    await edit('工作中')
    await rpc('advance')
    await rpc('tick')
    assert.deepEqual((await meta()).backups, old)
    const doc = await read(),
      tab = active(doc),
      book = path.join(app.dir, '临时.xlsx')
    fs.writeFileSync(book, exportSheet(doc, tab.id))
    dialog(book)
    const rep = await rpc('excelIn', { id: tab.id })
    assert.equal(rep.errors, 0)
    await rpc('excelCommit', rep.token)
    assert.notDeepEqual((await meta()).backups, old)
    assert.equal(next, digest(sample))
    assert.equal(title((await meta()).backups[0]), '工作中')
    await key('Control+s')
    await wait()
    log(
      'custom destination, retention, previous folder retained, disabled auto backup, mandatory pre-import backup including unsaved edits'
    )
    await edit('取消切换')
    await key('Control+o')
    await button('取消')
    assert.equal(await row(0, 0).innerText(), '取消切换')
    const other = path.join(app.dir, 'other.gdesign')
    dialog(other)
    await key('Control+n')
    await page.locator('.modal input').fill('另一个项目')
    await button('选择位置并创建')
    await page.getByRole('dialog', { name: '存在未保存的编辑' }).getByText('不保存', { exact: true }).click()
    await wait()
    assert.equal((await meta()).file, other)
    assert.equal((await meta()).root, '')
    assert.equal(title(sample), '工作中')
    dialog(sample)
    await key('Control+o')
    await wait()
    assert.equal((await meta()).root, custom)
    await settings()
    await check('启用自动备份').check()
    await apply()
    fs.renameSync(custom, custom + '-moved')
    await edit('备份不可用')
    await page.locator('.backupAlert').waitFor()
    await key('Control+s')
    await wait()
    assert.equal(title(sample), '备份不可用')
    await settings()
    await button('恢复默认位置')
    await apply()
    assert.equal((await meta()).root, '')
    assert.ok((await rpc('backup')).startsWith(path.join(app.dir, 'Backups')))
    log(
      'switch prompts, discard, per-project path, unavailable folder warning, save intact and restore default'
    )
  }
  await settings()
  await check('启用自动保存').check()
  await check('自动保存间隔').selectOption('30')
  await apply()
  const mark = digest(sample)
  await edit('延时自动写入')
  assert.equal(digest(sample), mark)
  if (release) {
    await page.waitForTimeout(30700)
    assert.equal(title(sample), '延时自动写入')
    log('real 30 second autosave elapsed')
  }
  await settings()
  await check('自动保存间隔').selectOption('0')
  await apply()
  assert.equal(title(sample), '延时自动写入')
  await settings()
  await check('启用自动保存').uncheck()
  await apply()
  await edit('确认保存并退出')
  await page.evaluate(() => window.__finish())
  await page.locator('.modal .primary').click()
  // 主窗口已按确认退出，等待进程结束时不能再调用已销毁的页面。
  await new Promise((resolve) => setTimeout(resolve, 650))
  await app.close()
  await launch()
  assert.equal((await meta()).prefs.autoSave, false)
  assert.equal((await meta()).prefs.backupLimit, 2)
  assert.equal(await row(0, 0).innerText(), '确认保存并退出')
  assert.deepEqual(issues, [])
  console.log('PASS delayed mode, immediate mode, save on close, reload preferences', id)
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
