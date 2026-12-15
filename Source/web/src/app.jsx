import { tr, setLanguage, languages } from '../locale.cjs'
import './bridge'
import { Minus, Square, X } from 'lucide-react'
import './window.css'
import React, { useState, useRef, useLayoutEffect, useEffect, useReducer } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import {
  Globe,
  Check,
  Map,
  UsersRound,
  Shield,
  WandSparkles,
  FlaskConical,
  Activity,
  Folder,
  ChevronDown,
  Undo2,
  Redo2,
  Plus,
  Ellipsis,
  Copy,
  Trash2,
  Pencil,
  CircleCheck,
  Table2,
  Settings2,
  CircleHelp,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  Layers3,
  PaintBucket,
  SquarePen,
} from 'lucide-react'
import { uid, blank, copySheet } from './seed'
import { Pop, Modal, Prompt, Action, ColorPanel, Footer } from './panels'
import { Grid } from './grid'
import './base.css'
import { ResourceDialog, request } from './images'
import { Images } from 'lucide-react'
import { defaults, appearance, ProjectMenu, ExcelMenu, Preferences } from './office'
import './formal.css'
import { Article } from './article'
import { useArticle, useStorage } from './storage'
import { IconNotes } from './symbols'
import './workshop.css'
const icons = { Map, UsersRound, Shield, WandSparkles, FlaskConical, Activity }
function Logo() {
  return (
    <svg viewBox="0 0 32 32" width="31" height="31" fill="none">
      <path d="M2 10 16 2l14 8-14 8z" fill="#8dbaff" />
      <path d="m2 10 14 8v13L2 23z" fill="#508bf9" />
      <path d="m30 10-14 8v13l14-8z" fill="#3466de" />
      <path d="m2 15 14 8 14-8v3l-14 8-14-8z" fill="#15181f" />
      <path d="m10 10 6-3.5 6 3.5-6 3.5z" fill="#2655b8" />
    </svg>
  )
}
import { reducer } from './changes'
import './project.css'
function Tabs({ top, items, current, choose, add, show, move }) {
  const ref = useRef(null),
    drag = useRef(null)
  useLayoutEffect(() => {
    ref.current.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [current])
  const level = top ? 'top' : 'sub'
  return (
    <nav
      aria-label={tr(level)}
      className={top ? 'topnav' : 'subnav'}
      ref={ref}
      onWheel={(e) => {
        if (!e.ctrlKey && !e.deltaX) ref.current.scrollLeft += e.deltaY
      }}
    >
      {items.map((it, i) => {
        const Icon = top ? icons[it.icon] || Folder : Table2
        const open = (e) => {
          e.preventDefault()
          show('tab', e, { top, id: it.id })
        }
        return (
          <div
            role="tab"
            aria-selected={current === it.id}
            className={'tab ' + (it.id === current ? 'active' : '')}
            key={it.id}
            draggable
            onDragStart={(e) => {
              drag.current = i
              e.dataTransfer.setData('text/plain', it.name)
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (drag.current != null) move(drag.current, i)
              drag.current = null
            }}
            onDragEnd={() => (drag.current = null)}
            onContextMenu={open}
          >
            <button
              className="tabname"
              title={it.name + tr('manageHint')}
              onClick={() => choose(it)}
              onDoubleClick={open}
            >
              <Icon />
              <span>{it.name}</span>
              {!top && <small>{it.rows.length}</small>}
            </button>
            <button className="more" title={tr('manage', it.name)} onClick={open}>
              <Ellipsis />
            </button>
          </div>
        )
      })}
      <button className="icon tabadd" title={tr(level + 'Add')} onClick={add}>
        <Plus />
      </button>
    </nav>
  )
}
function App({ initial, loadCopy, loaded }) {
  const [s, change] = useReducer(reducer, { past: [], now: initial.data, future: [] })
  const views = useRef(new globalThis.Map())
  const d = s.now
  const [route, routeTo] = useState(initial.route)
  const g = d.groups.find((v) => v.id === route.g) || (route.g == null ? d.groups[3] : null) || d.groups[0]
  const t = g.sheets.find((v) => v.id === route.last[g.id]) || g.sheets[0]
  const [prefs, setPrefs] = useState(initial.prefs)
  const languageButton = useRef(null)
  const [menu, pop] = useState(null),
    [failure, fail] = useState('')
  const [toast, setToast] = useState(''),
    timer = useRef()
  const close = () => pop(null)
  const notify = (msg) => {
    clearTimeout(timer.current)
    setToast(msg)
    timer.current = setTimeout(() => setToast(''), 2200)
  }
  useEffect(() => {
    if (initial.meta.templateFallback) notify(tr('templateFallback'))
    else if (initial.meta.notice) notify(initial.meta.notice)
    else if (loaded) notify(tr('opened', d.name))
    return () => clearTimeout(timer.current)
  }, [])
  const show = (kind, e, params = {}) => {
    setToast('')
    const box = e?.currentTarget?.getBoundingClientRect()
    const pos = box ? { x: box.left, y: box.bottom + 6, top: box.top } : { x: 100, y: 160, top: 160 }
    pop({ kind, pos, ...params })
  }
  const prompt = (config) => pop({ kind: 'prompt', config })
  const go = (group, sheet) => {
    close()
    routeTo((r) => ({ g: group.id, last: sheet ? { ...r.last, [group.id]: sheet.id } : r.last }))
  }
  const move = (list, from, to) => {
    list.splice(to, 0, list.splice(from, 1)[0])
  }
  const onGroup = (fn) => change((draft) => fn(draft.groups.find((v) => v.id === g.id)))
  const edit = (fn) => onGroup((group) => fn(group.sheets.find((v) => v.id === t.id)))
  const modifyTabs = (top, fn) =>
    change((draft) => fn(top ? draft.groups : draft.groups.find((v) => v.id === g.id).sheets))
  function nameTab(top, source, mode = 'new') {
    const items = top ? d.groups : g.sheets
    const title = tr(
      (top ? 'top' : 'sub') + { new: 'Add', rename: 'Rename', empty: 'Empty', copy: 'Copy' }[mode]
    )
    prompt({
      title,
      value: source ? source.name + (mode === 'rename' ? '' : tr('suffix')) : '',
      run: (name) => {
        if (items.some((v) => v.name === name && !(mode === 'rename' && v.id === source.id)))
          return tr('duplicateTab')
        if (mode === 'rename') {
          modifyTabs(top, (list) => {
            list.find((v) => v.id === source.id).name = name
          })
          close()
          return
        }
        const item = top
          ? { id: uid(), name, icon: 'Folder', sheets: [blank(tr('defaultCategory'))] }
          : source
            ? copySheet(source, name, mode === 'copy')
            : blank(name)
        modifyTabs(top, (list) => list.push(item))
        top ? go(item) : go(g, item)
      },
    })
  }
  function delTab(top, item) {
    prompt({
      title: tr('deleteTab'),
      body: tr(top ? 'deleteGroupBody' : 'deleteTabBody', item.name),
      ok: tr('delete'),
      danger: true,
      run: () => {
        modifyTabs(top, (list) =>
          list.splice(
            list.findIndex((v) => v.id === item.id),
            1
          )
        )
        close()
      },
    })
  }
  // 所有表格操作先进入撤销历史，提交结果以当前项目的写入回执为准。
  const serialize = () =>
    JSON.stringify({ version: 3, projectId: initial.projectId, data: d, route, prefs: { density: 1 } })
  const storage = useStorage({
    initial,
    d,
    route,
    prefs,
    serialize,
    fail,
    notify,
    delta: s.delta,
    named: (title) => change({ initName: title }),
  })
  const { writing, save, dirty } = storage
  const writer = useArticle({ prefs, t, g, change, show, close, storage, notify })
  useLayoutEffect(() => {
    window.__requestFinish = () => {
      if (writer.active.current) return writer.focus()
      close()
      return storage.guard((discard) => window.studio.finish(discard))
    }
    return () => {
      delete window.__requestFinish
    }
  })
  useEffect(() => {
    document.title = d.name + ' · ' + tr('app')
    window.studio.resource('title', document.title)
  }, [d.name, prefs.language])
  useLayoutEffect(() => {
    appearance(prefs)
    request('prefs', prefs).catch((e) => notify(tr('savePrefsError') + e.message))
  }, [prefs])
  async function open(op, arg, confirmed = false) {
    if (writer.active.current) return writer.focus()
    if (!confirmed && ['open', 'new', 'legacy', 'external', 'recent', 'restore'].includes(op)) {
      return storage.guard(() => open(op, arg, true))
    }
    try {
      if (op === 'save') {
        close()
        if (await save()) notify(tr('saved'))
        return
      }
      const result = await request(op, op === 'saveAs' ? { pending: serialize() } : arg)
      if (!result) return
      if (result.switched) {
        await loadCopy()
        return
      }
      close()
      if (op === 'backup') {
        storage.warn('')
        notify(tr('backupDone'))
      }
      if (op === 'template') notify(tr('templateDone'))
    } catch (e) {
      notify(e.message)
    }
  }
  const live = useRef()
  live.current = open
  useEffect(
    () =>
      window.studio.listen((kind, value) => {
        if (kind === 'notice') notify(value)
        else if (kind === 'backupWarning') storage.warn(value)
        else {
          flushSync(() => document.activeElement?.blur())
          live.current('external', value)
        }
      }),
    []
  )
  useEffect(() => {
    function zoom(e) {
      if (!e.ctrlKey || menu) return
      e.preventDefault()
      setPrefs((p) => ({
        ...p,
        zoom: Math.min(145, Math.max(80, Math.round(p.zoom * 100) - Math.sign(e.deltaY) * 5)) / 100,
      }))
    }
    window.addEventListener('wheel', zoom, { passive: false })
    return () => window.removeEventListener('wheel', zoom)
  }, [menu])
  useEffect(() => {
    function hotkey(e) {
      if (e.isComposing) return
      if (storage.prompt) {
        if (e.key === 'Escape') document.querySelector('.shade:last-of-type .modalhead button')?.click()
        return
      }
      if (writer.active.current) {
        if (e.ctrlKey) e.preventDefault()
        return
      }
      if (e.key === 'F5' || (e.ctrlKey && e.key.toLowerCase() === 'r')) {
        e.preventDefault()
        return
      }
      if (menu?.kind === 'language' && (e.key === 'Escape' || e.key === 'Tab')) {
        languageButton.current?.focus({ preventScroll: true })
        close()
        return
      }
      if (e.key === 'Escape' && menu) {
        close()
        e.stopPropagation()
        return
      }
      if (!menu && e.ctrlKey && ['s', 'o', 'n', '0'].includes(e.key.toLowerCase())) {
        e.preventDefault()
        const key = e.key.toLowerCase()
        flushSync(() => document.activeElement?.blur())
        if (key === 'n') show('create')
        else if (key === '0') setPrefs((p) => ({ ...p, zoom: 1 }))
        else live.current(key === 'o' ? 'open' : e.shiftKey ? 'saveAs' : 'save')
        return
      }
      if (e.target.matches('input,textarea,select') || menu) return
      if (e.ctrlKey && ['z', 'y'].includes(e.key.toLowerCase())) {
        e.preventDefault()
        change(e.key.toLowerCase() === 'y' || e.shiftKey ? 'redo' : 'undo')
      }
    }
    function outside(e) {
      if (writer.active.current) return
      if (menu && !e.target.closest('.popup,.shade,.languageBtn')) close()
    }
    document.addEventListener('keydown', hotkey)
    document.addEventListener('pointerdown', outside, true)
    return () => {
      document.removeEventListener('keydown', hotkey)
      document.removeEventListener('pointerdown', outside, true)
    }
  }, [menu, storage.prompt])
  const k = menu?.kind
  function tabMenu() {
    const { top, id, pos } = menu
    const list = top ? d.groups : g.sheets
    const i = list.findIndex((o) => o.id === id),
      it = list[i]
    const shift = (n) => {
      modifyTabs(top, (l) => move(l, i, i + n))
      close()
    }
    if (!it) return null
    return (
      <Pop pos={pos}>
        <div className="poptitle cut">{it.name}</div>
        <Action icon={Pencil} label={tr('rename')} doIt={() => nameTab(top, it, 'rename')} />
        {!top && (
          <>
            <Action icon={Copy} label={tr('copyLayout')} doIt={() => nameTab(false, it, 'empty')} />
            <Action icon={Layers3} label={tr('copyAll')} doIt={() => nameTab(false, it, 'copy')} />
          </>
        )}
        <Action icon={ArrowLeft} label={tr('moveLeft')} disabled={!i} doIt={() => shift(-1)} />
        <Action
          icon={ArrowRight}
          label={tr('moveRight')}
          disabled={i === list.length - 1}
          doIt={() => shift(1)}
        />
        <div className="line" />
        <Action
          icon={Trash2}
          label={tr('deleteTab')}
          disabled={list.length === 1}
          danger
          doIt={() => delTab(top, it)}
        />
      </Pop>
    )
  }
  // 资源转换已由主进程完整提交，把新引用作为一个可撤销的编辑载入。
  const changed = async () => {
    const saved = await window.studio.read()
    if (!saved.ok) throw Error(saved.error)
    const next = JSON.parse(saved.body)
    change((doc) => Object.assign(doc, next.data))
  }
  const palette = () => show('legend')
  const settings = () => show('prefs')
  return (
    <>
      <header
        onMouseDown={(e) => {
          if (e.button === 0 && !e.target.closest('button'))
            window.studio.resource(e.detail === 2 ? 'max' : 'drag')
        }}
      >
        <div className="win-buttons">
          <button title={tr('minimize')} onClick={() => window.studio.resource('min')}>
            <Minus />
          </button>
          <button title={tr('maximize')} onClick={() => window.studio.resource('max')}>
            <Square />
          </button>
          <button title={tr('closeWindow')} onClick={() => window.__finish()}>
            <X />
          </button>
        </div>
        <div className="brand">
          <Logo />
          <button className="project" title={tr('projectMenu')} onClick={(e) => show('project', e)}>
            <b>{d.name}</b>
            <ChevronDown />
          </button>
        </div>
        <div className="divider" />
        <span className="branding">{tr('app')}</span>
        <span className="badge">V1.01</span>
        <div className="grow" />
        <button
          className="mediaBtn"
          title={tr('resources')}
          onClick={() => show('resources')}
          disabled={!!failure}
        >
          <Images />
          <span>{tr('images')}</span>
        </button>
        <button
          title={failure || storage.tip}
          className={'save ' + (failure ? 'err' : dirty ? 'pending' : '')}
          onClick={() => show('prefs', null, { storage: true })}
        >
          <CircleCheck />
          {failure
            ? tr('saveFailed')
            : writing
              ? tr('saving')
              : dirty
                ? tr('pendingSave')
                : initial.meta.untitled
                  ? tr(storage.touched ? 'draftSaved' : 'noDraft')
                  : tr(prefs.autoSave ? 'autosaved' : 'savedState')}
        </button>
        <div className="divider" />
        <button className="icon" title={tr('undo')} disabled={!s.past.length} onClick={() => change('undo')}>
          <Undo2 />
        </button>
        <button
          className="icon"
          title={tr('redo')}
          disabled={!s.future.length}
          onClick={() => change('redo')}
        >
          <Redo2 />
        </button>
        <div className="divider" />
        <button
          ref={languageButton}
          className="languageBtn"
          title="语言/Language"
          aria-label="语言/Language"
          aria-expanded={k === 'language'}
          aria-haspopup="menu"
          onKeyDown={(e) => {
            if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key) || (e.key === 'Tab' && !menu))
              e.stopPropagation()
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              show('language', e)
            }
          }}
          onClick={(e) => (k === 'language' ? close() : show('language', e))}
        >
          <Globe />
          <span>语言/Language</span>
          <ChevronDown />
        </button>
        <button className="icon" title={tr('help')} onClick={() => show('help')}>
          <CircleHelp />
        </button>
        <button className="icon" title={tr('preferences')} onClick={settings}>
          <Settings2 />
        </button>
      </header>
      {storage.warning && (
        <div className="backupAlert">
          {storage.warning}
          <button onClick={() => show('prefs', null, { storage: true })}>{tr('savePrefs')}</button>
        </div>
      )}
      {failure && (
        <div className="saveError">
          {failure}
          <button onClick={() => open('save')}>{tr('retry')}</button>
          <button onClick={() => open('saveAs')}>{tr('saveAs')}</button>
        </div>
      )}
      <Tabs
        top
        items={d.groups}
        current={g.id}
        choose={(it) => go(it)}
        add={() => nameTab(true)}
        show={show}
        move={(a, b) => modifyTabs(true, (list) => move(list, a, b))}
      />
      <Tabs
        items={g.sheets}
        current={t.id}
        choose={(it) => go(g, it)}
        add={() => nameTab(false)}
        show={show}
        move={(a, b) => modifyTabs(false, (list) => move(list, a, b))}
      />
      <Grid
        key={t.id}
        views={views.current}
        launchArticle={writer.launch}
        iconNotes={d.iconNotes || {}}
        t={t}
        patch={(op) => change({ ...op, group: g.id, sheet: t.id })}
        edit={edit}
        notes={d.notes}
        saveNotes={(notes) =>
          change((d) => {
            d.notes = notes
          })
        }
        menu={storage.prompt ? { kind: 'leaving' } : menu}
        show={show}
        close={close}
        prompt={prompt}
        notify={notify}
        prefs={prefs}
        setPrefs={setPrefs}
        changed={changed}
      />
      {k === 'resources' && (
        <ResourceDialog close={close} notify={notify} changed={changed} embed={prefs.embed} />
      )}
      {k === 'language' && (
        <Pop pos={menu.pos} wide={180} anchor={languageButton}>
          <div
            role="menu"
            aria-label="语言/Language"
            onKeyDown={(e) => {
              if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
              e.preventDefault()
              const options = Array.from(e.currentTarget.children)
              const step = e.key === 'ArrowUp' ? -1 : 1
              const next =
                e.key === 'Home'
                  ? 0
                  : e.key === 'End'
                    ? options.length - 1
                    : (options.indexOf(e.target) + step + options.length) % options.length
              options[next].focus()
            }}
          >
            {Object.entries(languages).map(([code, label]) => (
              <button
                key={code}
                role="menuitemradio"
                aria-checked={prefs.language === code}
                lang={code}
                autoFocus={prefs.language === code}
                className="action languageOption"
                onClick={() => {
                  if (prefs.language !== code) {
                    setLanguage(code)
                    setPrefs((p) => ({ ...p, language: code }))
                  }
                  close()
                  languageButton.current?.focus({ preventScroll: true })
                }}
              >
                <span>{label}</span>
                {prefs.language === code && <Check className="blue" />}
              </button>
            ))}
          </div>
        </Pop>
      )}
      {k === 'tab' && tabMenu()}
      {['project', 'recent', 'backups', 'create', 'templates', 'copyProject'].includes(k) && (
        <ProjectMenu
          menu={menu}
          meta={initial.meta}
          open={open}
          show={show}
          close={close}
          prompt={prompt}
          rename={() =>
            prompt({
              title: tr('renameProject'),
              value: d.name,
              run: (name) => {
                change((doc) => {
                  doc.name = name
                })
                close()
              },
            })
          }
          palette={palette}
          notify={notify}
          failure={failure}
        />
      )}
      {['excel', 'report'].includes(k) && (
        <ExcelMenu t={t} menu={menu} show={show} close={close} notify={notify} changed={changed} />
      )}
      {k === 'prompt' && <Prompt config={menu.config} close={close} />}
      {k === 'legend' && (
        <ColorPanel
          editNow
          close={close}
          notes={d.notes}
          saveNotes={(notes) =>
            change((d) => {
              d.notes = notes
            })
          }
        />
      )}
      {k === 'iconNotes' && (
        <IconNotes
          notes={d.iconNotes || {}}
          close={close}
          save={(v) => {
            change((doc) => {
              doc.iconNotes = v
            })
            close()
          }}
        />
      )}
      {k === 'writer' && (
        <div className="writerShield" onClick={writer.focus}>
          <button className="primary">{tr('backArticle')}</button>
        </div>
      )}
      {k === 'prefs' && (
        <Preferences
          storage={menu.storage}
          meta={initial.meta}
          prefs={prefs}
          notify={notify}
          apply={(p) => {
            setPrefs(p)
            if (!p.autoBackup || p.backupRoot !== prefs.backupRoot) storage.warn('')
          }}
          close={close}
        />
      )}
      {k === 'help' && (
        <Modal title={tr('helpTitle')} close={close} wide>
          <div className="fields help">
            <p>
              <b>{tr('date')}</b>　{tr('helpDates')}
            </p>
            <p>
              <b>{tr('sequence')}</b>　{tr('helpRows')}
            </p>
            <p>
              <b>{tr('article')}</b>　{tr('helpArticle')}
            </p>
            <p>
              <b>语言/Language</b>　{tr('helpLanguage')}
            </p>
            <p>
              <b>{tr('project')}</b>　{tr('helpProject')}
            </p>
            <p>
              <b>{tr('categories')}</b>　{tr('helpTabs')}
            </p>
            <p>
              <b>{tr('editing')}</b>　{tr('helpEdit')}
            </p>
            <p>
              <b>{tr('selection')}</b>　{tr('helpSelect')}
            </p>
            <p>
              <b>{tr('iconsImages')}</b>　{tr('helpImage')}
            </p>
            <p>
              <b>Excel</b>　{tr('helpExcel')}
            </p>
            <p>
              <b>{tr('shortcuts')}</b>　{tr('helpKeys')}
            </p>
          </div>
          <div className="foot">
            <button className="primary" onClick={close}>
              {tr('gotIt')}
            </button>
          </div>
        </Modal>
      )}
      {storage.prompt}
      {toast && <div className="toast">{toast}</div>}
    </>
  )
}
// 系统关闭和标题栏关闭统一提交正在编辑的单元格，再等待全部写入回执。
window.__finish = async () => {
  flushSync(() => document.activeElement?.blur())
  if (window.__requestFinish) await window.__requestFinish()
  else await window.studio.finish()
}
async function init() {
  const root = createRoot(document.getElementById('app'))
  if (window.__articleSeed) {
    setLanguage(window.__articleSeed.prefs.language)
    flushSync(() => root.render(<Article seed={window.__articleSeed} />))
    return
  }
  const loadCopy = async (loaded = true) => {
    const read = await window.studio.read()
    const initial = { ...JSON.parse(read.body), meta: read.meta, prefs: { ...defaults, ...read.meta.prefs } }
    initial.prefs.backupRoot = read.meta.root || ''
    initial.prefs.language = setLanguage(initial.prefs.language)
    flushSync(() => root.render(<App key={uid()} initial={initial} loadCopy={loadCopy} loaded={loaded} />))
  }
  await window.studio.boot()
  await loadCopy(false)
}
init()
  .catch((e) => {
    const root = document.getElementById('app')
    root.textContent = tr('loadError') + String(e)
    const btn = document.createElement('button')
    btn.className = 'primary'
    btn.textContent = tr('closeWindow')
    btn.onclick = window.__finish
    root.append(btn)
  })
  .finally(async () => {
    if (!window.__articleSeed) window.__studioReady = await window.studio.resource('ready')
  })
