import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { tr } from '../locale.cjs'
import { request } from './images'
import { Modal } from './panels'
import { uid } from './seed'
import { FolderOpen, RotateCcw, FolderSearch } from 'lucide-react'

export const storageDefaults = {
  autoSave: true,
  saveSeconds: 0,
  autoBackup: true,
  backupMinutes: 5,
  backupLimit: 30,
  backupRoot: '',
}
// 保存频率属于个人偏好，路径根据当前项目单独读取。
export function StorageSettings({ value, setKey, meta, prefs, notify }) {
  const toggle = (key, label) => (
    <label className="inline">
      <input type="checkbox" checked={value[key]} onChange={(e) => setKey(key, e.target.checked)} />
      {tr(label)}
    </label>
  )
  const interval = (key, list, label, enabled) => (
    <label className="between">
      {tr(label)}
      <select
        aria-label={tr(label)}
        value={value[key]}
        disabled={!enabled}
        onChange={(e) => setKey(key, Number(e.target.value))}
      >
        {list.map((n) => (
          <option key={n} value={n}>
            {!n
              ? tr('immediate')
              : key === 'saveSeconds' && n === 30
                ? tr('halfMinute')
                : tr('minutes', key === 'saveSeconds' ? n / 60 : n)}
          </option>
        ))}
      </select>
    </label>
  )
  const dest = (value.backupRoot || meta.base).replace(/[\\/]+$/, '') + '\\' + meta.leaf
  return (
    <div className="fields storage">
      <section>
        {toggle('autoSave', 'autosaveSwitch')}
        {interval('saveSeconds', [0, 30, 60, 180, 300, 600], 'autosaveInterval', value.autoSave)}
      </section>
      <section>
        {toggle('autoBackup', 'backupSwitch')}
        {interval('backupMinutes', [1, 3, 5, 10, 15, 30], 'backupInterval', value.autoBackup)}
        <label className="between">
          {tr('backupLimit')}
          <input
            type="number"
            aria-label={tr('backupLimit')}
            min="1"
            max="100"
            step="1"
            value={value.backupLimit}
            onChange={(e) => setKey('backupLimit', e.target.value === '' ? '' : Number(e.target.value))}
          />
        </label>
      </section>
      <section>
        <div className="between">
          <b>{tr('backupLocation')}</b>
          <span className="blue">{tr(value.backupRoot ? 'customBackup' : 'defaultBackup')}</span>
        </div>
        <div className="destination">{meta.untitled && !value.backupRoot ? tr('draftLocation') : dest}</div>
        <div className="folderActions">
          <button
            className="minor"
            onClick={() =>
              request('selectBackup')
                .then((v) => v && setKey('backupRoot', v))
                .catch((e) => notify(e.message))
            }
          >
            <FolderSearch />
            {tr('customBackup')}
          </button>
          <button
            className="minor"
            disabled={prefs.backupRoot !== value.backupRoot || (meta.untitled && !value.backupRoot)}
            onClick={() => request('showBackup').catch((e) => notify(e.message))}
          >
            <FolderOpen />
            {tr('openBackup')}
          </button>
          <button className="minor" disabled={!value.backupRoot} onClick={() => setKey('backupRoot', '')}>
            <RotateCcw />
            {tr('restoreLocation')}
          </button>
        </div>
      </section>
      <p className="muted">{tr('backupTip')}</p>
    </div>
  )
}
// 延时模式从首次未保存编辑计时。切换到即时模式会立即提交活动草稿。
export function useStorage({ initial, d, route, prefs, serialize, fail, notify, delta, named }) {
  const [writing, busy] = useState(false),
    [dirty, mark] = useState(false),
    [last, time] = useState()
  const [warning, warn] = useState(''),
    [leaving, ask] = useState(null)
  const ticket = useRef(0),
    latest = useRef(),
    first = useRef(true),
    touched = useRef(initial.meta.recovered),
    pending = useRef(false),
    error = useRef('')
  const immediate = prefs.autoSave && !prefs.saveSeconds
  const previousData = useRef(d)
  const inflight = useRef(Promise.resolve())
  // 等待最新一次回执在界面生效，避免结束输入和关闭窗口在同一帧时误报未保存。
  async function settle() {
    let task
    do {
      task = inflight.current
      await task
    } while (task !== inflight.current)
    await window.studio.flush()
  }
  const latestDoc = useRef(serialize)
  latestDoc.current = serialize
  const write = async (stage = false, op = null) => {
    const id = ++ticket.current
    pending.current = true
    if (!stage) busy(true)
    const r = await (op
      ? window.studio.resource('patchTable', { ...op, projectId: initial.projectId })
      : window.studio.resource(stage ? 'stage' : 'write', serialize()))
    if (id === ticket.current) {
      busy(false)
      error.current = r.ok ? '' : r.error
      fail(error.current)
      pending.current = !r.ok || !!r.value?.staged
      mark(pending.current)
      if (r.ok) {
        warn(r.value?.warning || '')
        if (!stage) time(new Date())
      }
    }
    return r.ok
  }
  latest.current = (stage = false, op = null) => (inflight.current = write(stage, op))
  async function explicit() {
    await settle()
    if (!initial.meta.untitled) return latest.current()
    busy(true)
    try {
      const meta = await request('nameDraft', latestDoc.current())
      if (!meta) return false
      Object.assign(initial.meta, meta)
      if (meta.firstTitle) named(meta.firstTitle)
      touched.current = false
      pending.current = false
      mark(false)
      time(new Date())
      fail('')
      error.current = ''
      warn('')
      return true
    } catch (e) {
      error.current = e.message
      fail(e.message)
      return false
    } finally {
      busy(false)
    }
  }
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    // 手动模式下只浏览标签不产生需要确认的改动。
    if ((!immediate || initial.meta.untitled) && d === previousData.current && !pending.current) return
    const move =
      immediate && !pending.current && !error.current && delta?.base === previousData.current
        ? delta.order
        : null
    touched.current = true
    previousData.current = d
    latest.current(!immediate, move)
  }, [d, route])
  useEffect(() => {
    if (!dirty || !prefs.autoSave || error.current) return
    if (immediate) {
      latest.current()
      return
    }
    const id = setInterval(() => {
      if (pending.current && !error.current) latest.current()
    }, prefs.saveSeconds * 1000)
    return () => clearInterval(id)
  }, [dirty, prefs.autoSave, prefs.saveSeconds])
  // 进入另一个项目之前保留原稿，原生对话框取消时仍然可以继续工作。
  async function guard(next) {
    await settle()
    if (!pending.current && !(initial.meta.untitled && touched.current)) return next(false)
    ask(() => next)
  }
  const prompt = leaving && (
    <Modal title={tr('unsaved')} close={() => ask(null)}>
      <div className="fields">{initial.meta.untitled ? tr('draftLeave') : tr('leaveAsk', d.name)}</div>
      <div className="foot">
        <button
          className="minor danger"
          onClick={() => {
            ask(null)
            leaving(true)
          }}
        >
          {tr('leaveWithout')}
        </button>
        <div className="grow" />
        <button className="minor" onClick={() => ask(null)}>
          {tr('cancel')}
        </button>
        <button
          className="primary"
          onClick={async () => {
            ask(null)
            if (await explicit()) leaving(false)
          }}
        >
          {tr('save')}
        </button>
      </div>
    </Modal>
  )
  const tip = initial.meta.untitled
    ? tr('firstSave')
    : initial.meta.file +
      '\n' +
      tr('saveTime') +
      ' · ' +
      (last ? last.toLocaleString(prefs.language) : tr('noWrite'))
  return {
    writing,
    dirty,
    warning,
    warn,
    tip,
    prompt,
    guard,
    settle,
    touched: touched.current,
    untitled: () => initial.meta.untitled,
    save: explicit,
    error,
    pending,
  }
}
// 主窗口持有条目标识及历史。一次打开文章产生一个表格撤销点。
export function useArticle({ prefs, t, g, change, show, close, storage, notify }) {
  const active = useRef(null)
  function focus() {
    request('articleFocus').catch(() => {
      active.current = null
      close()
    })
  }
  async function launch(row, col) {
    if (active.current) return focus()
    const token = uid()
    active.current = { token, rid: row.id, cid: col.id, group: g.id, sheet: t.id, previous: row.data[col.id] }
    show('writer')
    try {
      await request('articleOpen', { token, prefs, sheet: t.name, col: col.name, value: row.data[col.id] })
    } catch (e) {
      active.current = null
      close()
      notify(e.message)
    }
  }
  useLayoutEffect(() => {
    window.__articleClosed = () => {
      active.current = null
      close()
    }
    window.__articleEvent = async ({ token, rev, value, action }) => {
      const ref = active.current
      if (!ref || ref.token !== token) return
      ref.rev = rev
      const next = value.title || value.body ? value : ''
      if (JSON.stringify(next) !== JSON.stringify(ref.previous)) {
        const apply = (doc) => {
          const table = doc.groups.find((x) => x.id === ref.group).sheets.find((x) => x.id === ref.sheet)
          table.rows.find((x) => x.id === ref.rid).data[ref.cid] = next
        }
        apply.groupEdit = token
        flushSync(() => change(apply))
        ref.previous = next
      }
      await storage.settle()
      const force = action === 'save' || action === 'saveClose'
      let cancelled = false
      if (force && (storage.pending.current || storage.error.current || storage.untitled()))
        cancelled = !(await storage.save())
      const error = storage.error.current || (cancelled ? tr('firstSave') : '')
      if (action === 'close' || (action === 'saveClose' && !error)) {
        await request('articleDestroy')
        return
      }
      await request('articleReply', {
        rev,
        error,
        status: storage.pending.current
          ? tr('pendingSave')
          : storage.untitled()
            ? tr('draftSaved')
            : tr('savedState'),
      })
    }
    return () => {
      delete window.__articleEvent
      delete window.__articleClosed
    }
  }, [])
  // 长时间打开文章时，按间隔落盘后同步状态。
  useEffect(() => {
    const ref = active.current
    if (!storage.dirty && ref?.rev && !storage.error.current) {
      request('articleReply', {
        rev: ref.rev,
        status: storage.untitled() ? tr('draftSaved') : tr('savedState'),
        progress: true,
      }).catch(() => {})
    }
  }, [storage.dirty])
  return { active, launch, focus }
}
