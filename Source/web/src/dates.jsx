import { useState, useEffect } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { tr } from '../locale.cjs'
import { today, validDate, shiftDate, dynamic } from '../dates.cjs'

// 防止跨午夜或电脑恢复后，相对日期条件仍停在昨天。
export function useLocalDay() {
  const [day, set] = useState(today)
  useEffect(() => {
    let timer
    function refresh() {
      const d = new Date()
      set(today(d))
      clearTimeout(timer)
      timer = setTimeout(
        refresh,
        Math.min(60000, Math.max(100, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) - d + 50))
      )
    }
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  return day
}
export function DateInput({ rule, change }) {
  const { op, val, v2 } = rule
  if (dynamic.includes(op))
    return ['nextSeven', 'pastSeven'].includes(op) ? (
      <small className="muted">{tr('excludeToday')}</small>
    ) : null
  if (op === 'sameYear')
    return (
      <input
        aria-label={tr('filterValue')}
        inputMode="numeric"
        maxLength={4}
        value={val}
        placeholder="YYYY"
        onChange={(e) => change({ val: e.target.value })}
      />
    )
  const kind = op === 'sameMonth' ? 'month' : 'date'
  return (
    <div className="dateCondition">
      {val !== '@today' && (
        <input
          type={kind}
          aria-label={tr('filterValue')}
          value={val}
          onChange={(e) => change({ val: e.target.value })}
        />
      )}
      {op === 'dateRange' ? (
        <>
          <span>–</span>
          <input
            type="date"
            aria-label={tr('dateTo')}
            value={v2}
            onChange={(e) => change({ v2: e.target.value })}
          />
        </>
      ) : (
        kind === 'date' && (
          <button
            type="button"
            className="minor"
            aria-pressed={val === '@today'}
            onClick={() => change({ val: val === '@today' ? today() : '@today' })}
          >
            {val === '@today' ? tr('todayRolling') : tr('useToday')}
          </button>
        )
      )}
    </div>
  )
}
// 仅在确定、回车或主动清空时提交。打开空格只预选今天。
export function Calendar({ value, day, save, close }) {
  const [selected, set] = useState(value || day)
  const [cursor, go] = useState((value || day).slice(0, 7))
  const [year, month] = cursor.split('-').map(Number)
  const first = cursor + '-01'
  const start = (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7
  const valid = validDate(selected)
  function move(n) {
    const t = year * 12 + month - 1 + n
    if (t >= 12 && t < 120000)
      go(String(Math.floor(t / 12)).padStart(4, '0') + '-' + String((t % 12) + 1).padStart(2, '0'))
  }
  function pick(v) {
    set(v)
    if (validDate(v)) go(v.slice(0, 7))
  }
  return (
    <div className="calendar" role="dialog" aria-label={tr('date')}>
      <div className="calendarNav">
        <button className="icon" title={tr('prevMonth')} onClick={() => move(-1)}>
          <ChevronLeft />
        </button>
        <input
          type="month"
          value={cursor}
          min="0001-01"
          max="9999-12"
          aria-label={tr('monthYear')}
          onChange={(e) => {
            if (validDate(e.target.value + '-01')) go(e.target.value)
          }}
        />
        <button className="icon" title={tr('nextMonth')} onClick={() => move(1)}>
          <ChevronRight />
        </button>
      </div>
      <div className="calendarDays">
        {tr('weekdays')
          .split(' ')
          .map((d, i) => (
            <small key={i}>{d}</small>
          ))}
        {Array.from({ length: 42 }, (_, i) => {
          const iso = shiftDate(first, i - start)
          if (!validDate(iso)) return <span key={i} />
          return (
            <button
              key={iso}
              aria-label={iso}
              aria-pressed={selected === iso}
              aria-current={iso === day ? 'date' : undefined}
              className={iso.slice(0, 7) !== cursor ? 'outside' : ''}
              onClick={() => pick(iso)}
              onDoubleClick={() => save(iso)}
            >
              {Number(iso.slice(-2))}
            </button>
          )
        })}
      </div>
      <input
        className="calendarText"
        aria-label={tr('dateValue')}
        value={selected}
        maxLength={10}
        placeholder="YYYY-MM-DD"
        autoFocus
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && valid) {
            e.preventDefault()
            save(selected)
          }
        }}
        onChange={(e) => pick(e.target.value)}
      />
      {!valid && <small className="invalidDate">{tr('badDate')}</small>}
      <div className="calendarActions">
        <button className="minor" onClick={() => pick(today())}>
          {tr('dateToday')}
        </button>
        <button className="soft" onClick={() => save('')}>
          {tr('dateClear')}
        </button>
        <div className="grow" />
        <button className="soft" onClick={close}>
          {tr('cancel')}
        </button>
        <button className="primary" disabled={!valid} onClick={() => save(selected)}>
          {tr('dateOK')}
        </button>
      </div>
    </div>
  )
}
