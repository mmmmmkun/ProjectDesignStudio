// 在独立临时目录驱动本次编译的隐藏 WebView2 窗口。只连接本机测试进程。
const { chromium } = require('../Source/web/node_modules/playwright-core')
const path = require('node:path'),
  fs = require('node:fs'),
  net = require('node:net'),
  { spawn } = require('node:child_process')
const root = path.resolve(__dirname, '..')
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
async function start(id, options = {}) {
  const exe = path.join(root, options.release ? 'Release/项目编制工坊.exe' : 'Build/WorkshopCheck.exe')
  const tmp = path.join(root, 'Build'),
    dir = path.join(tmp, 'gds-lite-' + id)
  // 旧用例从分发包中显式取一份示例，空白启动用例不预设任何偏好。
  if (options.sample && !fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
    const example = path.join(dir, '示例项目.gdesign')
    fs.copyFileSync(path.join(root, 'Examples', '星港旅记.gdesign'), example)
    fs.writeFileSync(
      path.join(dir, 'preferences.json'),
      JSON.stringify({ prefs: { openRecent: true }, recent: [example] })
    )
  }
  console.log('session', id, options.release ? 'release' : 'acceptance')
  const socket = net.createServer()
  await new Promise((ok) => socket.listen(0, '127.0.0.1', ok))
  const port = socket.address().port
  await new Promise((ok) => socket.close(ok))
  const env = {
    ...process.env,
    TEMP: tmp,
    TMP: tmp,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
      '--remote-debugging-port=' +
      port +
      ' --remote-debugging-address=127.0.0.1 --disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --force-device-scale-factor=1 --disable-gpu --no-first-run',
  }
  const child = spawn(exe, ['--studio-session=' + id, ...(options.args || [])], {
    env,
    windowsHide: true,
    cwd: tmp,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  child.on('error', (e) => console.error(e))
  child.stderr.on('data', (b) => console.error(String(b).slice(0, 800)))
  let browser, page
  try {
    const url = 'http://127.0.0.1:' + port
    for (let i = 0; i < 120; i++) {
      if (child.exitCode !== null) throw Error('Window exited ' + child.exitCode)
      const ok = await fetch(url + '/json/version')
        .then((r) => r.ok)
        .catch(() => false)
      if (ok) break
      await sleep(125)
    }
    browser = await chromium.connectOverCDP(url, { timeout: 8000 })
    for (let i = 0; i < 100; i++) {
      const pages = browser.contexts().flatMap((c) => c.pages())
      page = pages.find((p) => p.url().includes('tauri.localhost'))
      if (page) break
      if (i === 99) throw Error('No app view ' + pages.map((p) => p.url()))
      await sleep(100)
    }
    page.setDefaultTimeout(6500)
    page.on('pageerror', (e) => console.error('PAGE', e))
    page.on('console', (m) => {
      if (m.type() === 'error') console.error('Console', m.text())
    })
    await page.waitForFunction(() => window.__studioReady !== undefined, null, {
      polling: 100,
      timeout: 12000,
    })
    const ready = await page.evaluate(() => [
      window.__studioReady,
      document.querySelector('.save')?.title,
      document.body.innerText.slice(0, 130),
    ])
    if (!ready[0]?.value?.hidden || !ready[1]) throw Error(JSON.stringify(ready))
    const app = {
      dir,
      dialog: (open, save = open) =>
        fs.writeFileSync(path.join(dir, 'dialog.json'), JSON.stringify({ open, save })),
      async close() {
        if (child.exitCode !== null) return
        await page
          .evaluate(() => {
            window.__finish()
          })
          .catch(() => {})
        for (let i = 0; i < 60 && child.exitCode === null; i++) await sleep(100)
        if (child.exitCode === null) {
          child.kill()
          throw Error('Test process did not exit after close')
        }
        await browser.close().catch(() => {})
        if (child.exitCode !== 0) throw Error('Close failed ' + child.exitCode)
      },
    }
    return { app, page }
  } catch (e) {
    if (page)
      console.error(
        await page
          .evaluate(() => [
            location.href,
            document.readyState,
            document.body?.innerText.slice(0, 300),
            typeof window.__TAURI_INTERNALS__,
            typeof window.studio,
          ])
          .catch(() => null)
      )
    if (child.exitCode === null) child.kill()
    if (browser) await browser.close().catch(() => {})
    throw e
  }
}
async function frame(app, page, width, height, file) {
  await page.setViewportSize({ width, height })
  await page.waitForTimeout(130)
  const folder = path.join(app.dir, 'frames')
  fs.mkdirSync(folder, { recursive: true })
  await page.screenshot({ path: path.join(folder, file + '.png'), animations: 'disabled' })
}
module.exports = { start, frame }
if (require.main === module)
  (async () => {
    const { app, page } = await start(require('node:crypto').randomBytes(10).toString('hex'), {
      release: process.argv.includes('--release'),
    })
    try {
      console.log(
        await page.evaluate(() => [
          document.title,
          document.querySelector('.save').title,
          document.querySelectorAll('tbody tr').length,
          innerWidth,
          innerHeight,
        ])
      )
      await frame(app, page, 1440, 920, 'launch')
    } finally {
      await app.close()
    }
  })().catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
