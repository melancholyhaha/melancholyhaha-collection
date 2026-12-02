// 课表网格布局：按作息节次把课程时间换算成卡片 top/height（px）
function toMinutes(t) {
  const [H, M] = String(t || '0:0').split(':').map(Number)
  return (H || 0) * 60 + (M || 0)
}

// rows: 展开节次行（weekday/start_time/end_time）；periods: [[start,end],...]（来自作息表）
// 重叠的课程水平并排（区间图着色），返回 top/height/leftPct/widthPct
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
      if (i + 1 < per.length && m < toMinutes(per[i + 1][0])) return Math.max(i + 1, minA + 1)
    }
    return per.length
  }
  const items = rows.map(r => {
    const a = startIdx(r.start_time)
    const b = endIdx(r.end_time, a)
    return { ...r, _a: a, _b: b, _col: -1, _cols: 1 }
  })
  // 按开始时间排序后贪心分配列（只考虑已分配的卡片），回溯扩同重叠组的列数
  items.sort((x, y) => x._a - y._a || x._b - y._b)
  for (const it of items) {
    const overlapping = items.filter(o => o !== it && o._col >= 0 && o._b > it._a && o._a < it._b)
    let col = 0
    while (overlapping.some(o => o._col === col)) col++
    it._col = col
    it._cols = Math.max(col + 1, ...overlapping.map(o => o._cols), 1)
    for (const o of overlapping) {
      if (o._cols < it._cols) o._cols = it._cols
    }
  }
  return items.map(it => ({
    ...it,
    top: it._a * rowH,
    height: (it._b - it._a) * rowH,
    leftPct: (it._col * 100) / it._cols,
    widthPct: 100 / it._cols
  }))
}
// 拖拽移动节次：时长保持，起始时间对齐目标节次的开始
export function moveSection(sections, sectionIndex, targetWeekday, targetPeriodIdx, periods) {
  const per = Array.isArray(periods) && periods.length ? periods : [['08:00', '08:45']]
  const sec = sections[sectionIndex]
  if (!sec) return sections
  const durationMin = toMinutes(sec.end_time) - toMinutes(sec.start_time)
  const newStart = toMinutes(per[targetPeriodIdx]?.[0] || per[0][0])
  const newEnd = newStart + Math.max(5, durationMin)
  const fmt = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
  return sections.map((s, i) => i === sectionIndex
    ? { ...s, weekday: targetWeekday, start_time: fmt(newStart), end_time: fmt(newEnd) }
    : s)
}
// hex 颜色 → rgba（课表卡片淡色底用）
export function hexToRgba(hex, a) {
  let m = String(hex || '#409EFF').replace('#', '').trim()
  if (m.length === 3) m = m.split('').map(x => x + x).join('')
  const n = parseInt(m, 16)
  if (Number.isNaN(n)) return `rgba(64, 158, 255, ${a})`
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}