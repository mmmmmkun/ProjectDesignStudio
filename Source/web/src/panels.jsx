import { tr } from '../locale.cjs'
import { useLayoutEffect, useRef, useState } from 'react'
import { X, Check, Pencil, Plus, Eraser, Type, Hash, Tags, SquareCheck, Image } from 'lucide-react'
import { types, tones, col } from './seed'
import { DateInput } from './dates'
import { dateReady, dateOps } from '../dates.cjs'
import { FileText, CalendarDays, LockKeyhole } from 'lucide-react'
import { IconRule, canMark } from './symbols'

export const typeIcons = {
  text: Type,
  num: Hash,
  tag: Tags,
  bool: SquareCheck,
  image: Image,
  article: FileText,
  date: CalendarDays,
}
const ops = {
  text: ['contains', 'excludes', 'equal'],
  tag: ['contains', 'excludes'],
  num: ['equal', 'gt', 'lt', 'gte', 'lte', 'between'],
  bool: ['yes', 'no'],
  image: ['packed', 'linked'],
  color: ['in', 'notIn'],
  article: ['titleHas', 'bodyHas'],
  date: dateOps,
  icons: ['iconAny', 'iconAll', 'iconNone', 'iconHas', 'iconMissing'],
}
const isEmpty = (v) => v == null || v === '' || (Array.isArray(v) && !v.length)
export function matches(v, { id, op, val, v2 }) {
  // -1 仅在序号列表示未着色，数字列可以正常填写 -1。
  const empty = isEmpty(v) || (id === 'color' && v === -1)
  if (op === 'isEmpty') return empty
  if (op === 'notEmpty') return !empty
  if (isEmpty(v)) return false
  switch (op) {
    case 'titleHas':
      return String(v.title || '')
        .toLowerCase()
        .includes(val.toLowerCase())
    case 'bodyHas':
      return String(v.body || '')
        .toLowerCase()
        .includes(val.toLowerCase())
    case 'packed':
      return v.mode === 'packed'
    case 'linked':
      return v.mode === 'linked'
    case 'yes':
      return v === true
    case 'no':
      return v === false
    case 'in':
      return val.includes(v)
    case 'notIn':
      return !val.includes(v)
    case 'contains':
    case 'excludes': {
      const hit = Array.isArray(v)
        ? val.some((t) => v.includes(t))
        : String(v).toLowerCase().includes(String(val).toLowerCase())
      return op === 'contains' ? hit : !hit
    }
    case 'equal':
      return typeof v === 'number' ? v === Number(val) : v === val
    case 'gt':
      return v > Number(val)
    case 'lt':
      return v < Number(val)
    case 'gte':
      return v >= Number(val)
    case 'lte':
      return v <= Number(val)
    case 'between':
      return v >= Math.min(+val, +v2) && v <= Math.max(+val, +v2)
  }
  return true
}
export const hint = (notes, i) => (i < 0 ? tr('noColor') : notes[i] || tr('color') + (i + 1))
export const tint = ['#8fb7ed', '#69c9b8', '#c3a4fa', '#e5b57f', '#ec98aa', '#92b9d8', '#b8c789', '#cd9fbd']
const custom = {
  普通: '#b0bdce',
  稀有: '#76affe',
  史诗: '#c59aff',
  传说: '#f2bc72',
  伤害: '#e99191',
  控制: '#aaa6fb',
  增益: '#72c6c9',
  群体: '#8fb7ee',
  防御: '#93b4ef',
  火焰: '#eaa574',
  治疗: '#73cfad',
  位移: '#85cbd9',
}
function tagColor(c, value) {
  if (c.tagColors && Object.hasOwn(c.tagColors, value)) return tones[c.tagColors[value]]
  return Object.hasOwn(custom, value)
    ? custom[value]
    : tint[c.options.indexOf(value) % tint.length] || tint[0]
}
export function Tag({ c, value }) {
  const color = tagColor(c, value)
  return (
    <span className="tag" style={{ '--tag-color': color }}>
      {value}
    </span>
  )
}
export const toggle = (a, x) => (a.includes(x) ? a.filter((i) => i !== x) : [...a, x])
export function Modal({ title, close, children, wide = false }) {
  return (
    <div
      className="shade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section role="dialog" aria-label={title} className={'modal ' + (wide ? 'wide' : '')}>
        <div className="modalhead">
          <strong>{title}</strong>
          <button className="icon" title={tr('close')} onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </div>
  )
}
export function Pop({ pos, children, wide = 0, anchor }) {
  const ref = useRef()
  useLayoutEffect(() => {
    const el = ref.current
    function fit() {
      const w = el.offsetWidth,
        h = el.offsetHeight
      // 标题栏语言入口随窗口移动，重新取坐标以保持菜单贴近按钮。
      const box = anchor?.current?.getBoundingClientRect()
      el.style.left = Math.max(10, Math.min(innerWidth - w - 12, box ? box.right - w : pos.x)) + 'px'
      el.style.top =
        Math.max(
          50,
          Math.min(
            innerHeight - h - 10,
            pos.y + h < innerHeight ? pos.y : pos.top > h + 52 ? pos.top - h - 5 : innerHeight - h - 10
          )
        ) + 'px'
    }
    fit()
    const obs = new ResizeObserver(fit)
    obs.observe(el)
    window.addEventListener('resize', fit)
    return () => {
      obs.disconnect()
      window.removeEventListener('resize', fit)
    }
  }, [pos, anchor])
  return (
    <div className="popup" ref={ref} style={{ width: wide || 218 }}>
      {children}
    </div>
  )
}
export function Action({ icon: Icon, label, doIt, danger, checked, disabled, extra }) {
  return (
    <button className={'action ' + (danger ? 'danger' : '')} disabled={disabled} onClick={doIt}>
      {Icon && <Icon />}
      <span>{label}</span>
      {checked && <Check className="blue" />}
      {extra}
    </button>
  )
}
export function Footer({ close, submit, ok = tr('save'), disabled, danger = false, extra }) {
  return (
    <div className="foot">
      {extra}
      <div className="grow" />
      <button className="soft" type="button" onClick={close}>
        {tr('cancel')}
      </button>
      <button
        className={danger ? 'dangerBtn' : 'primary'}
        disabled={disabled}
        type={submit ? 'button' : 'submit'}
        onClick={submit}
      >
        {ok}
      </button>
    </div>
  )
}
export function Prompt({ config, close }) {
  const { title, value, body, ok, danger, run, area } = config
  const [val, set] = useState(value || '')
  const [err, warn] = useState('')
  const send = () => {
    const answer = run(area ? val : val.trim())
    if (typeof answer === 'string') warn(answer)
  }
  return (
    <Modal title={title} close={close} wide={area}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <div className="fields">
          {body && <div className="explain">{body}</div>}
          {area ? (
            <textarea
              autoFocus
              className="large"
              aria-label={tr('textFull')}
              value={val}
              onChange={(e) => set(e.target.value)}
            />
          ) : value !== undefined ? (
            <input
              autoFocus
              aria-label={tr('name')}
              maxLength="50"
              placeholder={tr('enterName')}
              value={val}
              onFocus={(e) => e.target.select()}
              onChange={(e) => set(e.target.value)}
            />
          ) : null}
          {err && <p className="err">{err}</p>}
        </div>
        <Footer
          close={close}
          ok={ok || tr('ok')}
          danger={danger}
          disabled={!area && value !== undefined && !val.trim()}
        />
      </form>
    </Modal>
  )
}
export function ColorPanel({ a, notes, saveNotes, choose, current, close, editNow }) {
  const [edit, setEdit] = useState(!!editNow)
  const [values, setValues] = useState([...notes])
  const palette = (
    <div className="palette">
      {tones.map((t, i) =>
        edit ? (
          <label className="swatch" key={i}>
            <i style={{ background: t }} />
            <input
              aria-label={tr('color') + (i + 1)}
              value={values[i]}
              maxLength={30}
              placeholder={tr('noNote')}
              onChange={(e) => setValues(values.map((v, j) => (j === i ? e.target.value : v)))}
            />
          </label>
        ) : (
          <button
            className={'swatch ' + (current === i ? 'selected' : '')}
            title={hint(notes, i)}
            key={i}
            onClick={() => choose(i)}
          >
            <i style={{ background: t }} />
            <span>{notes[i] || tr('noNote')}</span>
            {current === i && <Check />}
          </button>
        )
      )}
    </div>
  )
  if (edit)
    return (
      <Modal title={tr('editNotes')} close={close} wide>
        <div className="muted pad">{tr('shareNotes')}</div>
        {palette}
        <Footer
          close={() => (editNow ? close() : setEdit(false))}
          ok={tr('saveNotes')}
          submit={() => {
            saveNotes(values.map((v) => v.trim()))
            editNow ? close() : setEdit(false)
          }}
        />
      </Modal>
    )
  return (
    <Pop pos={a} wide={398}>
      <div className="split poptitle">
        <b>{tr('setColor')}</b>
        <button className="minor" onClick={() => choose(-1)}>
          <Eraser />
          {tr('clearColor')}
        </button>
      </div>
      {palette}
      <div className="line" />
      <Action label={tr('editNotes')} icon={Pencil} doIt={() => setEdit(true)} />
    </Pop>
  )
}
export function TagMenu({ c, values, a, submit, close }) {
  const [tags, set] = useState(values)
  return (
    <Pop pos={a} wide={228}>
      <div className="poptitle split">
        <b>{c.name}</b>
        <small>{c.multi ? tr('multi') : tr('single')}</small>
      </div>
      {c.options.map((t) => (
        <button
          key={t}
          className={'action ' + (tags.includes(t) ? 'selected' : '')}
          onClick={() => (c.multi ? set(toggle(tags, t)) : submit([t]))}
        >
          <Tag c={c} value={t} />
          {tags.includes(t) && <Check className="blue" />}
        </button>
      ))}
      <div className="line" />
      <div className="split ends">
        <button className="minor" onClick={() => submit([])}>
          {tr('clear')}
        </button>
        {c.multi && (
          <button className="primary small" onClick={() => submit(tags)}>
            {tr('ok')}
          </button>
        )}
      </div>
    </Pop>
  )
}
// 编辑已有列时只显示当前类型。用户主动更改时才列出可安全转换的类型。
function ColumnType({ original, c, used, fields }) {
  const [choosing, expand] = useState(false)
  const Current = typeIcons[c.type]
  const canChange = !used || original.type === 'text'
  const select = (key) => {
    if (key !== c.type) {
      const widths = { text: 210, article: 245, tag: 160, num: 118, bool: 118, image: 212, date: 160 }
      fields({ type: key, width: key === original?.type ? original.width : widths[key] })
    }
    expand(false)
  }
  return (
    <div className="field">
      {original && !choosing ? (
        <div className="currentType">
          <span>{tr('columnType')}</span>
          <span className="typeValue">
            <Current />
            {tr(types[c.type])}
          </span>
          {canChange ? (
            <button className="minor" onClick={() => expand(true)}>
              {tr('changeType')}
            </button>
          ) : (
            <span title={tr('typeLock')} aria-label={tr('typeLock')}>
              <LockKeyhole />
            </span>
          )}
        </div>
      ) : (
        <>
          {tr('columnType')}
          <div className="typegrid">
            {Object.entries(types)
              .filter(([key]) => !used || key === 'text' || key === 'article')
              .map(([key, t]) => {
                const I = typeIcons[key]
                return (
                  <button
                    key={key}
                    aria-pressed={c.type === key}
                    className={c.type === key ? 'chosen' : ''}
                    onClick={() => select(key)}
                  >
                    <I />
                    {tr(t)}
                  </button>
                )
              })}
          </div>
        </>
      )}
      {used && original.type === 'text' && (choosing || c.type === 'article') && (
        <p className="muted">{tr('toArticle')}</p>
      )}
    </div>
  )
}

