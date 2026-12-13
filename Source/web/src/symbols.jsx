import { tr } from '../locale.cjs'
import { useState } from 'react'
import { catalog } from './images'
import { tones } from './seed'
import { Modal, Footer, hint } from './panels'
import { Check } from 'lucide-react'
export const canMark = (c) => c.type === 'text' || c.type === 'article'
export const iconLabel = (item, notes) => tr(item[2]) + (notes?.[item[0]] ? ' · ' + notes[item[0]] : '')
// 只匹配当前表中真实存在的图标，不把文章占位图、列标题或图片算作图标。
export function matchMarks(row, cols, rule) {
  const visible = cols
    .filter((c) => canMark(c) && (!rule.scope || c.id === rule.scope))
    .map((c) => row.marks?.[c.id])
    .filter(Boolean)
  if (rule.op === 'iconHas') return visible.length > 0
  if (rule.op === 'iconMissing') return !visible.length
  const hit = (target) =>
    visible.some((mark) => mark.name === target.name && (!rule.exact || mark.color === target.color))
  if (rule.op === 'iconAll') return rule.val.every(hit)
  if (rule.op === 'iconNone') return !rule.val.some(hit)
  return rule.val.some(hit)
}
// 各图标独立指定默认颜色或色板编号，项目色板注释同时显示。
export function IconRule({ rule, cols, notes, iconNotes, update }) {
  const selected = rule.val
  const needs = !['iconHas', 'iconMissing'].includes(rule.op)
  return (
    <div className="iconRule">
      <div className="between">
        <select
          aria-label={tr('iconScope')}
          value={rule.scope || ''}
          onChange={(e) => update({ scope: e.target.value })}
        >
          <option value="">{tr('allCols')}</option>
          {cols.filter(canMark).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {needs && (
          <label className="inline">
            <input
              type="checkbox"
              checked={!!rule.exact}
              onChange={(e) => update({ exact: e.target.checked })}
            />
            {tr('matchTone')}
          </label>
        )}
      </div>
      {needs && (
        <>
          <div className="filterIcons">
            {catalog.map((item) => {
              const [name, I, , color] = item,
                chosen = selected.find((m) => m.name === name)
              return (
                <button
                  key={name}
                  type="button"
                  title={iconLabel(item, iconNotes)}
                  aria-pressed={!!chosen}
                  className={chosen ? 'chosen' : ''}
                  onClick={() =>
                    update({
                      val: chosen
                        ? selected.filter((m) => m.name !== name)
                        : [...selected, { name, color: -1 }],
                    })
                  }
                >
                  <I style={{ color: (rule.exact && tones[chosen?.color]) || color }} />
                  {chosen && <Check className="tinyCheck" />}
                </button>
              )
            })}
          </div>
          {selected.map((m) => {
            const item = catalog.find((x) => x[0] === m.name)
            return (
              item && (
                <div className="between selectedSymbol" key={m.name}>
                  <span className="cut">{iconLabel(item, iconNotes)}</span>
                  {rule.exact && (
                    <select
                      aria-label={tr('iconColor') + ' · ' + tr(item[2])}
                      value={m.color}
                      onChange={(e) =>
                        update({
                          val: selected.map((x) => (x === m ? { ...x, color: Number(e.target.value) } : x)),
                        })
                      }
                    >
                      <option value={-1}>{tr('defaultColor')}</option>
                      {tones.map((_, i) => (
                        <option key={i} value={i}>
                          {i + 1} · {hint(notes, i)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )
            )
          })}
        </>
      )}
    </div>
  )
}
// 图标含义属于当前项目，可随模板复用。
export function IconNotes({ notes, close, save }) {
  const [draft, set] = useState(notes)
  return (
    <Modal title={tr('iconNotes')} close={close} wide>
      <div className="fields">
        <span className="muted">{tr('iconHint')}</span>
        <div className="noteGrid">
          {catalog.map(([id, I, label, color]) => (
            <label key={id}>
              <I style={{ color }} />
              <span>{tr(label)}</span>
              <input
                aria-label={tr(label)}
                value={draft[id] || ''}
                placeholder={tr('noNote')}
                onChange={(e) => set({ ...draft, [id]: e.target.value })}
              />
            </label>
          ))}
        </div>
      </div>
      <Footer
        close={close}
        ok={tr('saveNotes')}
        submit={() => save(Object.fromEntries(Object.entries(draft).filter(([, v]) => v.trim())))}
      />
    </Modal>
  )
}
