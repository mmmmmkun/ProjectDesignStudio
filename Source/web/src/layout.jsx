import { useEffect, useRef, useMemo, useState, useLayoutEffect } from 'react'
import { tr } from '../locale.cjs'

// 用前缀高度定位首尾可见行。保留编辑中的单元格，避免快速滚动时卸载输入框。
function locate(offsets, y) {
  let a = 0,
    b = offsets.length - 1
  while (a < b) {
    const mid = (a + b + 1) >> 1
    if (offsets[mid] <= y) a = mid
    else b = mid - 1
  }
  return a
}
export function useRows({ scroll, visible, rowHeight, cols, prefs, editing, view }) {
  const virtual = visible.length > 120
  const [area, setArea] = useState({ y: view.y || 0, h: innerHeight })
  const [rev, update] = useState(0)
  const metrics =
    cols.map((c) => c.id + '-' + c.width).join(',') +
    JSON.stringify([prefs.density, prefs.font, prefs.wrap, prefs.pic, prefs.zoom])
  const sizes = useMemo(() => new Map(), [metrics])
  const offsets = useMemo(() => {
    const result = [0]
    for (const { r } of visible) result.push(result.at(-1) + (sizes.get(r.id) || r.height || rowHeight))
    return result
  }, [visible, rev, rowHeight, sizes])
  function measure() {
    const node = scroll.current
    if (!virtual || !node) return
    const y = node.scrollTop,
      h = node.clientHeight
    setArea((old) => (old.y === y && old.h === h ? old : { y, h }))
  }
  useLayoutEffect(() => {
    if (!virtual) return
    const observer = new ResizeObserver(measure)
    observer.observe(scroll.current)
    measure()
    return () => observer.disconnect()
  }, [virtual])
  const from = virtual ? Math.max(0, locate(offsets, area.y) - 9) : 0
  const end = virtual ? Math.min(visible.length, locate(offsets, area.y + area.h) + 10) : visible.length
  const pinned = editing ? visible.findIndex((x) => x.r.id === editing.rid) : -1
  const lines = []
  let prev = 0
  function append(a, b) {
    if (a > prev) lines.push({ gap: offsets[a] - offsets[prev], key: 'gap-' + prev })
    for (let i = a; i < b; i++) lines.push(visible[i])
    prev = b
  }
  if (pinned >= 0 && pinned < from) append(pinned, pinned + 1)
  append(from, end)
  if (pinned >= end) append(pinned, pinned + 1)
  append(visible.length, visible.length)
  // 图片和自动换行可能高于用户设置的行高。仅测量已挂载的行。
  useLayoutEffect(() => {
    if (!virtual) return
    const root = scroll.current
    const observer = new ResizeObserver((changes) => {
      let changed = false
      for (const e of changes) {
        const id = e.target.dataset.identity
        const height = e.borderBoxSize?.[0]?.blockSize || e.target.offsetHeight
        if (id && height > 0 && sizes.get(id) !== height) {
          sizes.set(id, height)
          changed = true
        }
      }
      if (changed) update((x) => x + 1)
    })
    root.querySelectorAll('tr[data-identity]').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [virtual, from, end, pinned, visible, sizes])
  function revealIndex(i) {
    if (i < 0 || !virtual) return
    const pane = scroll.current
    pane.scrollTop = Math.max(0, offsets[i] - pane.clientHeight / 2)
    measure()
  }
  return { lines, measure, revealIndex }
}
// 拖动只更新落点提示。松手时按行或列的稳定身份提交一次，菜单移动列也复用这一操作。
export function useOrderDrag({ scroll, items, column = false, locked = false, notify, patch }) {
  const stop = useRef(null)
  const suppress = useRef(false)
  useEffect(() => () => stop.current?.(), [items, locked])
  function reorder(from, to, swap = false) {
    if (from === to || !items[from] || !items[to]) return
    patch({
      kind: column ? 'columnOrder' : 'order',
      id: items[from].id,
      other: items[to].id,
      from,
      to,
      swap,
    })
  }
  function start(e, from) {
    if (e.button !== 0 || stop.current) return
    suppress.current = false
    const pane = scroll.current,
      startX = e.clientX,
      startY = e.clientY,
      pointer = e.pointerId
    let x = startX,
      y = startY,
      moved = false,
      frame,
      target,
      line,
      mode,
      tag
    const clear = () => {
      if (line) {
        delete line.dataset.drop
        if (column) line.style.removeProperty('--drop-height')
      }
      line = null
      mode = null
      target = null
      if (tag) tag.hidden = true
    }
    function hit() {
      const node = document.elementFromPoint(x, y)?.closest(column ? 'th[data-ordinal]' : 'td.seq')
      if (!node || !pane.contains(node)) {
        clear()
        return
      }
      const owner = column ? node : node.parentElement
      const i = Number(owner.dataset.ordinal)
      const box = node.getBoundingClientRect(),
        ratio = column ? (x - box.left) / box.width : (y - box.top) / box.height
      const action = ratio < 0.25 ? 'before' : ratio > 0.75 ? 'after' : 'swap'
      // 插入缝隙按原顺序编号，移去左边或上方的来源后，后续位置前移一格。
      const gap = action === 'after' ? i + 1 : i
      const to = action === 'swap' ? i : gap - (from < gap ? 1 : 0)
      if (!Number.isInteger(i) || !items[to] || to === from) {
        clear()
        return
      }
      if (line !== owner || mode !== action || target?.to !== to) {
        clear()
        line = owner
        mode = action
        line.dataset.drop = action
        if (column && action !== 'swap') {
          const height = Math.min(pane.clientHeight, node.closest('table').offsetHeight)
          line.style.setProperty('--drop-height', height + 'px')
        }
        target = { to, swap: mode === 'swap' }
        tag.textContent =
          tr(target.swap ? (column ? 'swapColumns' : 'swapRows') : 'insertHere') +
          '   ' +
          (from + 1) +
          (mode === 'swap' ? ' ↔ ' : ' → ') +
          (to + 1)
        tag.hidden = false
      }
      // 列提示放在表头上方，避免遮住目标标题和插入线。
      const left = column ? x - tag.offsetWidth / 2 : x + 22
      const top = column ? box.top - tag.offsetHeight - 6 : y - 39
      tag.style.transform =
        'translate(' +
        Math.max(8, Math.min(innerWidth - tag.offsetWidth - 8, left)) +
        'px,' +
        Math.max(38, top) +
        'px)'
    }
    function step() {
      const r = pane.getBoundingClientRect()
      if (column) {
        // 在可滚动列的两端滚动，序号及冻结列表头仍是独立的命中区域。
        const fixed = pane.querySelector('th.edge') || pane.querySelector('th.seq')
        const head = fixed.getBoundingClientRect()
        const left = head.right,
          right = r.left + pane.clientWidth
        if (y >= head.top && y < head.bottom && x >= left && x < right) {
          const dx = x < left + 36 ? x - left - 36 : x > right - 36 ? x - right + 36 : 0
          if (dx) {
            const old = pane.scrollLeft
            pane.scrollLeft += Math.sign(dx) * Math.ceil(Math.abs(dx) / 2)
            if (old !== pane.scrollLeft) hit()
          }
        }
      } else {
        const top = r.top + 40
        const dy =
          y < top + 42
            ? -Math.min(34, Math.ceil((top + 42 - y) / 2))
            : y > r.bottom - 48
              ? Math.min(34, Math.ceil((y - r.bottom + 48) / 2))
              : 0
        if (dy && x >= r.left && x <= r.right) {
          pane.scrollTop += dy
          hit()
        }
      }
      frame = requestAnimationFrame(step)
    }
    function move(ev) {
      if (ev.pointerId !== pointer) return
      x = ev.clientX
      y = ev.clientY
      if (!moved) {
        if (Math.hypot(x - startX, y - startY) < 5) return
        moved = true
        suppress.current = true
        if (locked) {
          notify(tr('clearOrder'))
          cancel()
          return
        }
        tag = document.createElement('div')
        tag.className = 'moveHint'
        tag.hidden = true
        document.body.append(tag)
        document.body.classList.add('movingItem')
        pane.setPointerCapture?.(pointer)
        frame = requestAnimationFrame(step)
      }
      hit()
    }
    function escape(ev) {
      if (ev.key === 'Escape') {
        ev.preventDefault()
        ev.stopPropagation()
        cancel()
      }
    }
    function cancel() {
      cancelAnimationFrame(frame)
      clear()
      tag?.remove()
      if (pane.hasPointerCapture?.(pointer)) pane.releasePointerCapture(pointer)
      document.body.classList.remove('movingItem')
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', finish, true)
      window.removeEventListener('pointercancel', cancel, true)
      window.removeEventListener('blur', cancel)
      window.removeEventListener('keydown', escape, true)
      stop.current = null
    }
    function finish(ev) {
      if (ev.pointerId !== pointer) return
      if (moved) {
        x = ev.clientX
        y = ev.clientY
        hit()
      }
      const op = target
      cancel()
      if (op) reorder(from, op.to, op.swap)
    }
    stop.current = cancel
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', finish, true)
    window.addEventListener('pointercancel', cancel, true)
    window.addEventListener('keydown', escape, true)
    window.addEventListener('blur', cancel)
  }
  return { start, suppress, reorder }
}
