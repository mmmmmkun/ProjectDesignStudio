// 调整行列顺序和单格写入只复制从项目根到目标数组的路径。历史存反向动作，撤销与重做共用同一逻辑。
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
  const field = op.kind === 'columnOrder' ? 'cols' : 'rows'
  const items = sheets[i][field].slice()
  const { from, to, swap, id, other } = op
  if (items[from]?.id !== id) return null
  let reverse
  if (op.kind === 'order' || op.kind === 'columnOrder') {
    if (items[to]?.id !== other || to === from) return null
    if (swap) [items[from], items[to]] = [items[to], items[from]]
    else items.splice(to, 0, items.splice(from, 1)[0])
    reverse = { ...op, from: to, to: from, other: items[from].id }
  } else {
    const r = items[from]
    reverse = { ...op, value: r.data[op.column] }
    items[from] = { ...r, data: { ...r.data, [op.column]: op.value } }
  }
  sheets[i] = { ...sheets[i], [field]: items }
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
    // 列顺序属于表结构，使用完整保存。原生增量接口只处理行顺序和单格值。
    delta: op.kind === 'order' || (op.kind === 'cell' && op.scalar) ? { base: now, order: op } : null,
  }
}
