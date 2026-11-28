// 课表网格布局：按作息节次把课程时间换算成卡片 top/height（px）
function toMinutes(t) {
  const [H, M] = String(t || '0:0').split(':').map(Number)
  return (H || 0) * 60 + (M || 0)
}

// rows: 展开节次行（weekday/start_time/end_time）；periods: [[start,end],...]（来自作息表）
export function gridLayout(rows, periods, rowH = 64) {
  const per = Array.isArray(periods) && periods.length ? periods : [['08:00', '08:45']]
  const startIdx = (t) => {
    const m = toMinutes(t)
    let best = 0
    for (let i = 0; i < per.length; i++) {
      if (m >= toMinutes(per[i][0])) best = i
    }
    return best
  }
  const endIdx = (t, minA) => {
    const m = toMinutes(t)
    for (let i = 0; i < per.length; i++) {
      if (m <= toMinutes(per[i][1])) return Math.max(i + 1, minA + 1)
    }
    return per.length
  }
  return rows.map(r => {
    const a = startIdx(r.start_time)
    const b = endIdx(r.end_time, a)
    return { ...r, top: a * rowH, height: (b - a) * rowH }
  })
}