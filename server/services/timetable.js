// 课表核心逻辑：文字解析、冲突检测、周次计算（纯函数，便于测试）

const pad = n => String(n).padStart(2, '0')

export const PERIODS = [
  ['08:00', '08:45'], ['08:55', '09:40'], ['10:00', '10:45'], ['10:55', '11:40'],
  ['14:00', '14:45'], ['14:55', '15:40'], ['15:50', '16:35'], ['16:45', '17:30'],
  ['18:00', '18:45'], ['18:55', '19:40'], ['19:50', '20:35']
]

const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

function matchWeekday(f) {
  for (let i = 0; i < 7; i++) {
    if (f.includes(WEEKDAYS[i]) || f.includes(`星期${'一二三四五六日'[i]}`)) return i + 1
    if (f === `周${'一二三四五六日天'[i]}`) return i + 1
  }
  return 0
}

function matchTimeRange(f, periods) {
  let m = f.match(/第?\s*(\d{1,2})\s*[-~至到]\s*(\d{1,2})\s*节/)
  if (m) {
    const s = periods[+m[1] - 1]
    const e = periods[+m[2] - 1]
    if (s && e) return [s[0], e[1]]
  }
  m = f.match(/(\d{1,2})[:：](\d{2})\s*[-~至到]\s*(\d{1,2})[:：](\d{2})/)
  if (m) return [`${pad(m[1])}:${m[2]}`, `${pad(m[3])}:${m[4]}`]
  m = f.match(/(\d{1,2})[:：](\d{2})\s*[-~至到]\s*(\d{1,2})[:：点]?(\d{2})?/)
  if (m) return [`${pad(m[1])}:${m[2]}`, `${pad(m[3])}:${m[4] || '00'}`]
  m = f.match(/(\d{1,2})\s*点\s*[-~至到]\s*(\d{1,2})\s*点?(\d{2})?/)
  if (m) return [`${pad(m[1])}:00`, `${pad(m[2])}:${m[3] || '00'}`]
  return null
}

function weekTypeOf(f) {
  return /单周/.test(f) ? 'odd' : /双周/.test(f) ? 'even' : 'all'
}

function matchWeeks(f) {
  let m = f.match(/第?\s*(\d{1,2})\s*[-~]\s*(\d{1,2})\s*周/)
  if (m) return [+m[1], +m[2], weekTypeOf(f)]
  m = f.match(/第?\s*(\d{1,2})\s*周/)
  if (m) return [+m[1], +m[1], weekTypeOf(f)]
  if (/单周|双周/.test(f)) return [1, 25, weekTypeOf(f)]
  return null
}

// 解析教务系统课表粘贴文字 → 课程草稿数组（periods 可传自定义作息表，缺省用默认）
// 每条带 confidence('high'|'low') 与 warnings；完全无法解析的行返回 {raw,...} 不丢弃
export function parseTimetableText(text, periods = PERIODS) {
  const per = Array.isArray(periods) && periods.length ? periods : PERIODS
  const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  const drafts = []
  for (const line of lines) {
    const fields = line.split(/[;；|｜\t]+| {2,}/).map(s => s.trim()).filter(Boolean)
    const fields2 = fields.length >= 2 ? fields : line.split(/\s+/).map(s => s.trim()).filter(Boolean)
    if (!fields2.length) { drafts.push({ raw: line, confidence: 'low', warnings: ['无法解析'] }); continue }
    const warnings = []
    const draft = { name: '', weekday: 0, startTime: '', endTime: '', weekType: 'all', weekStart: 1, weekEnd: 20, classroom: '', teacher: '', raw: line }
    const rest = []
    let timeFromWords = ''
    for (const f of fields2) {
      const wd = matchWeekday(f)
      if (wd) { draft.weekday = wd; continue }
      const tm = matchTimeRange(f, per)
      if (tm) { draft.startTime = tm[0]; draft.endTime = tm[1]; continue }
      if (/^(上午|下午|晚上)$/.test(f)) { timeFromWords = { 上午: per[0][0], 下午: '14:00', 晚上: '19:00' }[f]; continue }
      const wk = matchWeeks(f)
      if (wk) { draft.weekStart = wk[0]; draft.weekEnd = wk[1]; draft.weekType = wk[2]; continue }
      rest.push(f)
    }
    // 时间：具体时间 > 段落词兜底 > 默认节次
    if (!draft.startTime && timeFromWords) {
      draft.startTime = timeFromWords
      const slot = per.find(x => x[0] === timeFromWords)
      draft.endTime = slot ? slot[1] : timeFromWords
      warnings.push(`未识别到具体时间，已按 ${timeFromWords} 填充`)
    }
    if (!draft.startTime) { draft.startTime = per[0][0]; draft.endTime = per[0][1]; warnings.push('未识别到具体时间，已按 08:00 填充') }
    if (!draft.weekday || !rest.length) { drafts.push({ raw: line, confidence: 'low', warnings: ['无法解析'] }); continue }
    draft.name = rest[0]
    for (const f of rest.slice(1)) {
      if (!draft.classroom && !/老师|教授|讲师/.test(f) && (/(楼|室|区|栋|馆|层|操场|球场)/.test(f) || /^[A-Za-z\u4e00-\u9fa5]{1,4}-?\d{3,4}$/.test(f))) draft.classroom = f
      else if (!draft.teacher && /老师|教授|讲师/.test(f)) draft.teacher = f
    }
    if (!draft.teacher && rest.length >= 3) draft.teacher = rest[rest.length - 1]
    // 有效字段数（名称/星期/时间/教室或老师/周次）少于 3 个 → 提示人工确认
    let valid = 1
    if (draft.weekday) valid++
    if (draft.startTime) valid++
    if (draft.classroom || draft.teacher) valid++
    if (draft.weekStart !== 1 || draft.weekEnd !== 20 || draft.weekType !== 'all') valid++
    if (valid < 3) warnings.push('这行信息不完整，请人工确认')
    draft.confidence = warnings.length ? 'low' : 'high'
    draft.warnings = warnings
    drafts.push(draft)
  }
  return drafts
}

