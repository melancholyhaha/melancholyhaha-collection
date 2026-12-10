import { Router } from 'express'
import { getDb, todayStr } from '../db/index.js'
import { parseTimetableText, normalizeDraft, findConflictsFor, computeWeekNumber, filterWeekCourses, totalPeriods, totalWeeks, expandCourse } from '../services/timetable.js'
import { askJson } from '../services/ai.js'

const router = Router()

function loadSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all()
  const s = {}
  for (const r of rows) { try { s[r.key] = JSON.parse(r.value) } catch { s[r.key] = r.value } }
  return s
}

function allCourseRows(db) {
  return db.prepare('SELECT * FROM courses ORDER BY id').all()
}

function expandAll(db) {
  return allCourseRows(db).flatMap(expandCourse)
}

// 输入（前端/AI/草稿）→ sections 数组：支持新格式 sections 数组，兼容旧单节字段
function normalizeCourseSections(b, cur = null) {
  if (Array.isArray(b.sections) && b.sections.length) {
    return b.sections.map(s => normalizeDraft({
      ...s,
      name: b.name ?? cur?.name,
      classroom: b.classroom ?? cur?.classroom,
      teacher: b.teacher ?? cur?.teacher,
      color: b.color ?? cur?.color
    }))
  }
  return [normalizeDraft({ ...cur, ...b })]
}

function cleanSection(s) {
  return { weekday: s.weekday, start_time: s.start_time, end_time: s.end_time, week_type: s.week_type, week_start: s.week_start, week_end: s.week_end }
}

// 课程保存后同步上课提醒规则：每个节次一条
function syncCourseReminders(db, course, settings) {
  const lead = Number(settings.leadMinutes ?? 15)
  db.prepare("DELETE FROM reminders WHERE type = 'course' AND ref_id = ?").run(course.id)
  const ins = db.prepare("INSERT INTO reminders(type, title, rule, lead_minutes, ref_type, ref_id) VALUES('course', ?, ?, ?, 'course', ?)")
  for (const s of course.sections) {
    ins.run(
      `上课：${course.name}`,
      JSON.stringify({ kind: 'weekly', weekdays: [s.weekday], time: s.start_time }),
      lead, course.id
    )
  }
}

router.get('/courses', (req, res) => {
  res.json(allCourseRows(getDb()).map(r => {
    let sections = null
    try { sections = JSON.parse(r.sections || 'null') } catch { sections = null }
    return { ...r, sections: Array.isArray(sections) ? sections : null }
  }))
})

router.post('/courses', (req, res) => {
  const db = getDb()
  const b = req.body || {}
  if (!String(b.name || '').trim()) return res.status(400).json({ error: '课程名必填' })
  let secs
  try { secs = normalizeCourseSections(b) } catch (e) { return res.status(e.statusCode || 400).json({ error: e.message }) }
  const expandedExisting = expandAll(db)
  const conflicts = []
  secs.forEach((s, sectionIndex) => {
    for (const c of findConflictsFor(s, expandedExisting)) conflicts.push({ sectionIndex, ...c })
  })
  if (conflicts.length && !b.force) return res.status(409).json({ conflicts })
  const first = secs[0]
  const info = db.prepare(
    'INSERT INTO courses(name, classroom, teacher, weekday, start_time, end_time, week_type, week_start, week_end, color, sections, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)'
  ).run(first.name, first.classroom, first.teacher, first.weekday, first.start_time, first.end_time, first.week_type, first.week_start, first.week_end, first.color, JSON.stringify(secs.map(cleanSection)), new Date().toISOString())
  const saved = db.prepare('SELECT * FROM courses WHERE id = ?').get(info.lastInsertRowid)
  syncCourseReminders(db, { id: saved.id, name: saved.name, sections: JSON.parse(saved.sections) }, loadSettings(db))
  res.json({ ok: true, id: info.lastInsertRowid, sections: JSON.parse(saved.sections) })
})

