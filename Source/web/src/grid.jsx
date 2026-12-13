import { tr } from '../locale.cjs'
import { canMark, matchMarks } from './symbols'
import { FileText, ClipboardPaste, Star, Eraser } from 'lucide-react'
import { useRows, useRowDrag } from './layout'
import { Calendar, useLocalDay } from './dates'
import { dateOps, datePredicate } from '../dates.cjs'
import { CalendarDays } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, useMemo } from 'react'
import {
  ChevronDown,
  Check,
  Plus,
  Search,
  X,
  ListFilter,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Table2,
  Rows3,
  Palette,
  Maximize2,
  Copy,
  Trash2,
  Pencil,
  Ellipsis,
  ArrowRight,
  ArrowLeft,
  PanelLeft,
  FileSpreadsheet,
  PaintBucket,
} from 'lucide-react'
import {
  Pop,
  ColumnEditor,
  ColorPanel,
  TagMenu,
  Tag,
  Action,
  matches,
  Filters,
  typeIcons,
  hint,
} from './panels'
import { row, tones, uid, types } from './seed'
import { SymbolButton, SymbolPicker, ResourceDialog, PhotoCell, request } from './images'
import { useBatch, sizingRow, autoWidth } from './batch'
const field = (r, id) => (id === 'color' ? r.color : r.data[id])
const valueText = (v) =>
  v?.body !== undefined
    ? v.title
    : v?.photo
      ? v.name
      : Array.isArray(v)
        ? v.join('、')
        : typeof v === 'boolean'
          ? v
            ? tr('yes')
            : tr('no')
          : String(v ?? '')