// 把一门课（含 sections JSON 列）展开为节次行——每行代表该课在某个时间段上的每周课
export function expandCourse(c) {
  let sections = null
  try { sections = c.sections ? JSON.parse(c.sections) : null } catch { sections = null }
  if (!Array.isArray(sections) || !sections.length) {
    return [{
      id: c.id, sectionIndex: 0, name: c.name, classroom: c.classroom || '', teacher: c.teacher || '', color: c.color || '#409EFF',
      weekday: Number(c.weekday) || 1, start_time: c.start_time, end_time: c.end_time,
      week_type: c.week_type || 'all', week_start: Number(c.week_start ?? 1), week_end: Number(c.week_end ?? 20)
    }]
  }
  return sections.map((s, i) => ({
    id: c.id, sectionIndex: i, name: c.name, classroom: c.classroom || '', teacher: c.teacher || '', color: c.color || '#409EFF',
    weekday: Number(s.weekday) || 1, start_time: s.start_time, end_time: s.end_time,
    week_type: s.week_type || 'all', week_start: Number(s.week_start ?? 1), week_end: Number(s.week_end ?? 20)
  }))
}

// 规范化 AI 返回或草稿 → 数据库字段（显式传入的非法值直接报错，不静默钳制、不静默兜底）
export function normalizeDraft(d) {
  const errors = []
  const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
  const rawStart = d.startTime ?? d.start_time
  const rawEnd = d.endTime ?? d.end_time
  let start_time = '08:00'
  let end_time = '09:40'
  if (rawStart !== undefined && rawStart !== null && rawStart !== '') {
    const s = String(rawStart).slice(0, 5)
    if (!TIME_RE.test(s)) errors.push('上课时间格式应为 HH:mm（24 小时制，如 08:00）')
    else start_time = s
  }
  if (rawEnd !== undefined && rawEnd !== null && rawEnd !== '') {
    const e = String(rawEnd).slice(0, 5)
    if (!TIME_RE.test(e)) errors.push('上课时间格式应为 HH:mm（24 小时制，如 08:00）')
    else end_time = e
  }
  if (start_time >= end_time) errors.push('结束时间必须晚于开始时间')
  // 周次：显式传值必须是 1-30 的整数；不传默认 1-20
  let week_start = 1
  let week_end = 20
  const rawWs = d.weekStart ?? d.week_start
  const rawWe = d.weekEnd ?? d.week_end
  if (rawWs !== undefined && rawWs !== null && rawWs !== '') {
    const w = Number(rawWs)
    if (!Number.isInteger(w) || w < 1 || w > 30) errors.push(`开始周必须是 1-30 的整数（收到 ${rawWs}）`)
    else week_start = w
  }
  if (rawWe !== undefined && rawWe !== null && rawWe !== '') {
    const w = Number(rawWe)
    if (!Number.isInteger(w) || w < 1 || w > 30) errors.push(`结束周必须是 1-30 的整数（收到 ${rawWe}）`)
    else week_end = w
  }
  if (errors.length === 0 && week_start > week_end) errors.push(`开始周 ${week_start} 晚于结束周 ${week_end}`)
  // 星期：显式传值必须是 1-7 的整数（非法报错，不静默改数）；不传默认 1（AI 导入容错）
  let weekday = 1
  const rawWd = d.weekday
  if (rawWd !== undefined && rawWd !== null && rawWd !== '') {
    const w = Number(rawWd)
    if (!Number.isInteger(w) || w < 1 || w > 7) errors.push('星期必须是 1-7')
    else weekday = w
  }
  if (errors.length) {
    const e = new Error(errors.join('；'))
    e.statusCode = 400
    throw e
  }
  const wt = d.weekType ?? d.week_type
  const weekType = ['all', 'odd', 'even'].includes(wt) ? wt : 'all'
  return {
    name: String(d.name || '未命名课程').slice(0, 60),
    classroom: String(d.classroom || '').slice(0, 40),
    teacher: String(d.teacher || '').slice(0, 30),
    weekday,
    start_time,
    end_time,
    week_type: weekType,
    week_start,
    week_end,
    color: String(d.color || '#409EFF').slice(0, 9)
  }
}

