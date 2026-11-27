// GPA 与学业逻辑（纯函数，便于测试）

// 4.0 制（常见换算表）
function gp40(score) {
  const s = Number(score)
  if (s >= 90) return 4.0
  if (s >= 85) return 3.7
  if (s >= 82) return 3.3
  if (s >= 78) return 3.0
  if (s >= 75) return 2.7
  if (s >= 72) return 2.3
  if (s >= 68) return 2.0
  if (s >= 64) return 1.5
  if (s >= 60) return 1.0
  return 0
}

// 5.0 制：60→1.0，每 +10 分 +1.0，100→5.0
function gp50(score) {
  const s = Number(score)
  if (s < 60) return 0
  return Math.min(5, Math.round(((s - 60) / 10 + 1) * 100) / 100)
}

export function scoreToGp(score, scale = '4.0') {
  return scale === '5.0' ? gp50(score) : gp40(score)
}

// items: [{credit, score}] → { gpa, weightedAvg, totalCredits, gpItems }
export function calcGpa(items, scale = '4.0') {
  const list = (items || []).filter(i => Number(i.credit) > 0 && i.score !== null && i.score !== undefined && i.score !== '')
  const totalCredits = list.reduce((s, i) => s + Number(i.credit), 0)
  if (!totalCredits) return { gpa: 0, weightedAvg: 0, totalCredits: 0, gpItems: [] }
  const gpItems = list.map(i => ({ ...i, gp: scoreToGp(i.score, scale) }))
  const gpa = gpItems.reduce((s, i) => s + Number(i.credit) * i.gp, 0) / totalCredits
  const weightedAvg = gpItems.reduce((s, i) => s + Number(i.credit) * Number(i.score), 0) / totalCredits
  return {
    gpa: Math.round(gpa * 1000) / 1000,
    weightedAvg: Math.round(weightedAvg * 100) / 100,
    totalCredits,
    gpItems
  }
}

export function gapToTarget(gpa, target) {
  return Math.round((Number(target || 0) - Number(gpa || 0)) * 1000) / 1000
}