function Editor({ item, c, save, cancel, expand, advance }) {
  const ref = useRef(),
    done = useRef(false)
  const [v, set] = useState(item.initial)
  useLayoutEffect(() => {
    ref.current.focus()
    ref.current.select()
  }, [])
  const finish = () => {
    if (done.current) return
    done.current = true
    save(ref.current?.validity.badInput ? null : v)
  }
  const events = {
    ref,
    value: v,
    'aria-label': c.name,
    onChange: (e) => set(e.target.value),
    onBlur: finish,
    onKeyDown: (e) => {
      if (e.nativeEvent.isComposing) return
      if (e.key === 'Escape') {
        done.current = true
        cancel()
      }
      if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') {
        e.preventDefault()
        finish()
        if (e.key === 'Tab') advance(e.shiftKey ? -1 : 1)
      }
    },
  }
  return c.type === 'num' ? (
    <input className="incell" type="number" step="any" {...events} />
  ) : (
    <div className="inlineeditor">
      <textarea className="incell" {...events} />
      <button
        className="expand"
        title={tr('expand')}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          done.current = true
          cancel()
          expand(v)
        }}
      >
        <Maximize2 />
      </button>
    </div>
  )
}
export function Grid({
  t,
  patch,
  edit,
  notes,
  saveNotes,
  launchArticle,
  iconNotes,
  menu,
  show,
  close,
  prompt,
  notify,
  prefs,
  setPrefs,
  changed,
  views,
}) {
  if (!views.has(t.id)) views.set(t.id, {})
  const view = views.get(t.id)
  const day = useLocalDay()
  const [query, search] = useState(view.query || ''),
    [rules, filter] = useState(view.rules || []),
    [order, sort] = useState(view.order || null)
  useLayoutEffect(() => {
    Object.assign(view, { query, rules, order })
  }, [query, rules, order])
  const [selection, select] = useState(null),
    [editing, start] = useState(null)
  const [viewport, measure] = useState(0),
    [sizing, resize] = useState(null)
  const scroll = useRef(),
    find = useRef(),
    drag = useRef(),
    focusRef = useRef(),
    reveal = useRef(false)
  const { rows, cols } = t
  const k = menu?.kind
  const byId = (id) => cols.find((c) => c.id === id)
  const found = (id) => rows.find((r) => r.id === id)
  const isValid = (id) => id === 'color' || !!byId(id)
  const conditions = rules.filter((r) =>
    r.id === 'icons' ? !r.scope || cols.some((c) => c.id === r.scope && canMark(c)) : isValid(r.id)
  )
  const ordering = order && isValid(order.id) ? order : null
  const needle = query.trim().toLowerCase()
  const active = conditions.length > 0 || needle
  const visible = useMemo(() => {
    const checks = conditions.map((rule) =>
      dateOps.includes(rule.op) ? { ...rule, test: datePredicate(rule, day) } : rule
    )
    let visible = rows
      .map((r, i) => ({ r, i }))
      .filter(
        ({ r, i }) =>
          checks.every((rule) =>
            rule.test
              ? rule.test(field(r, rule.id))
              : rule.id === 'icons'
                ? matchMarks(r, cols, rule)
                : matches(field(r, rule.id), rule)
          ) &&
          (!needle ||
            String(i + 1) === needle ||
            Object.values(r.data).some(
              (v) =>
                valueText(v).toLowerCase().includes(needle) ||
                v?.body?.toLowerCase().includes(needle) ||
                (typeof v === 'boolean' &&
                  (v ? ['是', 'yes'] : ['否', 'no']).some((label) => label.includes(needle)))
            ) ||
            (r.color >= 0 && hint(notes, r.color).toLowerCase().includes(needle)))
      )
    if (ordering)
      visible.sort(({ r: a }, { r: b }) => {
        const l = field(a, ordering.id),
          r = field(b, ordering.id)
        if (l === '' && r !== '') return 1
        if (r === '' && l !== '') return -1
        return (
          ordering.dir *
          (typeof l === 'number'
            ? l - r
            : valueText(l).localeCompare(valueText(r), 'zh-Hans-CN', { numeric: true }))
        )
      })
    return visible
  }, [rows, cols, notes, query, rules, order, day, prefs.language])
  const rowDrag = useRowDrag({ scroll, rows, locked: !!(active || ordering), notify, patch })
  const batch = useBatch({ visible, cols, selection, select, edit, active, ordering, notify, valueText })
  const toggleOrder = (id, dir) => {
    sort(id ? { id, dir } : null)
    close()
  }
  const clear = () => {
    search('')
    filter([])
  }
  const reset = () => {
    clear()
    sort(null)
  }
  const setVal = (r, c, next) => {
    if (next === null) {
      notify(tr('invalidEdit'))
      return
    }
    if (c.type === 'num' && next !== '') {
      next = Number(next)
      if (!Number.isFinite(next)) {
        notify(tr('invalidNumber'))
        return
      }
    }
    if (JSON.stringify(r.data[c.id]) !== JSON.stringify(next))
      patch({
        kind: 'cell',
        scalar: c.type !== 'image',
        from: rows.indexOf(r),
        id: r.id,
        column: c.id,
        value: next,
      })
  }
  function add(source) {
    batch.reset()
    const r = source ? { ...structuredClone(source), id: uid() } : row(cols)
    edit((s) => {
      if (source) s.rows.splice(s.rows.findIndex((x) => x.id === source.id) + 1, 0, r)
      else s.rows.push(r)
    })
    if (active || ordering) {
      reset()
      notify(tr('restoreOrder'))
    }
    close()
    reveal.current = true
    select({ rid: r.id, cid: cols[0].id })
  }
  function delRow(r, i) {
    prompt({
      title: tr('deleteRow'),
      body: tr('confirmRow', i + 1, valueText(r.data[cols[0].id]).slice(0, 32) || tr('empty')),
      ok: tr('delete'),
      danger: true,
      run: () => {
        edit((s) =>
          s.rows.splice(
            s.rows.findIndex((x) => x.id === r.id),
            1
          )
        )
        close()
        select(null)
      },
    })
  }
  function changeColumn(c) {
    if (cols.some((v) => v.name === c.name && v.id !== c.id)) return tr('duplicateColumn')
    const original = byId(c.id)
    if (original?.type !== c.type) filter(conditions.filter((r) => r.id !== c.id))
    edit((s) => {
      if (original) s.cols[s.cols.findIndex((v) => v.id === c.id)] = c
      else s.cols.splice(menu?.insertAt ?? s.cols.length, 0, c)
      if (!original || original.type !== c.type)
        s.rows.forEach((r) => {
          if (original?.type === 'text' && c.type === 'article') {
            const body = r.data[c.id]
            r.data[c.id] = body ? { title: '', body } : ''
            return
          }
          r.data[c.id] = c.type === 'bool' ? false : c.type === 'tag' ? [] : ''
          if (r.marks) delete r.marks[c.id]
        })
    })
    if (!original) {
      const i = menu?.insertAt ?? cols.length
      requestAnimationFrame(() => {
        const pane = scroll.current,
          th = pane?.querySelectorAll('thead th')[i + 1]
        if (!th) return
        if (i === cols.length) pane.scrollLeft = pane.scrollWidth
        else if (i >= frozen) {
          const a = th.getBoundingClientRect(),
            b = pane.getBoundingClientRect()
          if (a.left < b.left + offset(frozen)) pane.scrollLeft += a.left - b.left - offset(frozen)
          else if (a.right > b.right - 12) pane.scrollLeft += a.right - b.right + 12
        }
      })
    }
    close()
  }
  function deleteColumn(c) {
    prompt({
      title: tr('deleteColumn'),
      body: tr('confirmColumn', c.name),
      ok: tr('delete'),
      danger: true,
      run: () => {
        edit((s) => {
          s.cols = s.cols.filter((v) => v.id !== c.id)
          s.rows.forEach((r) => {
            delete r.data[c.id]
            if (r.marks) delete r.marks[c.id]
          })
          s.freeze = Math.min(s.freeze, s.cols.length - 1)
        })
        filter(conditions.filter((v) => v.id !== c.id))
        if (ordering?.id === c.id) sort(null)
        close()
      },
    })
  }
  const shift = (a, b) => {
    edit((s) => s.cols.splice(b, 0, s.cols.splice(a, 1)[0]))
    close()
  }
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => measure(scroll.current?.clientWidth || 0))
    observer.observe(scroll.current)
    scroll.current.scrollTo(view.x || 0, view.y || 0)
    return () => observer.disconnect()
  }, [])
  const seq = 96,
    end = 48
  const widths = cols.map((c) => (c.id === sizing?.id ? sizing.size : c.width))
  const min = widths.reduce((a, b) => a + b, seq + end)
  // 保留实际列宽。多余空间由表格容器背景显示。
  const offset = (i) => widths.slice(0, i).reduce((a, b) => a + b, seq)
  let frozen = 0
  while (frozen < Math.min(t.freeze, cols.length - 1) && offset(frozen + 1) < viewport - 220) frozen++
  const sticky = (i) => (i < frozen ? { position: 'sticky', left: offset(i) } : {})
  const cls = (i) => (i < frozen ? ' frozen' + (i === frozen - 1 ? ' edge' : '') : '')
  const rowHeight = [35, 44, 55][prefs.density]
  const virtual = useRows({ scroll, visible, rowHeight, cols, prefs, editing, view })
  function size(e, c, i) {
    e.preventDefault()
    e.stopPropagation()
    const x = e.clientX,
      w = widths[i]
    let last = w
    document.body.classList.add('resizing')
    const move = (ev) => {
      last = Math.max(94, Math.min(1100, w + ev.clientX - x))
      resize({ id: c.id, size: last })
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      document.body.classList.remove('resizing')
      resize(null)
      if (w !== last)
        edit((s) => {
          s.cols.find((v) => v.id === c.id).width = last
        })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up, { once: true })
  }
  useEffect(() => {
    async function nativeDrop(e) {
      if (menu || editing) return
      const r = found(e.target.dataset.row),
        c = byId(e.target.dataset.col)
      if (!r || c?.type !== 'image') return
      try {
        setVal(r, c, await request('dropped', { embed: prefs.embed }))
      } catch (err) {
        notify(err.message)
      }
    }
    document.addEventListener('studio-image', nativeDrop)
    return () => document.removeEventListener('studio-image', nativeDrop)
  })
  const selectedRow = visible.find((x) => x.r.id === selection?.rid)?.r
  const selectedCol = byId(selection?.cid)
  function choose(r, c) {
    batch.reset()
    select({ rid: r.id, cid: c.id })
  }
  function openEditor(r, c, initial) {
    choose(r, c)
    if (c.type === 'article') return launchArticle(r, c)
    if (c.type === 'text' || c.type === 'num')
      start({ rid: r.id, cid: c.id, initial: initial ?? r.data[c.id] })
  }
  function step(dx, dy) {
    const ix = cols.indexOf(selectedCol),
      iy = visible.findIndex((x) => x.r === selectedRow)
    let x = ix + dx,
      y = iy + dy
    if (x === cols.length) {
      x = 0
      y++
    }
    if (x < 0) {
      x = cols.length - 1
      y--
    }
    if (visible[y] && cols[x]) {
      reveal.current = true
      choose(visible[y].r, cols[x])
    }
  }
  useLayoutEffect(() => {
    if (!reveal.current) return
    if (!focusRef.current) {
      virtual.revealIndex(visible.findIndex((x) => x.r.id === selection?.rid))
      return
    }
    reveal.current = false
    const el = focusRef.current,
      box = el.getBoundingClientRect(),
      pane = scroll.current,
      p = pane.getBoundingClientRect()
    if (box.top < p.top + 44) pane.scrollTop -= p.top + 44 - box.top
    if (box.bottom > p.bottom - 14) pane.scrollTop += box.bottom - p.bottom + 14
    if (cols.indexOf(selectedCol) >= frozen) {
      if (box.left < p.left + offset(frozen)) pane.scrollLeft -= p.left + offset(frozen) - box.left
      if (box.right > p.right - 14) pane.scrollLeft += box.right - p.right + 14
    }
  })
  useEffect(() => {
    const blocked = (e) => menu || editing || e.target.closest?.('input,textarea,select,.writerShield')
    function onKey(e) {
      if (menu || e.isComposing) return
      if (e.ctrlKey && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        find.current.focus()
        find.current.select()
        return
      }
      if (!blocked(e) && batch.picked.length && ['Delete', 'Backspace', 'Escape'].includes(e.key)) {
        e.preventDefault()
        if (e.key === 'Escape') {
          batch.reset()
          select(null)
        } else if (batch.picked.some(({ r, c }) => c.type === 'article' && r.data[c.id]))
          prompt({
            title: tr('clearCell'),
            body: tr('clearArticle'),
            danger: true,
            run: () => {
              batch.write('', true)
              close()
            },
          })
        else batch.write('', true)
        return
      }
      if (blocked(e) || e.ctrlKey || e.altKey || !selectedRow || !selectedCol) return
      const r = selectedRow,
        c = selectedCol
      const shifts = {
        ArrowRight: [1, 0],
        ArrowLeft: [-1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
        Tab: [e.shiftKey ? -1 : 1, 0],
      }
      if (shifts[e.key]) {
        e.preventDefault()
        step(...shifts[e.key])
        return
      }
      if (e.key === 'Escape') select(null)
      if (e.key === 'Delete' || e.key === 'Backspace') clearCell(r, c)
      if (e.key === 'Enter' || e.key === 'F2') {
        e.preventDefault()
        if (c.type === 'bool') setVal(r, c, !r.data[c.id])
        else if (c.type === 'tag' || c.type === 'image' || c.type === 'date') focusRef.current?.click()
        else openEditor(r, c)
      } else if (e.key.length === 1 && (c.type === 'text' || (c.type === 'num' && /[\d.-]/.test(e.key)))) {
        e.preventDefault()
        openEditor(r, c, e.key)
      }
    }
    function copy(e) {
      if (blocked(e) || !selectedRow || !selectedCol) return
      e.clipboardData.setData(
        'text/plain',
        batch.picked.length ? batch.copy() : valueText(selectedRow.data[selectedCol.id])
      )
      e.preventDefault()
    }
    function paste(e) {
      if (blocked(e) || !selectedRow || !selectedCol) return
      e.preventDefault()
      if (selectedCol.type === 'image' && [...e.clipboardData.types].includes('Files')) {
        window.studio
          .paste(e.clipboardData.files[0])
          .then((v) => setVal(selectedRow, selectedCol, v))
          .catch((e) => notify(e.message))
        return
      }
      const raw = e.clipboardData.getData('text/plain')
      if (!raw) return
      const error = batch.write(raw)
      if (error) notify(error)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('copy', copy)
    document.addEventListener('paste', paste)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('copy', copy)
      document.removeEventListener('paste', paste)
    }
  })
  // 文章整格删除单独确认，避免一次误触清空长文。
  function clearCell(row, col) {
    const run = () => {
      setVal(row, col, col.type === 'bool' ? false : col.type === 'tag' ? [] : '')
      close()
    }
    if (col.type === 'article' && row.data[col.id])
      prompt({ title: tr('clearCell'), body: tr('clearArticle'), danger: true, run })
    else run()
  }
  function menus() {
    if (!menu) return null
    const { pos, rid, cid } = menu
    const r = found(rid),
      c = byId(cid),
      index = cols.indexOf(c)
    if (k === 'date' && r && c?.type === 'date')
      return (
        <Pop pos={pos} wide={306}>
          <Calendar
            value={r.data[c.id]}
            day={day}
            save={(v) => {
              setVal(r, c, v)
              close()
            }}
            close={close}
          />
        </Pop>
      )
    if (k === 'cell' && r && c) {
      const mark = r.marks?.[cid]
      const pick = (toneOnly) => show('symbol', null, { rid, cid, pos, toneOnly })
      const byIcon = (exact) => {
        filter([
          ...conditions.filter((x) => x.id !== 'icons'),
          { id: 'icons', op: 'iconAny', val: [{ ...mark }], scope: '', exact },
        ])
        close()
      }
      return (
        <Pop pos={pos} wide={232}>
          <Action
            icon={Pencil}
            label={tr('editCell')}
            doIt={() => {
              close()
              openEditor(r, c)
            }}
          />
          <Action
            icon={Copy}
            label={tr('copyCell')}
            doIt={async () => {
              close()
              try {
                await navigator.clipboard.writeText(valueText(r.data[cid]))
              } catch {
                notify(tr('clipboardDenied'))
              }
            }}
          />
          <Action
            icon={ClipboardPaste}
            label={tr('pasteCell')}
            disabled={c.type === 'article'}
            doIt={async () => {
              close()
              try {
                setVal(r, c, await navigator.clipboard.readText())
              } catch {
                notify(tr('clipboardDenied'))
              }
            }}
          />
          <div className="line" />
          <Action icon={Star} label={tr(mark ? 'replaceIcon' : 'addIcon')} doIt={() => pick(false)} />
          {mark && (
            <>
              <Action icon={Palette} label={tr('tintIcon')} doIt={() => pick(true)} />
              <Action
                icon={Eraser}
                label={tr('removeIcon')}
                doIt={() => {
                  edit((s) => {
                    delete s.rows.find((x) => x.id === rid).marks[cid]
                  })
                  close()
                }}
              />
              <div className="line" />
              <Action icon={ListFilter} label={tr('byIcon')} doIt={() => byIcon(false)} />
              <Action icon={ListFilter} label={tr('byExactIcon')} doIt={() => byIcon(true)} />
            </>
          )}
          <div className="line" />
          <Action icon={Trash2} danger label={tr('clearCell')} doIt={() => clearCell(r, c)} />
        </Pop>
      )
    }
    if (k === 'symbol' && r && c)
      return (
        <SymbolPicker
          pos={pos}
          mark={r.marks?.[cid]}
          iconNotes={iconNotes}
          editNotes={() => show('iconNotes')}
          toneOnly={menu.toneOnly}
          close={close}
          save={(mark) => {
            edit((s) => {
              const entry = s.rows.find((x) => x.id === rid)
              entry.marks ??= {}
              if (mark) entry.marks[cid] = mark
              else delete entry.marks[cid]
            })
            close()
          }}
        />
      )
    if (k === 'picture' && r && c)
      return (
        <ResourceDialog
          photo={r.data[c.id]}
          embed={prefs.embed}
          only={menu.only}
          changed={changed}
          notify={notify}
          close={close}
          replace={(value) => setVal(r, c, value)}
        />
      )
    if (k === 'tag' && r && c)
      return (
        <TagMenu
          a={pos}
          c={c}
          values={r.data[c.id]}
          submit={(values) => {
            setVal(r, c, values)
            close()
          }}
          close={close}
        />
      )
    if (k === 'paint' && r)
      return (
        <ColorPanel
          a={pos}
          notes={notes}
          current={r.color}
          saveNotes={saveNotes}
          choose={(n) => {
            const group = new Set(batch.picked.map((p) => p.r.id))
            edit((s) => {
              for (const v of s.rows) if (v.id === rid || (menu.many && group.has(v.id))) v.color = n
            })
            close()
          }}
          close={close}
        />
      )
    if (k === 'filters')
      return (
        <Filters
          cols={cols}
          notes={notes}
          initial={conditions}
          iconNotes={iconNotes}
          start={cid}
          apply={(v) => {
            filter(v)
            close()
          }}
          close={close}
        />
      )
    if (k === 'column') return <ColumnEditor original={c} rows={rows} close={close} save={changeColumn} />
    if (k === 'header')
      return (
        <Pop pos={pos} wide={214}>
          <div className="poptitle split">
            <b className="cut">{c?.name || tr('sequence')}</b>
            <small>{c ? tr(types[c.type]) : tr('colorMark')}</small>
          </div>
          {c ? (
            <Action label={tr('editColumn')} icon={Pencil} doIt={() => show('column', null, { cid })} />
          ) : (
            <Action label={tr('editNotes')} icon={Palette} doIt={() => show('legend')} />
          )}
          <Action
            label={c ? tr('filterColumn') : tr('filterColor')}
            icon={ListFilter}
            doIt={() => show('filters', null, { cid })}
          />
          {c && (
            <>
              <Action
                label={tr('insertLeft')}
                icon={Plus}
                doIt={() => show('column', null, { insertAt: index })}
              />
              <Action
                label={tr('insertRight')}
                icon={Plus}
                doIt={() => show('column', null, { insertAt: index + 1 })}
              />
              <Action label={tr('ascending')} icon={ArrowUp} doIt={() => toggleOrder(cid, 1)} />
              <Action label={tr('descending')} icon={ArrowDown} doIt={() => toggleOrder(cid, -1)} />
              <div className="line" />
              <Action
                label={tr('columnLeft')}
                icon={ArrowLeft}
                disabled={index === 0}
                doIt={() => shift(index, index - 1)}
              />
              <Action
                label={tr('columnRight')}
                icon={ArrowRight}
                disabled={index === cols.length - 1}
                doIt={() => shift(index, index + 1)}
              />
              <div className="line" />
              <Action
                danger
                label={tr('deleteColumn')}
                icon={Trash2}
                disabled={cols.length === 1}
                doIt={() => deleteColumn(c)}
              />
            </>
          )}
        </Pop>
      )
    if (k === 'row' && r)
      return (
        <Pop pos={pos}>
          <Action icon={Copy} label={tr('copyEntry')} doIt={() => add(r)} />
          <Action icon={Palette} label={tr('setColor')} doIt={(e) => show('paint', e, { rid })} />
          <Action icon={Trash2} label={tr('deleteRow')} danger doIt={() => delRow(r, rows.indexOf(r))} />
        </Pop>
      )
    if (k === 'sort')
      return (
        <Pop pos={pos} wide={254}>
          <div className="poptitle split">
            <b>{tr('sortBy')}</b>
            <button className="minor" onClick={() => toggleOrder(null)}>
              {tr('clearSort')}
            </button>
          </div>
          {cols.map((v) => (
            <div className="split sortrow" key={v.id}>
              <span className="cut">{v.name}</span>
              <button
                title={v.name + ' · ' + tr('ascending')}
                onClick={() => toggleOrder(v.id, 1)}
                className={'icon ' + (ordering?.id === v.id && ordering.dir === 1 ? 'chosen' : '')}
              >
                <ArrowUp />
              </button>
              <button
                title={v.name + ' · ' + tr('descending')}
                onClick={() => toggleOrder(v.id, -1)}
                className={'icon ' + (ordering?.id === v.id && ordering.dir === -1 ? 'chosen' : '')}
              >
                <ArrowDown />
              </button>
            </div>
          ))}
        </Pop>
      )
    if (k === 'freeze')
      return (
        <Pop pos={pos} wide={232}>
          <div className="poptitle">{tr('freezeLeft')}</div>
          {[tr('numberOnly'), ...cols.slice(0, -1).map((v) => tr('through', v.name))].map((n, i) => (
            <Action
              key={i}
              label={n}
              checked={i === frozen}
              disabled={offset(i) >= viewport - 220}
              doIt={() => {
                edit((s) => (s.freeze = i))
                close()
              }}
            />
          ))}
          <div className="line" />
          <div className="popnote">{tr('fixedHeader')}</div>
        </Pop>
      )
    if (k === 'density')
      return (
        <Pop pos={pos} wide={190}>
          <div className="poptitle">{tr('spacing')}</div>
          <Action
            label={tr('resetHeights')}
            doIt={() => {
              edit((s) => s.rows.forEach((r) => delete r.height))
              close()
            }}
          />
          {[tr('compact'), tr('normal'), tr('loose')].map((v, i) => (
            <Action
              key={v}
              label={v}
              checked={prefs.density === i}
              doIt={() => {
                setPrefs({ ...prefs, density: i })
                close()
              }}
            />
          ))}
          <div className="line" />
          <Action
            label={tr('wrap')}
            checked={prefs.wrap}
            doIt={() => {
              setPrefs({ ...prefs, wrap: !prefs.wrap })
              close()
            }}
          />
        </Pop>
      )
  }
  const bool = cols.find((c) => c.type === 'bool')
  const done = bool ? rows.filter((r) => r.data[bool.id]).length : 0
  const number = (i) => String(i + 1).padStart(2, '0')
  function cell(r, c, j) {
    const v = r.data[c.id],
      chosen = r.id === selection?.rid && selection.cid === c.id
    const isEditing = r.id === editing?.rid && editing.cid === c.id
    const click = (e) => {
      if (isEditing || e.ctrlKey || e.shiftKey || (batch.skip.current && e.detail)) return
      choose(r, c)
      if (c.type === 'image') {
        if (v) show('picture', e, { rid: r.id, cid: c.id, only: { row: r.id, col: c.id, sheet: t.id } })
        else
          request('pick', { embed: prefs.embed })
            .then((ref) => {
              if (ref) setVal(r, c, ref)
            })
            .catch((err) => notify(err.message))
        return
      }
      if (c.type === 'article') return launchArticle(r, c)
      if (c.type === 'date') return show('date', e, { rid: r.id, cid: c.id })
      if (c.type === 'tag') show('tag', e, { rid: r.id, cid: c.id })
      if (c.type === 'bool') setVal(r, c, !v)
    }
    return (
      <td
        key={c.id}
        data-row={r.id}
        data-col={c.id}
        ref={chosen ? focusRef : null}
        className={
          'cell ' +
          c.type +
          cls(j) +
          (chosen ? ' picked' : '') +
          (batch.has(r, c) ? ' inrange' : '') +
          (isEditing ? ' editing' : '') +
          (j === 0 ? ' first' : '')
        }
        style={sticky(j)}
        onMouseDown={(e) => {
          if (!isEditing) batch.begin(e, r, c)
        }}
        onMouseEnter={(e) => batch.enter(e, r, c)}
        onDragOver={(e) => {
          if (c.type === 'image' && e.dataTransfer.types.includes('Files')) e.preventDefault()
        }}
        onDrop={async (e) => {
          const file = e.dataTransfer.files[0]
          if (!file) return
          e.preventDefault()
          e.stopPropagation()
          if (c.type !== 'image') return notify(tr('dropColumn'))
          try {
            setVal(r, c, await window.studio.paste(file))
            notify(tr('packedProject'))
          } catch (e) {
            notify(e.message)
          }
        }}
        onContextMenu={(e) => {
          if (isEditing || !canMark(c)) return
          e.preventDefault()
          e.stopPropagation()
          choose(r, c)
          show('cell', e, { rid: r.id, cid: c.id, pos: { x: e.clientX, y: e.clientY, top: e.clientY } })
        }}
        onClick={click}
        onDoubleClick={(e) =>
          c.type !== 'article' && !isEditing && !e.ctrlKey && !e.shiftKey && openEditor(r, c)
        }
        title={
          c.type === 'article' && v
            ? (v.title + '\n' + v.body.slice(0, 200)).trim()
            : c.type === 'text' && !isEditing
              ? v
              : undefined
        }
      >
        {isEditing ? (
          <Editor
            c={c}
            item={editing}
            cancel={() => start(null)}
            advance={(dx) => step(dx, 0)}
            save={(value) => {
              setVal(r, c, value)
              start(null)
            }}
            expand={(initial) =>
              prompt({
                area: true,
                value: initial,
                title: c.name,
                ok: tr('save'),
                run: (text) => {
                  setVal(r, c, text)
                  close()
                },
              })
            }
          />
        ) : (
          <div className="content">
            {c.type === 'date' ? (
              <span className="dateValue">
                <CalendarDays />
                {v || '—'}
              </span>
            ) : c.type === 'image' ? (
              <PhotoCell key={v?.key || 'empty'} value={v} />
            ) : c.type === 'bool' ? (
              <span
                className={'check ' + (v ? 'on' : '')}
                role="checkbox"
                aria-label={c.name}
                aria-checked={!!v}
              >
                {v && <Check />}
              </span>
            ) : c.type === 'tag' ? (
              <>
                {v.map((key) => (
                  <Tag key={key} c={c} value={key} />
                ))}
                {!v.length && <span className="emptyhint">{tr('choose')}</span>}
              </>
            ) : (
              <>
                {canMark(c) && (c.icons || r.marks?.[c.id]) && prefs.icons && (
                  <SymbolButton
                    mark={r.marks?.[c.id]}
                    iconNotes={iconNotes}
                    open={(e) => show('symbol', e, { rid: r.id, cid: c.id })}
                  />
                )}
                {c.type === 'article' ? (
                  <>
                    {(!prefs.icons || (!c.icons && !r.marks?.[c.id])) && <FileText className="blue" />}
                    <span className={'cut ' + (v ? 'articleName' : 'emptyhint')}>
                      {v ? v.title || tr('untitled') : tr('startArticle')}
                    </span>
                  </>
                ) : (
                  <span className={prefs.wrap && c.type === 'text' ? 'wrap' : 'cut'}>{valueText(v)}</span>
                )}
              </>
            )}
          </div>
        )}
      </td>
    )
  }
  return (
    <>
      <div className="bar">
        <button className="primary add" onClick={() => add()}>
          <Plus />
          {tr('newEntry')}
        </button>
        <div className="divider" />
        <button className={'tool ' + (conditions.length ? 'active' : '')} onClick={(e) => show('filters', e)}>
          <ListFilter />
          {tr('filter')}
          {conditions.length > 0 && <small>{conditions.length}</small>}
        </button>
        <button className={'tool ' + (ordering ? 'active' : '')} onClick={(e) => show('sort', e)}>
          <ArrowUpDown />
          {tr('sort')}
          {ordering && (ordering.dir === 1 ? <ArrowUp /> : <ArrowDown />)}
        </button>
        <button className="tool" onClick={(e) => show('freeze', e)}>
          <PanelLeft />
          {tr('freeze')}
          <ChevronDown className="mini" />
        </button>
        <button className="tool excel" onClick={(e) => show('excel', e)}>
          <FileSpreadsheet />
          Excel
          <ChevronDown className="mini" />
        </button>
        {(active || ordering) && (
          <button className="minor blue" onClick={reset}>
            {tr('clearFilters')}
          </button>
        )}
        <div className="grow" />
        <label className="search">
          <Search />
          <input
            ref={find}
            value={query}
            placeholder={tr('search')}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                search('')
                e.target.blur()
              }
            }}
          />
          {query ? (
            <button title={tr('clearSearch')} onClick={() => search('')}>
              <X />
            </button>
          ) : (
            <kbd>Ctrl F</kbd>
          )}
        </label>
        <button className="icon density" title={tr('spacing')} onClick={(e) => show('density', e)}>
          <Rows3 />
        </button>
      </div>
      <main
        className="grid"
        ref={scroll}
        style={{ '--rh': rowHeight + 'px' }}
        onScroll={() => {
          view.x = scroll.current.scrollLeft
          view.y = scroll.current.scrollTop
          virtual.measure()
          if (document.querySelector('.popup')) close()
        }}
      >
        <table style={{ width: min }}>
          <colgroup>
            <col style={{ width: seq }} />
            {cols.map((c, i) => (
              <col key={c.id} style={{ width: widths[i] }} />
            ))}
            <col style={{ width: end }} />
          </colgroup>
          <thead>
            <tr>
              <th className="seq">
                <button
                  className="addcol"
                  title={tr('addColumn')}
                  aria-label={tr('addColumn')}
                  onClick={(e) => show('column', e)}
                >
                  <Plus />
                </button>
                <button className="head" onClick={(e) => show('header', e, { cid: 'color' })}>
                  {tr('sequence')}
                  <ChevronDown />
                </button>
              </th>
              {cols.map((c, i) => {
                const I = typeIcons[c.type],
                  ordered = ordering?.id === c.id,
                  filtered = conditions.some((v) => v.id === c.id)
                return (
                  <th
                    key={c.id}
                    className={cls(i) + (ordered || filtered ? ' marking' : '')}
                    style={sticky(i)}
                  >
                    <button
                      className="head"
                      draggable
                      onDragStart={(e) => {
                        drag.current = i
                        e.dataTransfer.setData('text/plain', c.name)
                      }}
                      onDragOver={(e) => e.preventDefault()}
                      onDragEnd={() => (drag.current = null)}
                      onDrop={() => {
                        if (drag.current != null) shift(drag.current, i)
                        drag.current = null
                      }}
                      title={c.name + ' · ' + tr(types[c.type])}
                      onClick={(e) => show('header', e, { cid: c.id })}
                    >
                      <I />
                      <span className="cut">{c.name}</span>
                      {ordered ? (
                        ordering.dir === 1 ? (
                          <ArrowUp />
                        ) : (
                          <ArrowDown />
                        )
                      ) : filtered ? (
                        <ListFilter />
                      ) : (
                        <ChevronDown />
                      )}
                    </button>
                    <i
                      className="resizer"
                      title={tr('fit')}
                      onDoubleClick={() => autoWidth(c, rows, prefs, valueText, edit)}
                      onPointerDown={(e) => size(e, c, i)}
                    />
                  </th>
                )
              })}
              <th aria-hidden="true"></th>
            </tr>
          </thead>
          <tbody>
            {virtual.lines.map(({ r, i, gap, key }) => {
              if (!r)
                return (
                  <tr key={key} aria-hidden="true" className="spacer">
                    <td colSpan={cols.length + 2} style={{ height: gap }} />
                  </tr>
                )
              const color = tones[r.color]
              return (
                <tr
                  key={r.id}
                  style={{ '--rh': r.height ? r.height + 'px' : undefined }}
                  data-identity={r.id}
                  data-ordinal={i}
                  className={r.id === selection?.rid ? 'current' : ''}
                  onContextMenu={(e) => {
                    if (!editing) {
                      e.preventDefault()
                      show('row', e, { rid: r.id, pos: { x: e.clientX, y: e.clientY, top: e.clientY } })
                    }
                  }}
                >
                  <td className="seq">
                    <button
                      className="index"
                      draggable={false}
                      onPointerDown={(e) => rowDrag.start(e, i)}
                      title={(r.color < 0 ? tr('setColor') : hint(notes, r.color)) + ' · ' + tr('dragTip')}
                      onClick={(e) => {
                        if (!e.detail || !rowDrag.suppress.current) show('paint', e, { rid: r.id })
                      }}
                    >
                      <span
                        style={
                          color
                            ? {
                                '--swatch': color,
                                background: color + '27',
                                color: color,
                                borderColor: color + '47',
                              }
                            : {}
                        }
                      >
                        {number(i)}
                      </span>
                    </button>
                    <i
                      className="rowResize"
                      title={tr('resizeRow')}
                      onPointerDown={(e) => sizingRow(e, r, edit)}
                      onDoubleClick={() =>
                        edit((s) => {
                          delete s.rows.find((v) => v.id === r.id).height
                        })
                      }
                    />
                  </td>
                  {cols.map((c, j) => cell(r, c, j))}
                  <td className="last">
                    <button
                      aria-label={tr('manageRow', i + 1)}
                      className="icon"
                      onClick={(e) => show('row', e, { rid: r.id })}
                    >
                      <Ellipsis />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!visible.length && (
          <div className="empty">
            <Table2 />
            {active ? tr('noMatches') : tr('emptySheet')}
            <button className="soft" onClick={active ? reset : () => add()}>
              {active ? tr('clearFilters') : tr('firstEntry')}
            </button>
          </div>
        )}
        {visible.length > 0 && (
          <button className="tail" onClick={() => add()}>
            <Plus />
            {tr('addEntry')}
          </button>
        )}
      </main>
      <footer>
        <Table2 />
        <span>{tr('total', rows.length)}</span>
        <div className="divider" />
        <span>{tr('visible', visible.length)}</span>
        {bool && (
          <>
            <div className="divider" />
            <span className="progressTitle">{bool.name}</span>
            <div className="track">
              <i style={{ width: (rows.length ? (100 * done) / rows.length : 0) + '%' }} />
            </div>
            <span>
              <b>{done}</b> / {rows.length}
            </span>
          </>
        )}
        <div className="grow" />
        {batch.picked.length > 1 && (
          <>
            <button
              className="minor blue"
              onClick={() =>
                prompt({
                  title: tr('fillTitle', batch.picked.length),
                  area: true,
                  value: '',
                  body: tr('fillText'),
                  ok: tr('fill'),
                  run: (v) => {
                    const err = batch.write(v, true)
                    if (err) return err
                    close()
                  },
                })
              }
            >
              {tr('fillCount', batch.picked.length)}
            </button>
            <button
              className="minor"
              onClick={(e) => show('paint', e, { rid: batch.picked[0].r.id, many: true })}
            >
              <PaintBucket />
              {tr('batchColors')}
            </button>
          </>
        )}
        {batch.picked.length < 2 && selectedRow && selectedCol && (
          <span className="cursorpos">
            {tr('rowIndex', rows.indexOf(selectedRow) + 1)}　{selectedCol.name}
          </span>
        )}
        <button className="minor zoom" title={tr('zoom')} onClick={() => setPrefs({ ...prefs, zoom: 1 })}>
          {Math.round(prefs.zoom * 100)}%
        </button>
        <button className="minor" onClick={() => show('legend')}>
          <Palette />
          {tr('notes')}
        </button>
      </footer>
      {menus()}
    </>
  )
}
