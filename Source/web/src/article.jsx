import { useRef, useEffect, useState, useLayoutEffect } from 'react'
import {
  Bold,
  Italic,
  Strikethrough,
  List,
  ListOrdered,
  Minus,
  Search,
  ChevronDown,
  ChevronUp,
  Undo2,
  Redo2,
  FileText,
  X,
  Save,
} from 'lucide-react'
import { tr, setLanguage } from '../locale.cjs'
import { appearance } from './office'
import { request } from './images'

// 只渲染编辑器支持的文本标记。原始 HTML、链接和脚本始终是普通文本。
function inline(text) {
  return text.split(/(\*\*[^*\n]+\*\*|~~[^~\n]+~~|\*[^*\n]+\*)/g).map((s, i) => {
    if (!(i % 2)) return s
    if (s.startsWith('**')) return <strong key={i}>{s.slice(2, -2)}</strong>
    if (s.startsWith('~~')) return <del key={i}>{s.slice(2, -2)}</del>
    return <em key={i}>{s.slice(1, -1)}</em>
  })
}
// 连续列表在阅读模式合并为一组。
function Preview({ body }) {
  const blocks = []
  let type = '',
    items = []
  function end() {
    if (type) {
      const Tag = type
      blocks.push(<Tag key={blocks.length}>{items}</Tag>)
    }
    type = ''
    items = []
  }
  for (const line of body.split('\n')) {
    const list = line.match(/^(\d+\.|[-*])\s+(.*)$/)
    if (list) {
      const tag = /^\d/.test(line) ? 'ol' : 'ul'
      if (type !== tag) end()
      type = tag
      items.push(<li key={items.length}>{inline(list[2])}</li>)
      continue
    }
    end()
    const h = line.match(/^(#{1,3})\s+(.*)$/)
    const Tag = h ? 'h' + h[1].length : 'p'
    blocks.push(
      line.trim() === '---' ? (
        <hr key={blocks.length} />
      ) : (
        <Tag key={blocks.length}>{inline(h ? h[2] : line) || ' '}</Tag>
      )
    )
  }
  end()
  return <div className="prose">{blocks}</div>
}
// 子窗口维护输入状态。项目写入、撤销和延时保存均由主窗口统一管理。
export function Article({ seed }) {
  const [title, setTitle] = useState(seed.value?.title || ''),
    [body, setBody] = useState(seed.value?.body || '')
  const [reading, read] = useState(false),
    [query, find] = useState(''),
    [index, seek] = useState(-1)
  const [status, report] = useState(''),
    [busy, lock] = useState(false)
  const field = useRef(),
    search = useRef(),
    revision = useRef(0),
    delay = useRef(),
    closing = useRef(false)
  const current = useRef(),
    last = useRef(JSON.stringify({ title, body }))
  current.current = { title, body }
  const hits = []
  if (query) {
    const text = body.toLowerCase(),
      needle = query.toLowerCase()
    for (let i = text.indexOf(needle); i !== -1; i = text.indexOf(needle, i + needle.length)) hits.push(i)
  }
  // 关闭前发送最后一个输入版本。等待主窗口回执，保存失败时保留编辑器。
  async function send(action) {
    if (closing.current) return
    clearTimeout(delay.current)
    const value = current.current
    if (action === 'update' && JSON.stringify(value) === last.current) return
    if (action !== 'update') {
      closing.current = true
      lock(true)
    }
    try {
      await request('articleSend', { token: seed.token, rev: ++revision.current, action, value })
      last.current = JSON.stringify(value)
    } catch (e) {
      closing.current = false
      lock(false)
      report(e.message)
    }
  }
  useLayoutEffect(() => {
    setLanguage(seed.prefs.language)
    appearance(seed.prefs)
    window.__articleReply = (msg) => {
      if (msg.rev !== revision.current || (msg.progress && closing.current)) return
      if (!closing.current && last.current !== JSON.stringify(current.current)) return
      report(msg.error || msg.status)
      closing.current = false
      lock(false)
    }
    window.__closeArticle = () => send('close')
    request('articleReady').catch((e) => report(e.message))
    return () => clearTimeout(delay.current)
  }, [])
  useEffect(() => {
    if (JSON.stringify(current.current) === last.current) return
    report(tr('pendingSave'))
    delay.current = setTimeout(() => send('update'), 400)
    return () => clearTimeout(delay.current)
  }, [body, title])
  useEffect(() => {
    function key(e) {
      if (e.isComposing) return
      if (e.key === 'F5' || (e.ctrlKey && e.key.toLowerCase() === 'r')) e.preventDefault()
      if (e.ctrlKey && e.key.toLowerCase() === 's') {
        e.preventDefault()
        send('save')
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        search.current.focus()
        search.current.select()
      }
      if (e.ctrlKey && !reading && ['b', 'i'].includes(e.key.toLowerCase())) {
        e.preventDefault()
        format(e.key.toLowerCase() === 'b' ? '**' : '*')
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  })
  // 工具栏借助 WebView2 文本编辑历史，保留 Ctrl+Z / Ctrl+Y 的自然顺序。
  function format(op) {
    const el = field.current
    if (!el || busy) return
    el.focus()
    if (op === 'undo' || op === 'redo') {
      document.execCommand(op)
      return
    }
    const a = el.selectionStart,
      b = el.selectionEnd
    const span = body.slice(a, b)
    const wrap = ['**', '*', '~~'].includes(op)
    const from = wrap || op === '---' ? a : body.lastIndexOf('\n', a - 1) + 1
    const next = wrap
      ? op + span + op
      : op === '---'
        ? '\n---\n'
        : body
            .slice(from, b)
            .split('\n')
            .map((s, i) => (op === '1.' ? i + 1 + '.' : op) + ' ' + s.replace(/^(?:#{1,3}|-|\d+\.)\s+/, ''))
            .join('\n')
    el.setSelectionRange(from, b)
    if (!document.execCommand('insertText', false, next)) el.setRangeText(next, from, b, 'end')
    setBody(el.value)
    if (wrap) el.setSelectionRange(a + op.length, b + op.length)
  }
  // 搜索时回到编辑视图并定位到原文。
  function go(dir) {
    if (!hits.length) return
    const n = index < 0 ? (dir > 0 ? 0 : hits.length - 1) : (index + dir + hits.length) % hits.length
    seek(n)
    read(false)
    requestAnimationFrame(() => {
      const el = field.current
      if (!el) return
      el.focus()
      el.setSelectionRange(hits[n], hits[n] + query.length)
      const mirror = document.createElement('div')
      const cs = getComputedStyle(el)
      Object.assign(mirror.style, {
        position: 'fixed',
        visibility: 'hidden',
        whiteSpace: 'pre-wrap',
        overflowWrap: 'break-word',
        font: cs.font,
        lineHeight: cs.lineHeight,
        width: el.clientWidth + 'px',
        padding: cs.padding,
      })
      mirror.textContent = body.slice(0, hits[n]) + '|'
      document.body.append(mirror)
      el.scrollTop = mirror.offsetHeight - el.clientHeight / 2
      mirror.remove()
    })
  }
  const tools = [
    ['undo', Undo2, 'undo'],
    ['redo', Redo2, 'redo'],
    ['H1', null, '#'],
    ['H2', null, '##'],
    ['H3', null, '###'],
    ['bold', Bold, '**'],
    ['italic', Italic, '*'],
    ['strike', Strikethrough, '~~'],
    ['listItems', List, '-'],
    ['listNumbers', ListOrdered, '1.'],
    ['divider', Minus, '---'],
  ]
  return (
    <div className="writer">
      <div className="writerTop">
        <FileText />
        <b className="cut">
          {seed.sheet}　/　{seed.col}
        </b>
        <div className="grow" />
        <div className="segments">
          {[false, true].map((x) => (
            <button key={String(x)} aria-pressed={reading === x} onClick={() => read(x)}>
              {tr(x ? 'readMode' : 'editMode')}
            </button>
          ))}
        </div>
      </div>
      <div className="writerTools">
        <div className="formatters">
          {tools.map(([k, I, op]) => (
            <button
              className="icon"
              key={k}
              title={tr(k)}
              disabled={busy || reading}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => format(op)}
            >
              {I ? <I /> : k}
            </button>
          ))}
        </div>
        <div className="grow" />
        <div className="writerFind">
          <Search />
          <input
            ref={search}
            placeholder={tr('findArticle')}
            value={query}
            onChange={(e) => {
              find(e.target.value)
              seek(-1)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') go(e.shiftKey ? -1 : 1)
              if (e.key === 'Escape') find('')
            }}
          />
          {query && (
            <small>
              {Math.max(0, Math.min(index + 1, hits.length))}/{hits.length}
            </small>
          )}
          <button className="icon" title={tr('prevResult')} disabled={!hits.length} onClick={() => go(-1)}>
            <ChevronUp />
          </button>
          <button className="icon" title={tr('nextResult')} disabled={!hits.length} onClick={() => go(1)}>
            <ChevronDown />
          </button>
        </div>
      </div>
      <div className="writerPaper">
        <input
          className="writerTitle"
          aria-label={tr('articleTitle')}
          placeholder={tr('articleTitle')}
          value={title}
          readOnly={reading || busy}
          onChange={(e) => setTitle(e.target.value)}
        />
        <textarea
          className="writerBody"
          hidden={reading}
          ref={field}
          aria-label={tr('articleBody')}
          placeholder={tr('articleHelp')}
          value={body}
          autoFocus={!reading}
          readOnly={busy}
          onChange={(e) => {
            setBody(e.target.value)
            seek(-1)
          }}
        />
        {reading && <Preview body={body} />}
      </div>
      <div className="writerFoot">
        <span>{tr('chars', Array.from(body.replace(/\s/g, '')).length)}</span>
        <span role="status" className="cut" title={status}>
          {status}
        </span>
        <div className="grow" />
        <button disabled={busy} className="minor" onClick={() => send('close')}>
          {tr('close')}
        </button>
        <button disabled={busy} className="primary" onClick={() => send('saveClose')}>
          <Save />
          {tr('saveClose')}
        </button>
      </div>
    </div>
  )
}
