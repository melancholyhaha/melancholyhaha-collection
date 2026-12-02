// 课表网格布局：按作息节次把课程时间换算成卡片 top/height（px）
function toMinutes(t) {
  const [H, M] = String(t || '0:0').split(':').map(Number)
  return (H || 0) * 60 + (M || 0)
}

// 节次边界定位（gridLayout 与拖拽吸附共用）：
// startIdxOf：开始时间落在哪个节次（早于第一节则按第 1 节）
function startIdxOf(t, per) {
  const m = toMinutes(t)
  let best = 0
  for (let i = 0; i < per.length; i++) {
    if (m >= toMinutes(per[i][0])) best = i
  }
  return best
}
// endIdxOf：结束时间覆盖到哪一节（落在节次间隙按上一节结束归整）
function endIdxOf(t, minA, per) {
  const m = toMinutes(t)
  for (let i = 0; i < per.length; i++) {
    if (m <= toMinutes(per[i][1])) return Math.max(i + 1, minA + 1)
    if (i + 1 < per.length && m < toMinutes(per[i + 1][0])) return Math.max(i + 1, minA + 1)
  }
  return per.length
}
// 课程占用的节数（按节次边界归整，与网格显示一致）
export function periodSpan(start, end, per) {
  const a = startIdxOf(start, per)
  return Math.max(1, endIdxOf(end, a, per) - a)
}

// rows: 展开节次行（weekday/start_time/end_time）；periods: [[start,end],...]（来自作息表）
// 重叠的课程水平并排（区间图着色），返回 top/height/leftPct/widthPct
export function gridLayout(rows, periods, rowH = 64) {
  const per = Array.isArray(periods) && periods.length ? periods : [['08:00', '08:45']]
  const items = rows.map(r => {
    const a = startIdxOf(r.start_time, per)
    const b = endIdxOf(r.end_time, a, per)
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
// 拖拽移动节次：占节数保持，起止时间贴齐目标节次的作息表边界（对齐左侧栏）
export function moveSection(sections, sectionIndex, targetWeekday, targetPeriodIdx, periods) {
  const per = Array.isArray(periods) && periods.length ? periods : [['08:00', '08:45']]
  const sec = sections[sectionIndex]
  if (!sec) return sections
  const span = periodSpan(sec.start_time, sec.end_time, per)
  const a = Math.max(0, Math.min(per.length - 1, targetPeriodIdx))
  const b = Math.min(per.length - 1, a + span - 1)
  return sections.map((s, i) => i === sectionIndex
    ? { ...s, weekday: targetWeekday, start_time: per[a][0], end_time: per[b][1] }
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