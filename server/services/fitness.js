// 健身逻辑（纯函数，便于测试）

// 单次训练容量：组数×次数×重量
export function setVolume(s) {
  return Math.round((Number(s.sets) || 0) * (Number(s.reps) || 0) * (Number(s.weight) || 0) * 100) / 100
}

// 按日期聚合容量
export function volumeByDate(sets) {
  const map = {}
  for (const s of sets) {
    map[s.date] = Math.round(((map[s.date] || 0) + setVolume(s)) * 100) / 100
  }
  return map
}

// 连续训练天数（有训练记录的日期）：从今天（或昨天）往回连续
export function trainingStreak(dates, todayStr, yesterdayStr) {
  const set = new Set(dates)
  let cur = set.has(todayStr) ? todayStr : (set.has(yesterdayStr) ? yesterdayStr : null)
  if (!cur) return 0
  let streak = 0
  const d = new Date(`${cur}T00:00:00`)
  while (set.has(fmt(d))) {
    streak++
    d.setDate(d.getDate() - 1)
  }
  return streak
}

function fmt(d) {
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export const PARTS = ['push', 'pull', 'legs', 'upper', 'lower', 'full', 'rest']
export const PART_NAMES = { push: '推（胸肩三头）', pull: '拉（背二头）', legs: '腿', upper: '上肢', lower: '下肢', full: '全身', rest: '休息日' }

// 重量超过历史 PR 判定：重量更大，或同重量次数更多
export function isBetterPr(newSet, oldPr) {
  if (!oldPr) return true
  if (newSet.weight > oldPr.weight) return true
  if (newSet.weight === oldPr.weight && (newSet.reps || 0) > (oldPr.reps || 0)) return true
  return false
}