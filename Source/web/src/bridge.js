import { tr, setLanguage } from '../locale.cjs'
// 页面只通过工坊命令访问系统。文档操作排队，切表、关闭或导入前等待之前的事务。
import { uid, blank } from './seed'
import { exportSheet, review } from '../excel.cjs'
const invoke = (op, arg = null) => window.__TAURI_INTERNALS__.invoke('studio', { op, arg })
let queue = Promise.resolve(),
  pending = null,
  observer = null,
  closing = false
function serial(fn) {
  const job = queue.then(fn)
  queue = job.catch(() => {})
  return job
}
function encode(bytes) {
  let raw = ''
  for (let i = 0; i < bytes.length; i += 32768) raw += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return btoa(raw)
}
function decode(s) {
  const raw = atob(s),
    b = new Uint8Array(raw.length)
  for (let i = 0; i < b.length; i++) b[i] = raw.charCodeAt(i)
  return b
}
async function process(op, arg) {
  if (op === 'new' && arg.kind === 'blank') {
    arg = {
      ...arg,
      seed: {
        name: arg.name,
        notes: Array(20).fill(''),
        groups: [{ id: uid(), name: tr('content'), icon: 'Folder', sheets: [blank(tr('firstCategory'))] }],
      },
    }
  }
  if (op === 'excelOut') {
    const doc = JSON.parse((await invoke('read')).body)
    return invoke(op, { ...arg, bytes: encode(exportSheet(doc, arg.id)) })
  }
  if (op === 'excelIn') {
    pending = null
    const input = await invoke(op, arg)
    if (!input) return null
    const { report, next } = review(input.doc, arg.id, decode(input.bytes))
    if (next) {
      const rows = next.data.groups.flatMap((g) => g.sheets).find((s) => s.id === arg.id).rows
      pending = { token: input.token, rows }
    }
    return { ...report, file: input.file, token: pending?.token }
  }
  if (op === 'excelCommit') {
    if (!pending || arg !== pending.token) throw Error(tr('checkAgain'))
    const job = pending
    pending = null
    return invoke(op, job)
  }
  const value = await invoke(op, arg)
  if (value?.switched) pending = null
  return value
}
async function resource(op, arg) {
  try {
    const value = ['appearance', 'title', 'min', 'max', 'drag', 'ready'].includes(op)
      ? await invoke(op, arg)
      : await serial(() => process(op, arg))
    return { ok: true, value }
  } catch (e) {
    return { ok: false, error: e.message || String(e) }
  }
}
async function boot() {
  setLanguage(await invoke('language'))
  await invoke('startup', {
    name: tr('untitledProject'),
    notes: Array(20).fill(''),
    groups: [{ id: uid(), name: tr('content'), icon: 'Folder', sheets: [blank(tr('firstCategory'))] }],
  })
  setInterval(
    () =>
      resource('tick').then((r) => {
        if (!r.ok) observer?.('notice', tr('backupFail') + r.error)
        else observer?.('backupWarning', r.value || '')
      }),
    30000
  )
}
// 图片剪贴板使用当前粘贴事件的文件，避免读取操作之后复制的其他内容。
async function paste(file) {
  if (!file || !['image/png', 'image/jpeg'].includes(file.type) || file.size > 64 * 1024 * 1024)
    throw Error(tr('clipboardWarning'))
  const bytes = encode(new Uint8Array(await file.arrayBuffer()))
  const r = await resource('pasted', {
    name: tr('clipboard') + Date.now() + (file.type === 'image/jpeg' ? '.jpg' : '.png'),
    bytes,
  })
  if (!r.ok) throw Error(r.error)
  return r.value
}
window.studio = {
  boot,
  resource,
  paste,
  read: () => serial(() => invoke('read')),
  write: (body) => resource('write', body),
  listen: (fn) => {
    observer = fn
    return () => {
      observer = null
    }
  },
  flush: () => queue,
  async finish(discard = false) {
    if (closing) return
    closing = true
    try {
      await queue
      await invoke('finish', { discard })
    } catch (e) {
      observer?.('notice', String(e))
    } finally {
      closing = false
    }
  },
}
window.__external = (path) => observer?.('open', path)
window.__fileDrop = (x, y) => {
  const el = document.elementFromPoint(x / devicePixelRatio, y / devicePixelRatio)?.closest('td.cell.image')
  if (el) el.dispatchEvent(new CustomEvent('studio-image', { bubbles: true }))
  else observer?.('notice', tr('dropCell'))
}
