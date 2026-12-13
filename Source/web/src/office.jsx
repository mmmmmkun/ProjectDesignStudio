import { tr } from '../locale.cjs'
import { useState, useEffect, useRef } from 'react'
import {
  FilePlus2,
  FolderOpen,
  Save,
  Copy,
  LayoutTemplate,
  History,
  FileDown,
  FileUp,
  Clock3,
  ArchiveRestore,
  PaintBucket,
  FolderSearch,
  SquarePen,
  HardDrive,
  Check,
  FileSpreadsheet,
  Palette,
  FileInput,
} from 'lucide-react'
import { Modal, Footer, Action, Pop } from './panels'
import { request } from './images'
import { StorageSettings, storageDefaults } from './storage'
export const defaults = {
  openRecent: false,
  templateRoot: '',
  ...storageDefaults,
  language: 'zh-CN',
  density: 1,
  wrap: false,
  icons: true,
  theme: 0,
  accent: -1,
  font: 14,
  lines: 11,
  stripes: true,
  zoom: 1,
  embed: false,
  pic: 36,
}
const themes = [
  ['themeBlue', '#15181f', '#1b1f28', '#191d26', '#1c2029', '#232934', '#dfe5ef', '#a7b3c5', 0],
  ['themeGray', '#1b1c1e', '#242527', '#212224', '#252628', '#2e3033', '#e3e4e6', '#b4b7bc', 1],
  ['themeGreen', '#17221f', '#1d2b27', '#1c2825', '#202e2a', '#293a35', '#e0ede7', '#a6c0b4', 2],
  ['themeViolet', '#211e29', '#282532', '#25222e', '#292634', '#332f3f', '#e9e4f1', '#bcb3cf', 3],
  ['themeLight', '#dbe3ec', '#e3ebf3', '#f1f5f9', '#ebf0f6', '#dfe7ef', '#26374a', '#4c6075', 0],
  ['themePaper', '#e9e2d5', '#efe9de', '#f8f4eb', '#f3eee4', '#eae3d6', '#3d3830', '#655948', 4],
]
const colors = [
  ['mist', '#88b6ff', '#295ea7', '#3c76d8'],
  ['silver', '#bdc7d6', '#485c70', '#56687a'],
  ['pine', '#83c9ad', '#23684f', '#30765c'],
  ['wisteria', '#bba0ed', '#65458f', '#7254a0'],
  ['amber', '#dfb374', '#805020', '#915f2b'],
]
export function appearance(p) {
  const root = document.documentElement
  const t = themes[p.theme] || themes[0],
    light = p.theme > 3,
    a = colors[p.accent] || colors[t[8]]
  let solid = a[3],
    accent = a[light ? 2 : 1]
  if (p.accent === 5 && /^#[\da-f]{6}$/i.test(p.custom)) {
    const mix = (v, f) =>
      '#' +
      p.custom
        .slice(1)
        .match(/../g)
        .map((x) =>
          Math.round(parseInt(x, 16) * (1 - f) + v * f)
            .toString(16)
            .padStart(2, '0')
        )
        .join('')
    const l = p.custom
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16))
      .reduce((s, x, i) => s + x * [0.21, 0.72, 0.07][i], 0)
    solid = mix(0, Math.max(0, 1 - 108 / Math.max(1, l)))
    accent = light ? solid : mix(255, Math.max(0, (171 - l) / Math.max(1, 255 - l)))
  }
  const vars = {
    canvas: t[1],
    panel: t[2],
    paper: t[3],
    alt: p.stripes ? t[4] : t[3],
    head: t[5],
    ink: t[6],
    muted: t[7],
    blue: accent,
    focus: solid,
    stroke: p.lines + '%',
    type: p.font + 'px',
    pic: p.pic + 'px',
  }
  for (const [name, value] of Object.entries(vars)) root.style.setProperty('--' + name, value)
  root.dataset.mode = light ? 'light' : 'dark'
  root.style.colorScheme = light ? 'light' : 'dark'
  request('appearance', { color: t[1], ink: t[6], zoom: p.zoom }).catch(() => {})
}
export function Preferences({ prefs, apply, close, storage, meta, notify }) {
  const [tab, select] = useState(storage ? 'storage' : 'looks')
  const [busy, lock] = useState(false)
  const [value, set] = useState(prefs)
  const setKey = (k, v) => set((prev) => ({ ...prev, [k]: v }))
  useEffect(() => {
    appearance(value)
  }, [value])
  useEffect(
    () => () => {
      if (!done.current) appearance(prefs)
    },
    []
  )
  const done = useRef(false)
  const range = (k, title, min, max, step = 1, unit = '') => (
    <label className="rangefield">
      {title}
      <span className="inline">
        <input
          aria-label={title}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value[k]}
          onChange={(e) => setKey(k, Number(e.target.value))}
        />
        <span>
          {value[k]}
          {unit}
        </span>
      </span>
    </label>
  )
  const toggle = (k, label) => (
    <label className="inline">
      <input type="checkbox" checked={value[k]} onChange={(e) => setKey(k, e.target.checked)} />
      {label}
    </label>
  )
  return (
    <Modal title={tr('preferences')} close={close} wide>
      <div className="segments prefTabs">
        <button aria-pressed={tab === 'looks'} onClick={() => select('looks')}>
          {tr('looks')}
        </button>
        <button aria-pressed={tab === 'storage'} onClick={() => select('storage')}>
          {tr('savePrefs')}
        </button>
        <button aria-pressed={tab === 'general'} onClick={() => select('general')}>
          {tr('general')}
        </button>
      </div>
      {tab === 'general' ? (
        <div className="fields generalPrefs">
          <label>
            {tr('startupMode')}
            <select
              aria-label={tr('startupMode')}
              value={value.openRecent ? 'recent' : 'blank'}
              onChange={(e) => setKey('openRecent', e.target.value === 'recent')}
            >
              <option value="blank">{tr('startBlank')}</option>
              <option value="recent">{tr('startRecent')}</option>
            </select>
          </label>
          <strong>{tr('templateRoot')}</strong>
          <div className="destination">
            {value.templateRoot === prefs.templateRoot
              ? meta.templatePath
              : value.templateRoot || meta.templateDefault}
          </div>
          <div className="inline">
            <button
              className="minor"
              onClick={async () => {
                try {
                  const v = await request('selectTemplates')
                  if (v) setKey('templateRoot', v)
                } catch (e) {
                  notify(e.message)
                }
              }}
            >
              {tr('selectTemplateRoot')}
            </button>
            <button
              className="minor"
              disabled={value.templateRoot !== prefs.templateRoot}
              onClick={() => request('templates').catch((e) => notify(e.message))}
            >
              {tr('openTemplateRoot')}
            </button>
            <button
              className="soft"
              disabled={!value.templateRoot}
              onClick={() => setKey('templateRoot', '')}
            >
              {tr('resetTemplateRoot')}
            </button>
          </div>
          <p className="muted">{tr(meta.templateFallback ? 'templateFallback' : 'templateHint')}</p>
        </div>
      ) : tab === 'storage' ? (
        <StorageSettings value={value} setKey={setKey} meta={meta} prefs={prefs} notify={notify} />
      ) : (
        <div className="fields prefs">
          <div className="field">
            {tr('theme')}
            <div className="themes">
              {themes.map(([name, desk, panel, row, alt, head, ink, sub, tone], i) => (
                <button
                  key={name}
                  className={value.theme === i ? 'chosen' : ''}
                  onClick={() => setKey('theme', i)}
                >
                  <span style={{ background: row, borderTop: '8px solid ' + desk }}>
                    <i style={{ background: colors[tone][i > 3 ? 2 : 1] }} />
                    <i style={{ background: ink }} />
                  </span>
                  {tr(name)}
                </button>
              ))}
            </div>
          </div>
          <div className="inline colors">
            {tr('accent')}
            <button
              className={'minor ' + (value.accent === -1 ? 'chosen' : '')}
              onClick={() => setKey('accent', -1)}
            >
              {tr('followTheme')}
            </button>
            {colors.map(([n, d, l], i) => (
              <button
                aria-label={tr(n)}
                title={tr(n)}
                key={n}
                className={'sw ' + (value.accent === i ? 'selected' : '')}
                style={{ backgroundColor: value.theme > 3 ? l : d }}
                onClick={() => setKey('accent', i)}
              >
                {value.accent === i && <Check />}
              </button>
            ))}
            <label className="inline">
              {tr('custom')}
              <input
                type="color"
                aria-label={tr('customAccent')}
                value={value.custom || '#4382dd'}
                onChange={(e) => set({ ...value, accent: 5, custom: e.target.value })}
              />
            </label>
          </div>
          <div className="prefcols">
            {range('font', tr('fontSize'), 12, 20)}
            {range('lines', tr('contrast'), 4, 28, 1, '%')}
            {range('pic', tr('thumbnail'), 24, 120, 4, ' px')}
            <label>
              {tr('rowSpacing')}
              <select value={value.density} onChange={(e) => setKey('density', +e.target.value)}>
                {[tr('compact'), tr('normal'), tr('loose')].map((n, i) => (
                  <option key={i} value={i}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            {toggle('stripes', tr('stripes'))}
            {toggle('wrap', tr('autoWrap'))}
            {toggle('icons', tr('showIcons'))}
            {toggle('embed', tr('embed'))}
          </div>
          <div className="muted">{tr('preferencesNote')}</div>
        </div>
      )}
      <Footer
        close={close}
        disabled={
          busy || !Number.isInteger(value.backupLimit) || value.backupLimit < 1 || value.backupLimit > 100
        }
        submit={async () => {
          lock(true)
          try {
            if (value.templateRoot !== prefs.templateRoot || value.backupRoot !== prefs.backupRoot) {
              await request('prefs', value)
              Object.assign(meta, await request('status'))
            }
            done.current = true
            apply(value)
            close()
          } catch (e) {
            notify(tr('storageError') + ' ' + e.message)
            lock(false)
          }
        }}
        ok={tr('apply')}
        extra={
          <button
            className="minor"
            onClick={() =>
              set(
                tab === 'general'
                  ? { ...value, templateRoot: '', openRecent: false }
                  : tab === 'storage'
                    ? { ...value, ...storageDefaults }
                    : {
                        ...value,
                        ...defaults,
                        ...Object.fromEntries(Object.keys(storageDefaults).map((k) => [k, value[k]])),
                        language: prefs.language,
                        openRecent: value.openRecent,
                        templateRoot: value.templateRoot,
                      }
              )
            }
          >
            {tr('reset')}
          </button>
        }
      />
    </Modal>
  )
}
// 模板只提供结构。选中后直接打开草稿，首次保存沿用未命名项目流程。
function TemplatePicker({ status, open, close }) {
  const [selected, select] = useState('builtin')
  const choices = [
    ['builtin', tr('builtin')],
    ...status.templates
      .filter((file) => status.prefs?.templateRoot || file !== '游戏内容编制.gtemplate')
      .map((file) => [file, file.slice(0, -'.gtemplate'.length)]),
  ]
  const create = (kind) => open('new', { kind, name: tr('untitledProject') })
  return (
    <Modal title={tr('fromTemplate')} close={close} wide>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          create(selected)
        }}
      >
        <p className="templateHint">{tr('draftTemplateHint')}</p>
        <div className="templateOptions">
          {choices.map(([key, name]) => (
            <label key={key}>
              <LayoutTemplate />
              <span>{name}</span>
              <input
                type="radio"
                name="template"
                autoFocus={key === 'builtin'}
                value={key}
                checked={key === selected}
                onChange={() => select(key)}
              />
            </label>
          ))}
        </div>
        <Footer
          close={close}
          ok={tr('createProject')}
          extra={
            <button type="button" className="soft" onClick={() => create('browse')}>
              <FolderOpen />
              {tr('browseTemplates')}
            </button>
          }
        />
      </form>
    </Modal>
  )
}
export function ProjectMenu({ menu, meta, open, show, close, prompt, rename, palette, notify, failure }) {
  const [status, update] = useState(meta)
  useEffect(() => {
    request('status')
      .then(update)
      .catch((e) => notify(e.message))
  }, [])
  const [name, title] = useState('')
  const k = menu.kind
  if (k === 'templates') return <TemplatePicker status={status} open={open} close={close} />
  const kind = k === 'copyProject' ? 'copy' : 'blank'
  if (k === 'create' || k === 'copyProject')
    return (
      <Modal title={tr(kind === 'copy' ? 'duplicateProject' : 'newBlank')} close={close}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (name.trim()) open('new', { kind, name: name.trim() })
          }}
        >
          <div className="fields">
            <label>
              {tr('projectName')}
              <input
                autoFocus
                maxLength={50}
                placeholder={tr('exampleProject')}
                value={name}
                onChange={(e) => title(e.target.value)}
              />
            </label>
            {kind === 'copy' && <p className="muted">{tr('copyInfo')}</p>}
          </div>
          <Footer close={close} disabled={!name.trim()} ok={tr('selectFolder')} />
        </form>
      </Modal>
    )
  if (k === 'recent' || k === 'backups') {
    const recent = k === 'recent',
      items = recent ? status.recent : status.backups
    return (
      <Modal title={recent ? tr('recent') : tr('restore')} close={close} wide>
        <div className="fields files">
          <p className="muted">{recent ? tr('recentList') : tr('backupInfo')}</p>
          {!items.length && <p>{tr('noHistory')}</p>}
          {items.map((file) => {
            const label = file.split(/[\\/]/).at(-1)
            return (
              <button
                key={file}
                className="fileitem"
                onClick={() => open(recent ? 'recent' : 'restore', file)}
                disabled={file === meta.file}
              >
                {recent ? <FolderOpen /> : <History />}
                <span>
                  <b>
                    {recent
                      ? label
                      : new Date(
                          label.slice(0, 10) + 'T' + label.slice(11, 19).replaceAll('-', ':') + 'Z'
                        ).toLocaleString(document.documentElement.lang)}
                  </b>
                  <small>{file}</small>
                </span>
              </button>
            )
          })}
        </div>
      </Modal>
    )
  }
  return (
    <Pop pos={menu.pos} wide={283}>
      <div className="poptitle cut" title={meta.untitled ? tr('firstSave') : meta.file}>
        {meta.untitled ? tr('untitledProject') : meta.file.split(/[\\/]/).at(-1)}
      </div>
      <Action
        icon={FilePlus2}
        label={tr('newBlank')}
        disabled={!!failure}
        doIt={() => show('create')}
        extra={<kbd>Ctrl N</kbd>}
      />
      <Action
        icon={LayoutTemplate}
        label={tr('fromTemplate')}
        disabled={!!failure}
        doIt={() => show('templates')}
      />
      <Action
        icon={FolderOpen}
        label={tr('openProject')}
        disabled={!!failure}
        doIt={() => open('open')}
        extra={<kbd>Ctrl O</kbd>}
      />
      <Action icon={Clock3} label={tr('recent')} doIt={() => show('recent')} />
      {status.legacy && <Action icon={FileInput} label={tr('migrate')} doIt={() => open('legacy')} />}
      <div className="line" />
      <Action icon={Save} label={tr('saveProject')} doIt={() => open('save')} extra={<kbd>Ctrl S</kbd>} />
      <Action icon={Copy} label={tr('saveAs')} doIt={() => open('saveAs')} extra={<kbd>Ctrl ⇧ S</kbd>} />
      <Action
        icon={Copy}
        label={tr('duplicateProject')}
        disabled={!!failure}
        doIt={() => show('copyProject')}
      />
      <div className="line" />
      <Action
        icon={LayoutTemplate}
        label={tr('asTemplate')}
        doIt={() =>
          prompt({
            title: tr('asTemplate'),
            value: '',
            body: tr('templateInfo'),
            ok: tr('saveTemplate'),
            run: (v) => {
              open('template', v)
            },
          })
        }
      />
      <Action icon={FolderOpen} label={tr('templatesFolder')} doIt={() => open('templates')} />
      <div className="line" />
      <Action icon={HardDrive} label={tr('backup')} doIt={() => open('backup')} />
      <Action icon={ArchiveRestore} label={tr('restore')} doIt={() => show('backups')} />
      <div className="line" />
      <Action icon={SquarePen} label={tr('renameProject')} doIt={rename} />
      <Action icon={PaintBucket} label={tr('editNotes')} doIt={palette} />
      <Action icon={Palette} label={tr('iconNotes')} doIt={() => show('iconNotes')} />
      <Action
        disabled={status.untitled}
        icon={FolderSearch}
        label={tr('showFolder')}
        doIt={() => open('show')}
      />
    </Pop>
  )
}
export function ExcelMenu({ t, menu, show, close, notify, changed }) {
  const [busy, set] = useState(false),
    [err, warn] = useState('')
  const run = async (op, arg) => {
    if (busy) return
    set(true)
    warn('')
    try {
      const result = await request(op, arg)
      if (!result) return
      if (op === 'excelIn') show('report', null, { report: result })
      else {
        close()
        if (op === 'excelCommit') {
          await changed()
          notify(tr('importDone'))
        } else notify(tr('exportDone') + result.split(/[\\/]/).at(-1))
      }
    } catch (e) {
      warn(e.message)
    } finally {
      set(false)
    }
  }
  const r = menu.report
  if (!r)
    return (
      <Pop pos={menu.pos} wide={265}>
        <div className="poptitle cut">{tr('currentSheet', t.name)}</div>
        <Action
          icon={FileDown}
          label={tr('exportExcel')}
          disabled={busy}
          doIt={() => run('excelOut', { id: t.id, name: t.name })}
        />
        <Action
          icon={FileUp}
          label={tr('importExcel')}
          disabled={busy}
          doIt={() => run('excelIn', { id: t.id })}
        />
        <div className="line" />
        <div className="popnote">{tr('excelTips')}</div>
        {err && <div className="popnote err">{err}</div>}
      </Pop>
    )
  return (
    <Modal title={r.errors ? tr('importError') : tr('confirmImport') + t.name} close={close} wide>
      <div className="fields">
        <div className="filepath" title={r.file}>
          {r.file.split(/[\\/]/).at(-1)}
        </div>
        {r.errors ? (
          <>
            <strong className="err">{tr('issues', r.errors)}</strong>
            <div className="reportlist">
              {r.issues.map((item, i) => (
                <div key={i}>{item}</div>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="numbers">
              {[
                [tr('added'), r.added],
                [tr('modified'), r.modified],
                [tr('same'), r.same],
                [tr('moved'), r.moved],
              ].map(([l, n]) => (
                <span key={l}>
                  {l}
                  <b>{n}</b>
                </span>
              ))}
            </div>
            {r.changes.length > 0 && (
              <div className="reportlist">
                {r.changes.map((change, i) => (
                  <div key={i}>{change}</div>
                ))}
              </div>
            )}
            <p className="muted">{tr('previewInfo')}</p>
          </>
        )}
        {err && <p className="err">{err}</p>}
      </div>
      {r.token ? (
        <Footer
          disabled={busy || !(r.added + r.modified + r.moved)}
          close={close}
          ok={tr('backupImport')}
          submit={() => run('excelCommit', r.token)}
        />
      ) : (
        <div className="foot">
          <button className="primary" onClick={close}>
            {tr('returnSheet')}
          </button>
        </div>
      )}
    </Modal>
  )
}