router.put('/courses/:id', (req, res) => {
  const db = getDb()
  const cur = db.prepare('SELECT * FROM courses WHERE id = ?').get(req.params.id)
  if (!cur) return res.status(404).json({ error: '课程不存在' })
  const b = req.body || {}
  let secs
  try { secs = normalizeCourseSections(b, cur) } catch (e) { return res.status(e.statusCode || 400).json({ error: e.message }) }
  const expandedExisting = expandAll(db).filter(x => x.id !== cur.id)
  const conflicts = []
  secs.forEach((s, sectionIndex) => {
    for (const c of findConflictsFor(s, expandedExisting)) conflicts.push({ sectionIndex, ...c })
  })
  if (conflicts.length && !b.force) return res.status(409).json({ conflicts })
  const first = secs[0]
  db.prepare(
    'UPDATE courses SET name=?, classroom=?, teacher=?, weekday=?, start_time=?, end_time=?, week_type=?, week_start=?, week_end=?, color=?, sections=? WHERE id=?'
  ).run(first.name, first.classroom, first.teacher, first.weekday, first.start_time, first.end_time, first.week_type, first.week_start, first.week_end, first.color, JSON.stringify(secs.map(cleanSection)), cur.id)
  const saved = db.prepare('SELECT * FROM courses WHERE id = ?').get(cur.id)
  syncCourseReminders(db, { id: saved.id, name: saved.name, sections: JSON.parse(saved.sections) }, loadSettings(db))
  res.json({ ok: true, sections: JSON.parse(saved.sections) })
})

router.delete('/courses/:id', (req, res) => {
  const db = getDb()
  db.prepare('DELETE FROM courses WHERE id = ?').run(req.params.id)
  db.prepare("DELETE FROM reminders WHERE type = 'course' AND ref_id = ?").run(req.params.id)
  res.json({ ok: true })
})

// 作息表（节次-时间映射）：供前端节次选择与网格轴使用
router.get('/periods', (req, res) => {
  const db = getDb()
  const s = loadSettings(getDb())
  const valid = (Array.isArray(s.periods) ? s.periods : [])
    .map(p => ({ start: String(p?.start || '').slice(0, 5), end: String(p?.end || '').slice(0, 5) }))
    .filter(p => /^\d{1,2}:\d{2}$/.test(p.start) && /^\d{1,2}:\d{2}$/.test(p.end))
  res.json({ periods: valid.length ? valid : [
    { start: '08:00', end: '08:45' }, { start: '08:55', end: '09:40' }, { start: '10:00', end: '10:45' }, { start: '10:55', end: '11:40' },
    { start: '14:00', end: '14:45' }, { start: '14:55', end: '15:40' }, { start: '15:50', end: '16:35' }, { start: '16:45', end: '17:30' },
    { start: '18:00', end: '18:45' }, { start: '18:55', end: '19:40' }, { start: '19:50', end: '20:35' }
  ] })
})

// 文字粘贴解析：返回草稿 + 每条与库内课程的冲突标记（解析用自定义作息表，缺省默认）
router.post('/parse-text', (req, res) => {
  const db = getDb()
  const s = loadSettings(db)
  const periods = Array.isArray(s.periods) && s.periods.length ? s.periods.map(p => [p.start, p.end]) : null
  const drafts = parseTimetableText(req.body?.text || '', periods)
  const courses = expandAll(db)
  const items = drafts.map(d => ({ ...d, conflicts: findConflictsFor(d, courses) }))
  const summary = {
    total: items.length,
    parsed: items.filter(d => d.name).length,
    lowConfidence: items.filter(d => d.confidence === 'low').length
  }
  res.json({ items, summary })
})

