import { tr } from '../locale.cjs'
import { useRef, useState, useEffect } from 'react'
import { row } from './seed'
// Excel 剪贴板用制表符分列。带换行、引号或制表符的文本保留在同一格。
function parse(raw) {
  const lines = [[]]
  let field = '',
    quoted = false
  for (let i = 0; i < raw.length; i++) {
    let ch = raw[i]
    if (quoted) {
      if (ch !== '"') field += ch
      else if (raw[i + 1] === '"') {
        field += '"'
        i++
      } else quoted = false
    } else if (ch === '"' && !field) quoted = true
    else if (/[\t\r\n]/.test(ch)) {
      lines.at(-1).push(field)
      field = ''
      if (ch !== '\t') {
        if (ch === '\r' && raw[i + 1] === '\n') i++
        if (i === raw.length - 1) return lines
        lines.push([])
      }
    } else field += ch
  }
  if (quoted) throw Error(tr('quotes'))
  lines.at(-1).push(field)
  return lines
}
function quoted(v) {
  const text = String(v)
  return /["\t\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text
}
import { validDate } from '../dates.cjs'
function convert(c, v) {
  const text = v.trim()
  if (c.type === 'date') {
    if (text && !validDate(text)) throw Error(tr('badDate'))
    return text
  }
  if (c.type === 'num') {
    if (!text) return ''
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(text) || !Number.isFinite(+text))
      throw Error(tr('invalidNumber'))
    return +text
  }
  if (c.type === 'tag') {
    const a = !text ? [] : c.options.includes(text) ? [text] : text.split('、').map((s) => s.trim())
    if ((!c.multi && a.length > 1) || new Set(a).size !== a.length || a.some((x) => !c.options.includes(x)))
      throw Error(tr('unknownTag'))
    return a
  }
  if (c.type === 'bool') {
    if (!/^(是|否|yes|no|1|0|true|false)?$/i.test(text)) throw Error(tr('booleanInput'))
    return /^(是|yes|true|1)$/i.test(text)
  }
  if (c.type === 'article' && v) throw Error(tr('articlePaste'))
  if (c.type === 'image' && v) throw Error(tr('imagePaste'))
  return v
}
// 选区只包含可见行，行列定位采用稳定编号。
export function useBatch({ visible, cols, selection, select, edit, active, ordering, notify, valueText }) {
  const [range, set] = useState(new Set())
  const drag = useRef(null),
    anchor = useRef(null),
    skip = useRef(false)
  const key = (r, c) => r.id + '/' + c.id
  const here = new Set()
  const picked = []
  if (range.size)
    visible.forEach(({ r }, y) =>
      cols.forEach((c, x) => {
        if (range.has(key(r, c))) {
          here.add(key(r, c))
          picked.push({ r, c, x, y })
        }
      })
    )
  const rect = (a, b, more) => {
    const u = cols.findIndex((c) => c.id === a.cid),
      v = cols.findIndex((c) => c.id === b.cid)
    const i = visible.findIndex((x) => x.r.id === a.rid),
      j = visible.findIndex((x) => x.r.id === b.rid)
    if (i < 0 || u < 0) return new Set([b.rid + '/' + b.cid])
    const next = new Set(more)
    for (let y = Math.min(i, j); y <= Math.max(i, j); y++)
      for (let x = Math.min(u, v); x <= Math.max(u, v); x++) next.add(key(visible[y].r, cols[x]))
    return next
  }
  useEffect(() => {
    const stop = () => {
      drag.current = null
    }
    window.addEventListener('mouseup', stop)
    window.addEventListener('blur', stop)
    return () => {
      window.removeEventListener('mouseup', stop)
      window.removeEventListener('blur', stop)
    }
  }, [])
  const reset = () => {
    set(new Set())
    anchor.current = null
  }
  const begin = (e, r, c) => {
    if (e.button !== 0 || e.target.closest('textarea,input,button')) return
    const p = { rid: r.id, cid: c.id },
      id = key(r, c)
    const base = (e.shiftKey && (anchor.current || selection)) || p
    let old = e.ctrlKey ? new Set(here) : new Set()
    if (e.ctrlKey && !old.size && selection) old.add(selection.rid + '/' + selection.cid)
    const next = rect(base, p, old)
    if (e.ctrlKey && !e.shiftKey && old.has(id)) next.delete(id)
    skip.current = e.shiftKey || e.ctrlKey
    drag.current = { base, old }
    anchor.current = base
    set(next)
    if (!next.has(id)) {
      const other = [...next].at(-1)?.split('/')
      select(other ? { rid: other[0], cid: other[1] } : null)
    } else select(p)
  }
  const enter = (e, r, c) => {
    if (!drag.current || !(e.buttons & 1)) return
    skip.current = true
    const p = { rid: r.id, cid: c.id }
    set(rect(drag.current.base, p, drag.current.old))
    select(p)
  }
  function copy() {
    const xs = [...new Set(picked.map((p) => p.x))].sort((a, b) => a - b)
    return [...new Set(picked.map((p) => p.r))]
      .map((r) =>
        xs
          .map((x) => {
            const c = cols[x]
            return here.has(key(r, c)) ? quoted(valueText(r.data[c.id])) : ''
          })
          .join('\t')
      )
      .join('\r\n')
  }
  function write(raw, fill = false) {
    try {
      const matrix = fill ? [[raw]] : parse(raw)
      const extra = [],
        changes = []
      function stage(r, c, v, n) {
        try {
          const val = convert(c, v)
          if (JSON.stringify(val) !== JSON.stringify(r.data[c.id])) changes.push({ r, c, val })
        } catch (e) {
          throw Error(tr('atRow', n) + c.name + ' · ' + e.message)
        }
      }
      if (matrix.length === 1 && matrix[0].length === 1 && picked.length) {
        for (const { r, c, y } of picked) stage(r, c, matrix[0][0], y + 1)
      } else {
        const x0 = picked.length
          ? picked.reduce((min, p) => Math.min(min, p.x), cols.length)
          : cols.findIndex((c) => c.id === selection?.cid)
        const y0 = picked.length ? picked[0].y : visible.findIndex((o) => o.r.id === selection?.rid)
        if (x0 < 0 || y0 < 0) throw Error(tr('selectFirst'))
        matrix.forEach((line, i) => {
          if (x0 + line.length > cols.length) throw Error(tr('overflow'))
          const y = y0 + i
          if (y >= visible.length && (active || ordering)) throw Error(tr('appendWarn'))
          const r = visible[y]?.r || row(cols)
          if (!visible[y]) extra.push(r)
          line.forEach((v, j) => stage(r, cols[x0 + j], v, y + 1))
        })
      }
      if (changes.length || extra.length)
        edit((s) => {
          for (const r of extra) s.rows.push(r)
          const index = new Map(s.rows.map((r) => [r.id, r]))
          for (const { r, c, val } of changes) index.get(r.id).data[c.id] = val
        })
      if (changes.length > 1) notify(tr('updated', changes.length))
      return ''
    } catch (e) {
      return e.message
    }
  }
  return { begin, enter, copy, write, reset, picked, skip, has: (r, c) => here.has(key(r, c)) }
}
// 行高按条目存储；清除时恢复偏好设置中的统一行距。
export function sizingRow(e, r, edit) {
  e.preventDefault()
  e.stopPropagation()
  const tr = e.currentTarget.closest('tr'),
    y = e.clientY,
    h = tr.offsetHeight
  let next
  const move = (e) => {
    next = Math.round(Math.max(32, Math.min(500, h + e.clientY - y)))
    tr.style.setProperty('--rh', next + 'px')
  }
  window.addEventListener('pointermove', move)
  window.addEventListener(
    'pointerup',
    () => {
      window.removeEventListener('pointermove', move)
      if (next)
        edit((s) => {
          s.rows.find((v) => v.id === r.id).height = next
        })
    },
    { once: true }
  )
}
export function autoWidth(c, rows, prefs, valueText, edit) {
  const ctx = document.createElement('canvas').getContext('2d')
  ctx.font = prefs.font + 'px "Microsoft YaHei UI",sans-serif'
  let w = ctx.measureText(c.name).width + 80
  for (const r of rows) {
    const v = r.data[c.id]
    const n =
      c.type === 'image'
        ? prefs.pic + 28
        : Math.max(
            ...valueText(v)
              .split('\n')
              .slice(0, 500)
              .map((t) => ctx.measureText(t).width)
          ) +
          34 +
          (c.icons ? 26 : 0) +
          (Array.isArray(v) ? v.length * 23 : 0)
    w = Math.max(w, n)
  }
  edit((s) => {
    s.cols.find((v) => v.id === c.id).width = Math.round(Math.min(1100, Math.max(94, w)))
  })
}
