// 行顺序和单格写入只复制从项目根到目标行的路径。历史存反向动作，撤销与重做共用同一逻辑。
function apply(now, op) {
  if (op.snapshot) return { next: op.snapshot, reverse: { snapshot: now } }
  if (typeof op === 'function') {
    const next = structuredClone(now)
    op(next)
    return { next, reverse: { snapshot: now } }
  }
  const groups = now.groups.slice(),
    g = groups.findIndex((i) => i.id === op.group)
  if (g < 0) return null
  const sheets = groups[g].sheets.slice(),
    i = sheets.findIndex((x) => x.id === op.sheet)
  if (i < 0) return null
  const rows = sheets[i].rows.slice()
  const { from, to, swap, id, other } = op
  if (rows[from]?.id !== id) return null
  let reverse
  if (op.kind === 'order') {
    if (rows[to]?.id !== other || to === from) return null
    if (swap) [rows[from], rows[to]] = [rows[to], rows[from]]
    else rows.splice(to, 0, rows.splice(from, 1)[0])
    reverse = { ...op, from: to, to: from, other: rows[from].id }
  } else {
    const r = rows[from]
    reverse = { ...op, value: r.data[op.column] }
    rows[from] = { ...r, data: { ...r.data, [op.column]: op.value } }
  }
  sheets[i] = { ...sheets[i], rows }
  groups[g] = { ...groups[g], sheets }
  return { next: { ...now, groups }, reverse }
}
export function reducer(s, action) {
  const { past, now, future } = s
  // 第一次命名不是一次内容编辑。保留草稿编辑历史，撤销时沿用已保存的项目名。
  if (action.initName) {
    const rename = (doc) => (doc.name === now.name ? { ...doc, name: action.initName } : doc)
    const history = (op) => (op.snapshot ? { snapshot: rename(op.snapshot) } : op)
    return { ...s, now: rename(now), past: past.map(history), future: future.map(history), delta: null }
  }
  const undo = action === 'undo',
    redo = action === 'redo'
  const op = undo ? past.at(-1) : redo ? future[0] : action
  if (!op) return s
  const r = apply(now, op)
  if (!r) return s
  return {
    past: undo
      ? past.slice(0, -1)
      : op.groupEdit && s.groupEdit === op.groupEdit
        ? past
        : [...past.slice(-99), r.reverse],
    now: r.next,
    future: undo ? [r.reverse, ...future] : redo ? future.slice(1) : [],
    groupEdit: op.groupEdit,
    delta: op.kind === 'order' || (op.kind === 'cell' && op.scalar) ? { base: now, order: op } : null,
  }
}