// 截图 AI 解析
router.post('/parse-image', async (req, res) => {
  const db = getDb()
  const image = req.body?.image
  if (!image) return res.status(400).json({ error: '缺少图片' })
  const s = loadSettings(db)
  if (!s.aiKey) return res.status(400).json({ error: 'AI key 未配置，请到设置里填写，或改用文字粘贴导入' })
  const prompt = `这是大学教务系统的课表截图。请提取出每一门课程（每周同一门课多次出现就输出多行），输出 JSON 数组，每项字段：
name(课程名), weekday(1-7，1=周一), startTime(HH:MM), endTime(HH:MM), weekType("all"或"odd"单周或"even"双周), weekStart(开始周次数字), weekEnd(结束周次数字), classroom(教室), teacher(教师)。
只输出 JSON，不要多余文字。`
  try {
    const data = await askJson(s, prompt, [image], { temperature: 0.1 })
    const arr = Array.isArray(data) ? data : (Array.isArray(data?.courses) ? data.courses : null)
    if (!arr) return res.status(422).json({ error: 'AI 未能解析出课程，请尝试文字粘贴导入', raw: null })
    const courses = expandAll(db)
    res.json(arr.map(d => { const n = normalizeDraft(d); return { ...n, conflicts: findConflictsFor(n, courses) } }))
  } catch (e) {
    res.status(e.statusCode || 502).json({ error: String(e.message || e) })
  }
})

// 作息表图片 AI 解析（设置页上传作息时间表 → 自动填充节次时间）
router.post('/parse-periods-image', async (req, res) => {
  const db = getDb()
  const image = req.body?.image
  if (!image) return res.status(400).json({ error: '缺少图片' })
  const s = loadSettings(db)
  if (!s.aiKey) return res.status(400).json({ error: 'AI key 未配置，请到设置里填写' })
  const prompt = `这是一张学校作息时间表图片。请识别每一个节次的序号与起止时间，输出 JSON 数组，每项：
{ "index": 节次序号数字(从1开始), "start": "HH:MM", "end": "HH:MM" }
按节次序号升序排列，跳过表头、星期分隔与非节次行。只输出 JSON，不要多余文字。`
  try {
    const data = await askJson(s, prompt, [image], { temperature: 0.1 })
    const arr = Array.isArray(data) ? data : (Array.isArray(data?.periods) ? data.periods : null)
    if (!arr) return res.status(422).json({ error: 'AI 未能识别作息表，请手动填写' })
    const periods = arr
      .map(x => ({ index: Number(x.index) || 0, start: String(x.start || '').slice(0, 5), end: String(x.end || '').slice(0, 5) }))
      .filter(p => p.index >= 1 && /^\d{1,2}:\d{2}$/.test(p.start) && /^\d{1,2}:\d{2}$/.test(p.end))
      .sort((a, b) => a.index - b.index)
      .map(p => ({ start: p.start, end: p.end }))
    if (!periods.length) return res.status(422).json({ error: 'AI 未能识别出有效节次，请手动填写' })
    res.json({ ok: true, periods })
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) })
  }
})

// 草稿批量入库（前端已勾选确认）：同名同教师的多行草稿合并为一门课的多个节次
router.post('/import-drafts', (req, res) => {
  const db = getDb()
  const drafts = req.body?.drafts || []
  const force = !!req.body?.force
  const settings = loadSettings(db)
  const expandedExisting = expandAll(db)
  const groups = []
  for (let i = 0; i < drafts.length; i++) {
    let sec
    try { sec = normalizeDraft(drafts[i]) } catch (e) { return res.status(e.statusCode || 400).json({ error: `第 ${i + 1} 行：${e.message}` }) }
    const key = `${sec.name}||${sec.teacher}`
    const g = groups.find(x => x.key === key)
    if (g) g.sections.push(sec)
    else groups.push({ key, name: sec.name, classroom: sec.classroom, teacher: sec.teacher, color: sec.color, sections: [sec] })
  }
  let imported = 0
  const skipped = []
  const insert = db.prepare(
    'INSERT INTO courses(name, classroom, teacher, weekday, start_time, end_time, week_type, week_start, week_end, color, sections, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)'
  )
  for (const g of groups) {
    const conflicts = []
    for (const s of g.sections) for (const c of findConflictsFor(s, expandedExisting)) conflicts.push(c)
    if (conflicts.length && !force) { skipped.push({ draft: { name: g.name, conflicts }, conflicts }); continue }
    const first = g.sections[0]
    const info = insert.run(g.name, g.classroom, g.teacher, first.weekday, first.start_time, first.end_time, first.week_type, first.week_start, first.week_end, g.color, JSON.stringify(g.sections.map(cleanSection)), new Date().toISOString())
    const saved = db.prepare('SELECT * FROM courses WHERE id = ?').get(info.lastInsertRowid)
    syncCourseReminders(db, { id: saved.id, name: saved.name, sections: JSON.parse(saved.sections) }, settings)
    imported++
  }
  res.json({ ok: true, imported, skipped })
})

