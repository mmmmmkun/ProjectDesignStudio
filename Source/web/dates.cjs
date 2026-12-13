// 日历日统一使用 YYYY-MM-DD。仅在读取“今天”时访问本机时钟，不在时区之间转换。
const pad = (n) => String(n).padStart(2, '0')
function today(now = new Date()) {
  return [String(now.getFullYear()).padStart(4, '0'), pad(now.getMonth() + 1), pad(now.getDate())].join('-')
}
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000'))
    return false
  const d = new Date(value + 'T00:00:00Z')
  return Number.isFinite(+d) && d.toISOString().slice(0, 10) === value
}
// UTC 在这里仅用于公历加减，避免夏令时使相邻两天相差 23 或 25 小时。
function shiftDate(iso, days) {
  const date = new Date(iso + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
const dynamic = ['dateToday', 'yesterday', 'tomorrow', 'thisWeek', 'thisMonth', 'nextSeven', 'pastSeven']
const dateOps = ['dateBefore', 'dateAfter', 'dateIs', 'dateRange', 'sameMonth', 'sameYear', ...dynamic]
function dateReady({ op, val, v2 }) {
  if (dynamic.includes(op)) return true
  if (op === 'sameMonth') return validDate(val + '-01')
  if (op === 'sameYear') return validDate(val + '-01-01')
  if (op === 'dateRange') return validDate(val) && validDate(v2) && v2 >= val
  return val === '@today' || validDate(val)
}
// 每次筛选只解析一次相对日期。周一是周首，未来和过去七天均不含今天。
function datePredicate({ op, val, v2 }, now = today()) {
  const ref = val === '@today' ? now : val
  switch (op) {
    case 'dateBefore':
      return (d) => !!d && d < ref
    case 'dateAfter':
      return (d) => !!d && d > ref
    case 'dateIs':
      return (d) => d === ref
    case 'sameYear':
    case 'sameMonth':
      return (d) => !!d && d.startsWith(val + '-')
    case 'thisMonth':
      return (d) => !!d && d.slice(0, 7) === now.slice(0, 7)
  }
  const monday = -(new Date(now + 'T00:00:00Z').getUTCDay() + 6) % 7
  const ranges = {
    dateToday: [0, 0],
    yesterday: [-1, -1],
    tomorrow: [1, 1],
    thisWeek: [monday, monday + 6],
    nextSeven: [1, 7],
    pastSeven: [-7, -1],
  }
  const [a, b] = op === 'dateRange' ? [val, v2] : ranges[op].map((days) => shiftDate(now, days))
  return (d) => !!d && d >= a && d <= b
}
// 接受文本日期和 Excel 写出的整数日期序列，拒绝虚构的 1900-02-29 及时间小数。
function excelDate(raw, numeric, epoch1904) {
  if (!raw) return ''
  if (!numeric) return validDate(raw) ? raw : null
  if (!/^\d+(?:\.0+)?$/.test(raw)) return null
  const n = Number(raw)
  if (n > 2958465 || (!epoch1904 && (n === 60 || n === 0))) return null
  const iso = epoch1904 ? shiftDate('1904-01-01', n) : shiftDate('1899-12-31', n - (n > 60 ? 1 : 0))
  return validDate(iso) ? iso : null
}
module.exports = { today, validDate, shiftDate, dateOps, dynamic, dateReady, datePredicate, excelDate }