// 色号随列和标签名称保存，删除或插入其他选项时不会改变手工指定的颜色。
function TagOptions({ c, fields, rows, warn }) {
  const [selected, pick] = useState(null)
  const palette = useRef(null)
  useLayoutEffect(() => {
    palette.current?.scrollIntoView({ block: 'nearest' })
  }, [selected])
  const colors = c.tagColors || {}
  const changeColor = (value, index) => {
    const next = { ...colors, [value]: index }
    if (index == null) delete next[value]
    fields({ tagColors: next })
  }
  function remove(value) {
    if (rows.some((r) => r.data[c.id]?.includes?.(value))) return warn(tr('tagUsed'))
    if (selected === value) pick(null)
    const next = { ...colors }
    delete next[value]
    fields({ options: c.options.filter((t) => t !== value), tagColors: next })
  }
  return (
    <>
      <div className="split tagCaption">
        <span>{tr('tagOptions')}</span>
        {!!c.options.length && <small className="muted">{tr('tagHint')}</small>}
      </div>
      {!!c.options.length && (
        <div className="tagbox">
          {c.options.map((t) => {
            const label = tr('tagColor', t)
            return (
              <div className={'tagOption' + (selected === t ? ' active' : '')} key={t}>
                <button
                  className="tagPick"
                  aria-label={label}
                  title={label}
                  aria-expanded={selected === t}
                  onClick={() => pick(selected === t ? null : t)}
                >
                  <i style={{ background: tagColor(c, t) }} />
                  <span className="cut">{t}</span>
                </button>
                <button
                  className="tagRemove"
                  aria-label={tr('removeTag', t)}
                  title={tr('removeTag', t)}
                  onClick={() => remove(t)}
                >
                  <X />
                </button>
              </div>
            )
          })}
        </div>
      )}
      {selected !== null && (
        <div className="tagPalette" ref={palette}>
          <div className="split">
            <Tag c={c} value={selected} />
            <button
              className="minor"
              aria-pressed={!Object.hasOwn(colors, selected)}
              onClick={() => changeColor(selected, null)}
            >
              {!Object.hasOwn(colors, selected) && <Check />}
              {tr('autoTagColor')}
            </button>
          </div>
          <div className="tagSwatches">
            {tones.map((tone, i) => (
              <button
                key={tone}
                title={tr('color') + (i + 1)}
                aria-label={tr('color') + (i + 1)}
                aria-pressed={colors[selected] === i}
                style={{ background: tone }}
                onClick={() => changeColor(selected, i)}
              >
                {colors[selected] === i && <Check />}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
export function ColumnEditor({ original, rows, close, save }) {
  const [c, set] = useState(() => structuredClone(original || col('')))
  const [draft, input] = useState(''),
    [err, warn] = useState('')
  const used = original && rows.some((r) => !isEmpty(r.data[c.id]) && r.data[c.id] !== false)
  const fields = (p) => {
    set({ ...c, ...p })
    warn('')
  }
  const add = () => {
    const items = draft
      .split(/[,，、\n]/)
      .map((t) => t.trim())
      .filter(Boolean)
    fields({ options: [...new Set([...c.options, ...items])] })
    input('')
  }
  function submit() {
    const next = { ...c, name: c.name.trim() }
    if (!next.name) return warn(tr('needTitle'))
    if (next.type === 'tag') {
      next.options = [
        ...new Set([
          ...next.options,
          ...draft
            .split(/[,，、\n]/)
            .map((t) => t.trim())
            .filter(Boolean),
        ]),
      ]
      if (!next.options.length) return warn(tr('needTag'))
      if (!next.multi && rows.some((r) => Array.isArray(r.data[c.id]) && r.data[c.id].length > 1))
        return warn(tr('multiWarn'))
    }
    if (next.type !== 'tag' || !Object.keys(next.tagColors || {}).length) delete next.tagColors
    if (next.type !== 'date') delete next.defaultToday
    const problem = save(next)
    if (problem) warn(problem)
  }
  return (
    <Modal title={original ? tr('editColumn') : tr('addColumn')} close={close}>
      <div className="fields columnFields">
        <label>
          {tr('columnTitle')}
          <input
            autoFocus
            value={c.name}
            maxLength={48}
            placeholder={tr('exampleTitle')}
            onChange={(e) => fields({ name: e.target.value })}
          />
        </label>
        <ColumnType original={original} c={c} used={used} fields={fields} />
        {c.type === 'date' && (
          <label className="inline">
            <input
              type="checkbox"
              checked={!!c.defaultToday}
              onChange={(e) => fields({ defaultToday: e.target.checked })}
            />
            {tr('dateDefault')}
          </label>
        )}
        {canMark(c) && (
          <label className="inline">
            <input
              type="checkbox"
              checked={!!c.icons}
              onChange={(e) => fields({ icons: e.target.checked })}
            />
            {tr('allowIcons')}
          </label>
        )}
        {c.type === 'image' && <p className="muted">{tr('imageInfo')}</p>}
        {c.type === 'article' && <p className="muted">{tr('articleInfo')}</p>}
        {c.type === 'tag' && (
          <>
            <div className="field">
              <TagOptions c={c} fields={fields} rows={rows} warn={warn} />
              <div className="inline">
                <input
                  placeholder={tr('enterTag')}
                  value={draft}
                  onChange={(e) => input(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) add()
                  }}
                />
                <button className="soft" onClick={add}>
                  {tr('add')}
                </button>
              </div>
            </div>
            <label className="inline">
              <input
                type="checkbox"
                checked={c.multi}
                onChange={(e) => fields({ multi: e.target.checked })}
              />
              {tr('allowMulti')}
            </label>
          </>
        )}
        {err && <p className="err">{err}</p>}
      </div>
      <Footer close={close} submit={submit} ok={original ? tr('saveChanges') : tr('addColumn')} />
    </Modal>
  )
}
const colors = { id: 'color', type: 'color' }
const createRule = (c) => ({
  id: c.id,
  op: ops[c.type][0],
  val: ['color', 'tag', 'icons'].includes(c.type) ? [] : '',
  v2: '',
})
export function Filters({ cols, notes, iconNotes, initial, start, close, apply }) {
  const list = [
    { ...colors, name: tr('rowColor') },
    { id: 'icons', type: 'icons', name: tr('iconField') },
    ...cols,
  ]
  const [rules, set] = useState(() => {
    const r = [...initial]
    if (start || !r.length) r.push(createRule(list.find((x) => x.id === start) || cols[0]))
    return r
  })
  const change = (i, v) => set(rules.map((r, j) => (i === j ? { ...r, ...v } : r)))
  const incomplete = rules.some((r) =>
    dateOps.includes(r.op)
      ? !dateReady(r)
      : !['yes', 'no', 'isEmpty', 'notEmpty', 'packed', 'linked', 'iconHas', 'iconMissing'].includes(r.op) &&
        (isEmpty(r.val) || (r.op === 'between' && r.v2 === ''))
  )
  return (
    <Modal title={tr('filters')} close={close} wide>
      <div className="fields">
        <span className="muted">{tr('filterHint')}</span>
        {rules.map((r, i) => {
          const c = list.find((x) => x.id === r.id)
          const choice = ['color', 'tag'].includes(c.type),
            needs = ![
              'yes',
              'no',
              'isEmpty',
              'notEmpty',
              'packed',
              'linked',
              'iconHas',
              'iconMissing',
            ].includes(r.op)
          return (
            <div key={i} className="rule">
              <div className="inline">
                <select
                  aria-label={tr('filterField')}
                  value={r.id}
                  onChange={(e) => change(i, createRule(list.find((v) => v.id === e.target.value)))}
                >
                  {list.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={tr('comparison')}
                  value={r.op}
                  onChange={(e) =>
                    change(
                      i,
                      c.type === 'date' ? { op: e.target.value, val: '', v2: '' } : { op: e.target.value }
                    )
                  }
                >
                  {[
                    ...ops[c.type],
                    ...(['bool', 'icons'].includes(c.type) ? [] : ['isEmpty', 'notEmpty']),
                  ].map((o) => (
                    <option key={o} value={o}>
                      {tr(o)}
                    </option>
                  ))}
                </select>
                {needs && !choice && c.type !== 'date' && c.type !== 'icons' && (
                  <>
                    <input
                      aria-label={tr('filterValue')}
                      type={c.type === 'num' ? 'number' : 'text'}
                      placeholder={tr('condition')}
                      value={r.val}
                      onChange={(e) => change(i, { val: e.target.value })}
                    />
                    {r.op === 'between' && (
                      <input type="number" value={r.v2} onChange={(e) => change(i, { v2: e.target.value })} />
                    )}
                  </>
                )}
                <button
                  className="icon"
                  title={tr('removeCondition')}
                  onClick={() => set(rules.filter((_, j) => i !== j))}
                >
                  <X />
                </button>
              </div>
              {needs && c.type === 'date' && <DateInput rule={r} change={(v) => change(i, v)} />}
              {c.type === 'icons' && (
                <IconRule
                  cols={cols}
                  rule={r}
                  notes={notes}
                  iconNotes={iconNotes}
                  update={(v) => change(i, v)}
                />
              )}
              {choice && needs && (
                <div className="choices">
                  {(c.options || tones.map((_, k) => k)).map((v) => (
                    <button
                      key={v}
                      className={r.val.includes(v) ? 'chosen' : ''}
                      onClick={() => change(i, { val: toggle(r.val, v) })}
                    >
                      {c.type === 'color' ? (
                        <>
                          <i style={{ background: tones[v] }} />
                          {hint(notes, v)}
                        </>
                      ) : (
                        <>
                          <i style={{ background: tagColor(c, v) }} />
                          {v}
                        </>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        })}
        <button className="minor blue" onClick={() => set([...rules, createRule(cols[0])])}>
          <Plus />
          {tr('addCondition')}
        </button>
      </div>
      <Footer
        extra={
          <button className="minor" onClick={() => apply([])}>
            {tr('clearFilter')}
          </button>
        }
        close={close}
        disabled={incomplete}
        submit={() => apply(rules)}
        ok={tr('applyFilters')}
      />
    </Modal>
  )
}
