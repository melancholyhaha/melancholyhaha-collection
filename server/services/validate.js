const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const DT_RE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/

// new Date() 会把 2026-11-31 静默进位成 12-01，判不出错——必须逐段比对
export function isRealDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

export function isRealDateTime(s) {
  if (typeof s !== 'string' || !DT_RE.test(s)) return false
  const [d, t] = s.split(' ')
  if (!isRealDate(d)) return false
  const [hh, mm] = t.split(':').map(Number)
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59
}

export function assertDate(s, label = '日期') {
  if (s == null || s === '') return null
  if (!isRealDate(String(s))) {
    const e = new Error(`${label}应为真实存在的日期（YYYY-MM-DD），例如 2026-12-05`)
    e.statusCode = 400
    throw e
  }
  return String(s)
}

export function assertDateTime(s, label = '时间') {
  if (s == null || s === '') return null
  if (!isRealDateTime(String(s))) {
    const e = new Error(`${label}应为真实存在的时间（YYYY-MM-DD HH:mm），例如 2026-12-05 20:00`)
    e.statusCode = 400
    throw e
  }
  return String(s)
}