function weeksOverlap(a, b) {
  const as = Number(a.week_start ?? a.weekStart ?? 1), ae = Number(a.week_end ?? a.weekEnd ?? 20)
  const bs = Number(b.week_start ?? b.weekStart ?? 1), be = Number(b.week_end ?? b.weekEnd ?? 20)
  const overlap = Math.max(as, bs) <= Math.min(ae, be)
  const at = a.week_type ?? a.weekType ?? 'all'
  const bt = b.week_type ?? b.weekType ?? 'all'
  const parityOk = at === 'all' || bt === 'all' || at === bt
  return overlap && parityOk
}

// one 与 others 中每门课的冲突检测
export function findConflictsFor(one, others) {
  const s1 = one.start_time ?? one.startTime
  const e1 = one.end_time ?? one.endTime
  const w1 = one.weekday
  return (others || []).filter(o => {
    if (o.id === one.id) return false
    if (Number(o.weekday) !== Number(w1)) return false
    if (!weeksOverlap(one, o)) return false
    const s2 = o.start_time, e2 = o.end_time
    return s1 < e2 && s2 < e1
  }).map(o => ({
    id: o.id, name: o.name, weekday: o.weekday,
    time: `${o.start_time}-${o.end_time}`,
    weeks: `${o.week_start}-${o.week_end}周${o.week_type === 'all' ? '' : o.week_type === 'odd' ? '(单周)' : '(双周)'}`
  }))
}

// 学期第几教学周（semesterStart: 'YYYY-MM-DD'，第 1 周周一）
export function computeWeekNumber(semesterStart, date = new Date()) {
  if (!semesterStart) return null
  const s = new Date(`${semesterStart}T00:00:00`)
  if (Number.isNaN(s.getTime())) return null
  const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const d = startOfDay(date)
  const diff = Math.floor((d - startOfDay(s)) / 86400000)
  const week = Math.floor(diff / 7) + 1
  return week >= 1 ? week : null
}

// 学期总周数：开始日期 → 结束日期，按 7 天切
export function totalWeeks(semesterStart, semesterEnd) {
  if (!semesterStart || !semesterEnd) return null
  const s = new Date(`${semesterStart}T00:00:00`)
  const e = new Date(`${semesterEnd}T00:00:00`)
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return null
  return Math.max(1, Math.ceil((Math.floor((e - s) / 86400000) + 1) / 7))
}

// 过滤出第 week 周应上的课
export function filterWeekCourses(courses, week) {
  if (!week) return courses
  return courses.filter(c => {
    const ws = Number(c.week_start || 1), we = Number(c.week_end || 20)
    if (week < ws || week > we) return false
    if (c.week_type === 'odd') return week % 2 === 1
    if (c.week_type === 'even') return week % 2 === 0
    return true
  })
}

// 学期总课时：每行课 × 有效周数
export function totalPeriods(courses) {
  return courses.reduce((sum, c) => {
    const ws = Number(c.week_start || 1), we = Number(c.week_end || 20)
    let weeks = 0
    for (let w = ws; w <= we; w++) {
      if (c.week_type === 'odd' && w % 2 === 0) continue
      if (c.week_type === 'even' && w % 2 === 1) continue
      weeks++
    }
    return sum + weeks
  }, 0)
}