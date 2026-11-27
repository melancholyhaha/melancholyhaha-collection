// 财务逻辑（纯函数，便于测试）

export const CATEGORIES = ['吃饭', '交通', '日用', '社交', '学习', '游戏']
export const INCOME_KINDS = ['兼职', '奖学金', '家里打钱']

// 预算预警分级：已花比例 >=90% 红（剩10%）、>=80% 橙（剩20%）
export function budgetLevel(spent, limit) {
  if (!limit || limit <= 0) return 'none'
  const ratio = spent / limit
  if (ratio >= 0.9) return 'red'
  if (ratio >= 0.8) return 'orange'
  return 'normal'
}

export function byCategory(records) {
  const map = {}
  for (const r of records) {
    if (r.kind !== undefined || r.category === undefined) continue
    map[r.category] = Math.round(((map[r.category] || 0) + r.amount) * 100) / 100
  }
  return Object.entries(map).map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount)
}

export function monthOf(dateStr) {
  return String(dateStr || '').slice(0, 7)
}

export function topExpenses(records, n = 5) {
  return [...records].sort((a, b) => b.amount - a.amount).slice(0, n)
}

// 订阅下次扣费倒计时天数
export function daysUntil(dateStr, today = new Date()) {
  if (!dateStr) return null
  const d = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(d.getTime())) return null
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((d - t) / 86400000)
}