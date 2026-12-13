// 验证随包模板可直接复用，准备不含用户内容的界面示例。
const { start, frame } = require('./launch.cjs')
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const id = require('node:crypto').randomBytes(10).toString('hex')
const { today, shiftDate } = require('../Source/web/dates.cjs')
async function run() {
  const release = process.argv.includes('--release')
  let { app, page } = await start(id, { release })
  const folder = path.resolve(__dirname, '../Templates')
  const root = app.dir,
    read = () =>
      page.evaluate(async () => {
        await window.studio.flush()
        return window.studio.read()
      })
  try {
    const defaults = (await read()).meta.templatePath
    assert(defaults.startsWith(root))
    for (const name of fs.readdirSync(folder).filter((n) => n.endsWith('.gtemplate')))
      fs.copyFileSync(path.join(folder, name), path.join(defaults, name))
    await page.setViewportSize({ width: 1440, height: 920 })
    const button = (name) => page.getByRole('button', { name, exact: true }).first().click()
    const openTemplates = async () => {
      await page.locator('.project').click()
      await button('从模板创建项目')
      await page.getByRole('radio', { name: '项目任务管理', exact: true }).waitFor()
    }
    const waitForSwitch = async () => {
      await page.locator('.modal,.popup').first().waitFor({ state: 'hidden' })
      await page.waitForTimeout(100)
    }
    const original = await read()
    assert(original.meta.untitled && !original.meta.recent.length)
    await page.locator('.project').click()
    await page.getByText('从模板创建项目', { exact: true }).waitFor()
    assert.equal(await page.locator('.poptitle').innerText(), '未命名项目')
    await frame(app, page, 1220, 820, 'ProjectMenu')
    await button('从模板创建项目')
    await page.getByRole('radio', { name: '项目任务管理', exact: true }).waitFor()
    await button('取消')
    assert.equal((await read()).meta.file, original.meta.file)
    if (!release) {
      app.dialog(null, null)
      await openTemplates()
      await button('浏览其他模板')
      await page.waitForTimeout(150)
      assert.equal((await read()).meta.file, original.meta.file)
      const invalid = path.join(root, 'bad.gtemplate')
      fs.writeFileSync(invalid, '{}')
      app.dialog(invalid, null)
      await button('浏览其他模板')
      await page.locator('.toast').waitFor()
      assert.equal((await read()).meta.file, original.meta.file)
      await button('取消')
      // 验收程序旁的独立示例与发行包相对位置一致，绝不写入正式示例。
      const examples = path.resolve(__dirname, '../Build/Examples')
      fs.mkdirSync(examples, { recursive: true })
      const sample = path.join(examples, '星港旅记.gdesign')
      const source = fs.readFileSync(path.resolve(folder, '../Examples/星港旅记.gdesign'))
      if (!fs.existsSync(sample)) fs.writeFileSync(sample, source, { flag: 'wx' })
      assert.deepEqual(fs.readFileSync(sample), source)
      const blocked = path.join(root, 'unexpected-copy.gdesign')
      app.dialog(sample, blocked)
      await page.keyboard.press('Control+o')
      await page.locator('tbody tr[data-identity]').first().waitFor()
      const opened = await read()
      assert.equal(opened.meta.file, sample)
      assert(!opened.meta.untitled && !fs.existsSync(blocked))
      assert.deepEqual(fs.readFileSync(sample), source)
      console.log(
        'OK Ctrl+O directly opened the example beside the executable, no copy created. Cancel and invalid template preserved draft.'
      )
    }
    for (const name of ['产品需求管理', '项目任务管理']) {
      const old = await read()
      const target = path.join(root, name + '.gdesign')
      if (!release) app.dialog(target)
      await openTemplates()
      const templateFile = path.join(defaults, name + '.gtemplate')
      const bytes = fs.readFileSync(templateFile)
      assert.equal(await page.getByRole('radio').count(), 3)
      await page.getByRole('radio', { name, exact: true }).check()
      if (name === '项目任务管理') await frame(app, page, 1220, 820, 'Templates')
      await button('创建项目')
      await waitForSwitch()
      const draft = await read()
      assert(draft.meta.untitled && draft.meta.file !== old.meta.file)
      assert.equal(JSON.parse(draft.body).data.name, '未命名项目')
      assert.deepEqual(draft.meta.recent, old.meta.recent)
      assert(!fs.existsSync(target))
      if (old.meta.untitled) assert(!fs.existsSync(old.meta.file))
      if (!release) {
        app.dialog(null, null)
        await page.keyboard.press('Control+s')
        await page.waitForTimeout(100)
        assert.equal((await read()).meta.file, draft.meta.file)
        app.dialog(target)
        await page.keyboard.press('Control+s')
        await page.waitForFunction(() => !document.querySelector('.save').title.includes('Ctrl+S'))
        const saved = await read()
        assert.equal(saved.meta.file, target)
        assert.equal(JSON.parse(saved.body).data.name, name)
        assert(!fs.existsSync(draft.meta.file))
      }
      assert.deepEqual(fs.readFileSync(templateFile), bytes)
      const doc = JSON.parse((await read()).body),
        s = doc.data.groups[0].sheets[0]
      assert.equal(s.rows.length, 0)
      assert.ok(s.cols.some((c) => c.type === 'date'))
      console.log('OK valid template', name, s.cols.length)
    }
    const raw = await read(),
      data = JSON.parse(raw.body)
    data.data.name = '秋季展览 · 筹备计划'
    const rows = [
        ['确认展厅平面图', '顾遥', '高', true, 'Square', 3],
        ['整理参展作品清单', '林晓', '高', true, 'Check', 3],
        ['校对作品说明', '周一禾', '中', false, 'Circle', 1],
        ['确认印刷打样', '顾遥', '高', false, 'Triangle', 4],
        ['更新活动日程', '林晓', '中', false, 'Diamond', 1],
        ['发布观展指南', '周一禾', '中', false, 'Circle', 0],
        ['检查现场标识', '顾遥', '低', false, 'Square', 0],
        ['开幕前联排', '林晓', '高', false, 'Flag', 2],
      ],
      now = today()
    const s = data.data.groups[0].sheets[0],
      cols = s.cols
    s.rows = rows.map(([n, lead, priority, done, icon, color], i) => {
      const vals = [
        n,
        lead,
        [priority],
        shiftDate(now, i - 12),
        shiftDate(now, i - 3),
        done,
        {
          title: [
            '展区规划',
            '作品目录',
            '文字规范',
            '色样检查',
            '日程安排',
            '参观须知',
            '导视清单',
            '联排流程',
          ][i],
          body: '记录确认结果与后续安排。',
        },
      ]
      return {
        id: require('node:crypto').randomUUID(),
        color,
        marks: { [cols[0].id]: { name: icon, color: -1 } },
        data: Object.fromEntries(cols.map((c, j) => [c.id, vals[j]])),
      }
    })
    const ok = await page.evaluate((d) => window.studio.write(JSON.stringify(d)), data)
    assert(ok.ok, ok.error)
    await page.reload()
    await page.waitForFunction(
      () => window.__studioReady && document.querySelectorAll('tbody tr[data-identity]').length === 8
    )
    await frame(app, page, 1450, 800, 'Overview')
    await page.locator('tr[data-ordinal="3"] td.date').last().click()
    await frame(app, page, 1450, 850, 'Date')
    await page.keyboard.press('Escape')
    await page.locator('tr[data-ordinal="2"] .symbolbtn').click()
    await frame(app, page, 1450, 875, 'Office')
    await page.keyboard.press('Escape')
    await page.locator('button.tool').first().click()
    await page.getByLabel('筛选列').first().selectOption(cols[4].id)
    await page.getByRole('button', { name: '使用今天' }).click()
    await page.getByRole('button', { name: '添加条件' }).click()
    await page.getByLabel('筛选列').last().selectOption(cols[5].id)
    await page.getByLabel('比较方式').last().selectOption('no')
    await frame(app, page, 1450, 815, 'Conditions')
    await page.locator('.foot .primary').click()
    assert.equal(await page.locator('tbody tr[data-identity]').count(), 1)
    console.log('PASS overdue and incomplete combination, project templates', id)
    if (release) {
      await page.locator('.bar .add').click()
      await openTemplates()
      await button('创建项目')
      await page.getByRole('dialog', { name: '存在未保存的编辑' }).getByText('取消', { exact: true }).click()
      assert.equal(JSON.parse((await read()).body).data.groups[0].sheets[0].rows.length, 9)
      await button('创建项目')
      await button('不保存')
      await waitForSwitch()
      assert((await read()).meta.untitled)
      assert.equal(JSON.parse((await read()).body).data.groups.length, 6)
      console.log('PASS unsaved changes prompt, cancel then discard into a new template')
    }
  } catch (e) {
    await page.screenshot({ path: path.join(root, 'error.png') }).catch(() => {})
    await page.evaluate(() => window.studio.finish(true)).catch(() => {})
    throw e
  } finally {
    await app.close().catch((e) => {
      console.error(e.message)
      process.exitCode = 1
    })
  }
}
run().catch((e) => {
  console.error(e.stack.slice(0, 1200))
  process.exitCode = 1
})