// 某日期所在周视图：周次 + 过滤后课程 + 统计
router.get('/week', (req, res) => {
  const db = getDb()
  const s = loadSettings(db)
  const date = req.query.date ? new Date(String(req.query.date)) : new Date()
  const week = computeWeekNumber(s.semesterStart, date)
  const total = totalWeeks(s.semesterStart, s.semesterEnd)
  const courses = expandAll(db)
  if (total && week && week > total) {
    const todayWeekday = date.getDay() === 0 ? 7 : date.getDay()
    return res.json({
      week, total, outOfTerm: true,
      parity: week % 2 === 1 ? 'odd' : 'even',
      weekday: todayWeekday,
      date: req.query.date || todayStr(date),
      courses: [],
      stats: { remainingToday: 0, remainingWeek: 0, totalPeriods: totalPeriods(courses), weekCount: 0 }
    })
  }
  const shown = filterWeekCourses(courses, week)
  const todayWeekday = date.getDay() === 0 ? 7 : date.getDay()
  const nowMinutes = date.getHours() * 60 + date.getMinutes()
  const toMin = t => { const [H, M] = String(t).split(':').map(Number); return H * 60 + M }
  const remainingToday = shown.filter(c => Number(c.weekday) === todayWeekday && toMin(c.end_time) > nowMinutes).length
  const remainingWeek = shown.filter(c => Number(c.weekday) > todayWeekday || (Number(c.weekday) === todayWeekday && toMin(c.end_time) > nowMinutes)).length

  res.json({
    week,
    total,
    parity: week ? (week % 2 === 1 ? 'odd' : 'even') : null,
    weekday: todayWeekday,
    date: req.query.date || todayStr(date),
    courses: shown,

    stats: { remainingToday, remainingWeek, totalPeriods: totalPeriods(courses), weekCount: shown.length }
  })
})

// 日程表：课程按日覆盖（改教室 / 这次不去）
router.get('/overrides', (req, res) => {
  const db = getDb()
  const from = String(req.query.from || '').slice(0, 10)
  const to = String(req.query.to || '').slice(0, 10)
  const rows = from && to
    ? db.prepare('SELECT * FROM course_overrides WHERE date >= ? AND date <= ? ORDER BY date, section_index').all(from, to)
    : db.prepare('SELECT * FROM course_overrides ORDER BY date, section_index').all()
  res.json(rows)
})

router.put('/overrides', (req, res) => {
  const db = getDb()
  const { date, course_id, section_index = 0, kind, value = '' } = req.body || {}
  const d = String(date || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return res.status(400).json({ error: '日期格式应为 YYYY-MM-DD' })
  if (!Number.isInteger(Number(course_id)) || Number(course_id) <= 0) return res.status(400).json({ error: '课程编号必填' })
  if (!['room', 'skip'].includes(kind)) return res.status(400).json({ error: '覆盖类型应为 room 或 skip' })
  const cid = Number(course_id)
  const idx = Number(section_index) || 0
  const val = String(value || '').trim().slice(0, 40)
  if (kind === 'room' && !val) {
    db.prepare('DELETE FROM course_overrides WHERE date = ? AND course_id = ? AND section_index = ? AND kind = ?').run(d, cid, idx, 'room')
    return res.json({ ok: true })
  }
  db.prepare(`INSERT INTO course_overrides(date, course_id, section_index, kind, value) VALUES(?,?,?,?,?)
    ON CONFLICT(date, course_id, section_index, kind) DO UPDATE SET value = excluded.value`)
    .run(d, cid, idx, kind, val)
  res.json({ ok: true })
})

export default router