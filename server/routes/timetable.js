import { Router } from 'express'
import { getDb, todayStr } from '../db/index.js'
import { parseTimetableText, normalizeDraft, findConflictsFor, computeWeekNumber, filterWeekCourses, totalPeriods } from '../services/timetable.js'
import { askJson } from '../services/ai.js'

const router = Router()

function loadSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all()
  const s = {}
  for (const r of rows) { try { s[r.key] = JSON.parse(r.value) } catch { s[r.key] = r.value } }
  return s
}

function allCourses(db) {
  return db.prepare('SELECT * FROM courses ORDER BY weekday, start_time').all()
}

// 课程保存后同步注册/更新上课提醒规则
function syncCourseReminder(db, course, settings) {
  const lead = Number(settings.leadMinutes ?? 15)
  const rule = { kind: 'weekly', weekdays: [course.weekday], time: course.start_time }
  const exist = db.prepare("SELECT id FROM reminders WHERE type = 'course' AND ref_id = ?").get(course.id)
  if (exist) {
    db.prepare('UPDATE reminders SET title=?, rule=?, lead_minutes=? WHERE id=?')
      .run(`上课：${course.name}`, JSON.stringify(rule), lead, exist.id)
  } else {
    db.prepare("INSERT INTO reminders(type, title, rule, lead_minutes, ref_type, ref_id) VALUES('course', ?, ?, ?, 'course', ?)")
      .run(`上课：${course.name}`, JSON.stringify(rule), lead, course.id)
  }
}

router.get('/courses', (req, res) => {
  res.json(allCourses(getDb()))
})

router.post('/courses', (req, res) => {
  const db = getDb()
  const b = req.body || {}
  const c = normalizeDraft(b)
  const conflicts = findConflictsFor(c, allCourses(db))
  if (conflicts.length && !b.force) return res.status(409).json({ conflicts })
  const info = db.prepare(
    'INSERT INTO courses(name, classroom, teacher, weekday, start_time, end_time, week_type, week_start, week_end, color, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)'
  ).run(c.name, c.classroom, c.teacher, c.weekday, c.start_time, c.end_time, c.week_type, c.week_start, c.week_end, c.color, new Date().toISOString())
  const saved = db.prepare('SELECT * FROM courses WHERE id = ?').get(info.lastInsertRowid)
  syncCourseReminder(db, saved, loadSettings(db))
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.put('/courses/:id', (req, res) => {
  const db = getDb()
  const cur = db.prepare('SELECT * FROM courses WHERE id = ?').get(req.params.id)
  if (!cur) return res.status(404).json({ error: '课程不存在' })
  const b = req.body || {}
  const c = normalizeDraft({ ...cur, ...b, id: cur.id })
  const conflicts = findConflictsFor(c, allCourses(db))
  if (conflicts.length && !b.force) return res.status(409).json({ conflicts })
  db.prepare(
    'UPDATE courses SET name=?, classroom=?, teacher=?, weekday=?, start_time=?, end_time=?, week_type=?, week_start=?, week_end=?, color=? WHERE id=?'
  ).run(c.name, c.classroom, c.teacher, c.weekday, c.start_time, c.end_time, c.week_type, c.week_start, c.week_end, c.color, cur.id)
  const saved = db.prepare('SELECT * FROM courses WHERE id = ?').get(cur.id)
  syncCourseReminder(db, saved, loadSettings(db))
  res.json({ ok: true })
})

router.delete('/courses/:id', (req, res) => {
  const db = getDb()
  db.prepare('DELETE FROM courses WHERE id = ?').run(req.params.id)
  db.prepare("DELETE FROM reminders WHERE type = 'course' AND ref_id = ?").run(req.params.id)
  res.json({ ok: true })
})

// 文字粘贴解析：返回草稿 + 每条与库内课程的冲突标记
router.post('/parse-text', (req, res) => {
  const db = getDb()
  const drafts = parseTimetableText(req.body?.text || '')
  const courses = allCourses(db)
  res.json(drafts.map(d => ({ ...d, conflicts: findConflictsFor(d, courses) })))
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
    const courses = allCourses(db)
    res.json(arr.map(d => { const n = normalizeDraft(d); return { ...n, conflicts: findConflictsFor(n, courses) } }))
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) })
  }
})

// 草稿批量入库（前端已勾选确认）
router.post('/import-drafts', (req, res) => {
  const db = getDb()
  const drafts = req.body?.drafts || []
  const force = !!req.body?.force
  const settings = loadSettings(db)
  const insert = db.prepare(
    'INSERT INTO courses(name, classroom, teacher, weekday, start_time, end_time, week_type, week_start, week_end, color, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)'
  )
  let imported = 0
  const skipped = []
  for (const raw of drafts) {
    const c = normalizeDraft(raw)
    const conflicts = findConflictsFor(c, allCourses(db))
    if (conflicts.length && !force) { skipped.push({ draft: c, conflicts }); continue }
    const info = insert.run(c.name, c.classroom, c.teacher, c.weekday, c.start_time, c.end_time, c.week_type, c.week_start, c.week_end, c.color, new Date().toISOString())
    const saved = db.prepare('SELECT * FROM courses WHERE id = ?').get(info.lastInsertRowid)
    syncCourseReminder(db, saved, settings)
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
  const courses = allCourses(db)
  const shown = filterWeekCourses(courses, week)
  const todayWeekday = date.getDay() === 0 ? 7 : date.getDay()
  const nowMinutes = date.getHours() * 60 + date.getMinutes()
  const toMin = t => { const [H, M] = String(t).split(':').map(Number); return H * 60 + M }
  const remainingToday = shown.filter(c => Number(c.weekday) === todayWeekday && toMin(c.end_time) > nowMinutes).length
  const remainingWeek = shown.filter(c => Number(c.weekday) > todayWeekday || (Number(c.weekday) === todayWeekday && toMin(c.end_time) > nowMinutes)).length
  res.json({
    week,
    parity: week ? (week % 2 === 1 ? 'odd' : 'even') : null,
    weekday: todayWeekday,
    date: req.query.date || todayStr(date),
    courses: shown,
    stats: { remainingToday, remainingWeek, totalPeriods: totalPeriods(courses), weekCount: shown.length }
  })
})

export default router