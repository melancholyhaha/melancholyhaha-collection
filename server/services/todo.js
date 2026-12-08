// 待办/倒计时/习惯逻辑（纯函数，便于测试）

export function dueInfo(dueAt, redHours = 24, now = new Date()) {
  if (!dueAt) return { level: 'none', text: '', overdue: false }
  const due = new Date(String(dueAt).replace(' ', 'T'))
  if (Number.isNaN(due.getTime())) return { level: 'none', text: '', overdue: false }
  const diffMs = due - now
  const diffH = diffMs / 3600000
  let level, text, overdue = false
  if (diffMs < 0) {
    level = 'red'
    overdue = true
    const over = Math.abs(diffH)
    text = over >= 48 ? `已逾期 ${Math.floor(over / 24)} 天` : `已逾期 ${Math.floor(over)} 小时`
  } else if (diffH <= redHours) {
    level = 'red'
    text = diffH >= 48 ? `剩 ${Math.floor(diffH / 24)} 天` : `剩 ${Math.floor(diffH)} 小时${diffH < 1 ? ` ${Math.floor(diffMs / 60000)} 分` : ''}`
  } else if (diffH <= 7 * 24) {
    level = 'orange'
    text = diffH >= 48 ? `剩 ${Math.floor(diffH / 24)} 天` : `剩 ${Math.floor(diffH)} 小时`
  } else {
    level = 'normal'
    text = `剩 ${Math.floor(diffH / 24)} 天`
  }
  return { level, text, overdue }
}

// 习惯连续打卡天数：从今天（或昨天，若今天还没打）往回连续计数
export function habitStreak(dates, todayStr, yesterdayStr) {
  const set = new Set(dates)
  let cur = set.has(todayStr) ? todayStr : (set.has(yesterdayStr) ? yesterdayStr : null)
  if (!cur) return 0
  let streak = 0
  const d = new Date(`${cur}T00:00:00`)
  while (set.has(dateStr(d))) {
    streak++
    d.setDate(d.getDate() - 1)
  }
  return streak
}

// 计划频率连击：schedule = ['1','3','5']（1=周一…7=周日），空/无 = 每天都要打卡
// 语义：非计划日不算断；计划日缺勤才断
export function habitStreakScheduled(dates, schedule, todayDate = new Date()) {
  const set = new Set(dates)
  const planned = (!schedule || !schedule.length) ? null : schedule.map(Number)
  const isPlanned = d => {
    const wd = d.getDay() === 0 ? 7 : d.getDay()
    return planned ? planned.includes(wd) : true
  }
  let d = new Date(todayDate)
  if (isPlanned(d) && !set.has(dateStr(d))) d.setDate(d.getDate() - 1)  // 今天没打不算断
  let streak = 0
  for (let i = 0; i < 120; i++) {
    if (isPlanned(d)) {
      if (!set.has(dateStr(d))) break
      streak++
    }
    d.setDate(d.getDate() - 1)
  }
  return streak
}

function dateStr(d) {
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

// AA 分账：members = [{name, paid}] → 转账清单 [{from, to, amount}]
export function aaSettle(total, members) {
  const n = members.length
  if (!n) return []
  const share = Math.round((total / n) * 100) / 100
  const balances = members.map(m => ({
    name: m.name,
    diff: Math.round(((m.paid || 0) - share) * 100) / 100
  }))
  const creditors = balances.filter(b => b.diff > 0).map(b => ({ ...b }))
  const debtors = balances.filter(b => b.diff < 0).map(b => ({ ...b, diff: -b.diff }))
  const result = []
  let ci = 0, di = 0
  while (ci < creditors.length && di < debtors.length) {
    const amount = Math.min(creditors[ci].diff, debtors[di].diff)
    if (amount > 0.005) result.push({ from: debtors[di].name, to: creditors[ci].name, amount: Math.round(amount * 100) / 100 })
    creditors[ci].diff -= amount
    debtors[di].diff -= amount
    if (creditors[ci].diff <= 0.005) ci++
    if (debtors[di].diff <= 0.005) di++
  }
  return result
}