// 大表拖放测试。使用隔离的示例副本，测量松手到界面与本地写入均完成的用时。
const { start } = require('./launch.cjs')
const assert = require('node:assert/strict'),
  crypto = require('node:crypto'),
  { DatabaseSync } = require('node:sqlite')
const id = crypto.randomBytes(10).toString('hex'),
  release = process.argv.includes('--release')
const sizes = process.argv.filter((s) => /^\d+$/.test(s)).map(Number)
async function run() {
  let { app, page } = await start(id, { release, sample: true })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  try {
    await page.setViewportSize({ width: 1440, height: 920 })
    const source = await page.evaluate(async () => window.studio.read())
    const file = source.meta.file
    const disk = () => {
      const db = new DatabaseSync(file, { readOnly: true })
      try {
        return JSON.parse(db.prepare('select body from drafts where id=1').get().body).data.groups[3]
          .sheets[0].rows
      } finally {
        db.close()
      }
    }
    for (const n of sizes.length ? sizes : [1000, 5000, 10000]) {
      const first = await page.evaluate(
        async ({ n, body }) => {
          const d = JSON.parse(body),
            s = d.data.groups[3].sheets[0],
            base = s.rows
          s.rows = Array.from({ length: n }, (_, i) => {
            const r = structuredClone(base[i % base.length])
            r.id = crypto.randomUUID()
            r.data[s.cols[0].id] += ' #' + (i + 1)
            return r
          })
          const res = await window.studio.write(JSON.stringify(d))
          if (!res.ok) throw Error(res.error)
          return s.rows[0].id
        },
        { n, body: source.body }
      )
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.waitForFunction(
        (r) => window.__studioReady && document.querySelector('tr[data-ordinal="0"]')?.dataset.identity === r,
        first,
        { timeout: 30000 }
      )
      const pane = page.locator('main.grid'),
        mouse = page.mouse
      await page.evaluate(() =>
        window.addEventListener(
          'pointerup',
          () => {
            window.__dropBegin = performance.now()
          },
          { capture: true }
        )
      )
      const at = (i) => page.locator('tr[data-ordinal="' + i + '"] .index')
      await page.waitForTimeout(130)
      const count = await page.locator('tbody tr[data-identity]').count()
      assert(count < 80)
      const scroll = async (bottom) => {
        await pane.evaluate((el, bottom) => {
          el.scrollTop = bottom ? el.scrollHeight : 0
        }, bottom)
        await at(bottom ? n - 1 : 0).waitFor()
        await page.waitForTimeout(70)
      }
      const drop = async (from, to, swap = false) => {
        await scroll(from === n - 1)
        const a = await at(from).boundingBox()
        await mouse.move(a.x + a.width / 2, a.y + a.height / 2)
        await mouse.down()
        await mouse.move(a.x + 20, (await pane.boundingBox()).y + 160, { steps: 2 })
        await scroll(to === n - 1)
        const b = await at(to).boundingBox()
        await mouse.move(b.x + b.width / 2, b.y + b.height * (swap ? 0.5 : to > from ? 0.88 : 0.12))
        const mode = swap ? 'swap' : to > from ? 'after' : 'before'
        assert.equal(
          await page.locator('tbody tr[data-drop]').getAttribute('data-drop', { timeout: 2000 }),
          mode
        )
        await page.evaluate(
          ({ to, first }) => {
            window.__after = new Promise((resolve, reject) => {
              const end = setTimeout(
                () =>
                  reject(
                    Error(
                      'no rendered movement ' +
                        to +
                        ' ' +
                        document.querySelector('tr[data-ordinal="' + to + '"]')?.dataset.identity +
                        ' ' +
                        first
                    )
                  ),
                3500
              )
              window.__dropBegin = null
              const observer = new MutationObserver(() => {
                const begin = window.__dropBegin
                if (!begin) return
                const tr = document.querySelector('tbody tr[data-ordinal="' + to + '"]')
                if (tr?.dataset.identity !== first) return
                observer.disconnect()
                const save = window.studio.flush().then(() => performance.now() - begin)
                const visible = new Promise((ok) =>
                  requestAnimationFrame(() => {
                    const height = tr.offsetHeight
                    ok(performance.now() - begin)
                  })
                )
                Promise.all([save, visible]).then(([ack, layout]) => {
                  clearTimeout(end)
                  resolve([Math.round(layout), Math.round(ack), Math.round(Math.max(layout, ack))])
                })
              })
              observer.observe(document.querySelector('tbody'), {
                childList: true,
                attributes: true,
                subtree: true,
              })
            })
          },
          { to, first }
        )
        await mouse.up()
        const result = await page.evaluate(() => window.__after)
        const after = disk()
        assert.equal(after.length, n)
        assert.equal(after[to].id, first)
        return result
      }
      const near = [],
        down = [],
        up = []
      for (let k = 0; k < 3; k++) {
        near.push(await drop(0, 6))
        await drop(6, 0)
        down.push(await drop(0, n - 1))
        up.push(await drop(n - 1, 0))
      }
      const swap = await drop(0, n - 1, true)
      await page.keyboard.press('Control+z')
      await page.waitForTimeout(80)
      await page.evaluate(() => window.studio.flush())
      assert.equal(disk()[0].id, first)
      const med = (values) => values.map((a) => a[2]).sort((a, b) => a - b)[1]
      console.log(
        JSON.stringify({ n, count, near, down, up, swap, medianMs: [med(near), med(down), med(up)] })
      )
      // 验证自动滚动和 Esc 取消，原顺序不变。
      await scroll(false)
      const box = await at(0).boundingBox(),
        bounds = await pane.boundingBox()
      await mouse.move(box.x + 22, box.y + 14)
      await mouse.down()
      await mouse.move(box.x + 22, bounds.y + bounds.height - 25, { steps: 4 })
      await page.waitForTimeout(270)
      await page.keyboard.press('Escape')
      await mouse.up()
      assert.ok(await pane.evaluate((el) => el.scrollTop > 0))
      assert.equal(disk()[0].id, first)
      await scroll(false)
      const cell = page.locator('tr[data-ordinal="0"] td.cell').first()
      await cell.dblclick()
      await page.locator('.incell').fill('大表编辑验证')
      const begin = performance.now()
      await page.keyboard.press('Enter')
      await page.evaluate(() => window.studio.flush())
      const elapsed = Math.round(performance.now() - begin)
      assert.ok(Object.values(disk()[0].data).includes('大表编辑验证'))
      console.log('OK edit ms', elapsed)
    }
    assert.deepEqual(errors, [])
    console.log('PASS virtual table, swap/insert, edge scroll, undo, edit and disk', id)
  } finally {
    await app.close()
  }
}
run().catch((e) => {
  console.error(e.stack.slice(0, 1000))
  process.exitCode = 1
})
