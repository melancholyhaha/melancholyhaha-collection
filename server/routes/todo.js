import { Router } from 'express'
import { getDb, todayStr } from '../db/index.js'
import { dueInfo, habitStreak, habitStreakScheduled } from '../services/todo.js'
import { resolveNow } from '../services/time.js'

const router = Router()

function loadSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all()
  const s = {}
  for (const r of rows) { try { s[r.key] = JSON.parse(r.value) } catch { s[r.key] = r.value } }
  return s
}

// ---------- 待办 ----------
router.get('/todos', (req, res) => {
  const db = getDb()
  const s = loadSettings(db)
  const redHours = Number(s.ddlRedHours ?? 24)
  const now = resolveNow(req)
  const rows = db.prepare('SELECT * FROM todos ORDER BY done, due_at IS NULL, due_at').all()
  res.json(rows.map(t => {
    const info = { ...t, ...dueInfo(t.due_at, redHours, now) }
    // 已完成记录补算「完成时相对截止的差值」：正数=逾期，负数=提前
    if (t.done && t.done_at && t.due_at) {
      const delta = (new Date(t.done_at) - new Date(String(t.due_at).replace(' ', 'T'))) / 3600000
      if (!Number.isNaN(delta)) info.deltaHours = delta
    }
    return info
  }))
})

// ---------- 完成历史 ----------
function localDay(iso) {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : todayStr(d)
}

function isValidDay(s) {
  if (!DATE_RE.test(s)) return false
  const d = new Date(`${s}T00:00:00`)
  return !Number.isNaN(d.getTime()) && todayStr(d) === s
}

router.get('/history/days', (req, res) => {
  const from = String(req.query.from || '')
  const to = String(req.query.to || '')
  if (!isValidDay(from) || !isValidDay(to)) return res.status(400).json({ error: '日期格式应为 YYYY-MM-DD' })
  if (to < from) return res.status(400).json({ error: '结束日期不能早于开始日期' })
  const span = Math.round((new Date(`${to}T00:00:00`) - new Date(`${from}T00:00:00`)) / 86400000)
  if (span > 366) return res.status(400).json({ error: '查询跨度不能超过 366 天' })
  const rows = getDb().prepare('SELECT done_at FROM todos WHERE done = 1 AND done_at IS NOT NULL').all()
  const counts = new Map()
  for (const r of rows) {
    const day = localDay(r.done_at)
    if (!day || day < from || day > to) continue
    counts.set(day, (counts.get(day) || 0) + 1)
  }
  res.json([...counts.entries()]
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)))
})

router.get('/history', (req, res) => {
  const date = String(req.query.date || '')
  if (!isValidDay(date)) return res.status(400).json({ error: '日期格式应为 YYYY-MM-DD' })
  const rows = getDb().prepare('SELECT id, title, due_at, done_at FROM todos WHERE done = 1 AND done_at IS NOT NULL ORDER BY done_at').all()
  const out = []
  for (const t of rows) {
    if (localDay(t.done_at) !== date) continue
    const doneTs = new Date(t.done_at).getTime()
    const dueTs = t.due_at ? new Date(String(t.due_at).replace(' ', 'T')).getTime() : NaN
    out.push({ id: t.id, title: t.title, done_at: t.done_at, due_at: t.due_at, late: !Number.isNaN(dueTs) && doneTs > dueTs })
  }
  res.json(out)
})

router.post('/todos', (req, res) => {
  const db = getDb()
  const { title, due_at = null, client_id } = req.body || {}
  if (!title) return res.status(400).json({ error: '标题必填' })
  // 防重复提交：client_id 幂等（同一 client_id 重复提交返回已存在记录）
  const cid = client_id ? String(client_id).slice(0, 64) : null
  if (cid) {
    const exist = db.prepare('SELECT * FROM todos WHERE client_id = ?').get(cid)
    if (exist) return res.json({ ok: true, id: exist.id, duplicated: true })
  }
  const info = db.prepare('INSERT INTO todos(title, due_at, client_id, created_at) VALUES(?,?,?,?)').run(title, due_at, cid, new Date().toISOString())
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.put('/todos/:id', (req, res) => {
  const db = getDb()
  const cur = db.prepare('SELECT * FROM todos WHERE id = ?').get(req.params.id)
  if (!cur) return res.status(404).json({ error: '待办不存在' })
  const b = req.body || {}
  const done = b.done === undefined ? cur.done : (b.done ? 1 : 0)
  db.prepare('UPDATE todos SET title=?, due_at=?, done=?, done_at=? WHERE id=?').run(
    b.title ?? cur.title,
    b.due_at === undefined ? cur.due_at : b.due_at,
    done,
    done && !cur.done ? new Date().toISOString() : (done ? cur.done_at : null),
    cur.id
  )
  res.json({ ok: true })
})

router.delete('/todos/:id', (req, res) => {
  getDb().prepare('DELETE FROM todos WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// ---------- 考试倒计时 ----------
router.get('/exams', (req, res) => {
  const db = getDb()
  const now = resolveNow(req)
  const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const rows = db.prepare('SELECT * FROM exams ORDER BY exam_date').all()
  res.json(rows.map(e => {
    const exam = new Date(`${e.exam_date}T00:00:00`)
    const days = Math.round((startOfDay(exam) - startOfDay(now)) / 86400000)
    return { ...e, days }
  }))
})

router.post('/exams', (req, res) => {
  const db = getDb()
  const { name, exam_date } = req.body || {}
  if (!name || !exam_date) return res.status(400).json({ error: '名称与日期必填' })
  const info = db.prepare('INSERT INTO exams(name, exam_date, created_at) VALUES(?,?,?)').run(name, exam_date, new Date().toISOString())
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.delete('/exams/:id', (req, res) => {
  getDb().prepare('DELETE FROM exams WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// ---------- 习惯 ----------
function daysBefore(n) {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return todayStr(d)
}

router.get('/habits', (req, res) => {
  const db = getDb()
  const today = todayStr()
  const yesterday = daysBefore(1)
  const habits = db.prepare('SELECT * FROM habits WHERE archived = 0 ORDER BY id').all()
  const checks = db.prepare('SELECT habit_id, date FROM habit_checks').all()
  const month = db.prepare("SELECT habit_id, date FROM habit_checks WHERE date >= ?").all(daysBefore(29))
  res.json(habits.map(h => {
    const dates = checks.filter(c => c.habit_id === h.id).map(c => c.date)
    let schedule = null
    try { schedule = h.schedule ? JSON.parse(h.schedule) : null } catch { schedule = null }
    return {
      ...h,
      schedule: Array.isArray(schedule) ? schedule : [],
      checkedToday: dates.includes(today),
      streak: habitStreakScheduled(dates, schedule, new Date(`${today}T00:00:00`)),
      monthDates: month.filter(m => m.habit_id === h.id).map(m => m.date)
    }
  }))
})

router.post('/habits', (req, res) => {
  const db = getDb()
  const { name, schedule = [], start_date = null, end_date = null } = req.body || {}
  if (!name) return res.status(400).json({ error: '名称必填' })
  const sched = Array.isArray(schedule) && schedule.length ? JSON.stringify(schedule.map(Number)) : null
  const sd = start_date || null
  const ed = end_date || null
  const rangeErrors = []
  if (sd && !DATE_RE.test(sd)) rangeErrors.push('日期格式应为 YYYY-MM-DD')
  if (ed && !DATE_RE.test(ed)) rangeErrors.push('日期格式应为 YYYY-MM-DD')
  if (rangeErrors.length === 0 && sd && ed && sd > ed) rangeErrors.push('开始日期不能晚于结束日期')
  if (rangeErrors.length) return res.status(400).json({ error: rangeErrors.join('；') })
  const info = db.prepare('INSERT INTO habits(name, schedule, start_date, end_date, created_at) VALUES(?,?,?,?,?)').run(name, sched, sd, ed, new Date().toISOString())
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.put('/habits/:id', (req, res) => {
  const db = getDb()
  const cur = db.prepare('SELECT * FROM habits WHERE id = ?').get(req.params.id)
  if (!cur) return res.status(404).json({ error: '习惯不存在' })
  const b = req.body || {}
  const name = b.name ?? cur.name
  const sched = b.schedule !== undefined
    ? (Array.isArray(b.schedule) && b.schedule.length ? JSON.stringify(b.schedule.map(Number)) : null)
    : cur.schedule
  const sd = b.start_date !== undefined ? (b.start_date || null) : cur.start_date
  const ed = b.end_date !== undefined ? (b.end_date || null) : cur.end_date
  const rangeErrors = []
  // 只校验显式传入的日期格式；既有值为历史脏格式时不拦截其他字段的更新
  if (b.start_date !== undefined && sd && !DATE_RE.test(sd)) rangeErrors.push('日期格式应为 YYYY-MM-DD')
  if (b.end_date !== undefined && ed && !DATE_RE.test(ed)) rangeErrors.push('日期格式应为 YYYY-MM-DD')
  if (rangeErrors.length === 0 && sd && ed && DATE_RE.test(sd) && DATE_RE.test(ed) && sd > ed) rangeErrors.push('开始日期不能晚于结束日期')
  if (rangeErrors.length) return res.status(400).json({ error: rangeErrors.join('；') })
  db.prepare('UPDATE habits SET name=?, schedule=?, start_date=?, end_date=? WHERE id=?').run(name, sched, sd, ed, cur.id)
  res.json({ ok: true })
})

router.delete('/habits/:id', (req, res) => {
  const db = getDb()
  db.prepare('DELETE FROM habits WHERE id = ?').run(req.params.id)
  db.prepare('DELETE FROM habit_checks WHERE habit_id = ?').run(req.params.id)
  res.json({ ok: true })
})

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

router.post('/habits/:id/check', (req, res) => {
  const db = getDb()
  const today = todayStr(resolveNow(req))
  // 打卡日期：body.date > query.date > 今天（支持补打卡，不允许未来、最多补 90 天）
  const raw = req.body?.date ?? req.query.date
  let date
  if (raw !== undefined && raw !== null && raw !== '') {
    const s = String(raw).slice(0, 10)
    if (!DATE_RE.test(s)) return res.status(400).json({ error: '日期格式应为 YYYY-MM-DD' })
    date = s
  } else {
    date = today
  }
  if (date > today) return res.status(400).json({ error: '不能给未来日期打卡' })
  const base = new Date(`${today}T00:00:00`)
  const minD = new Date(base.getTime() - 90 * 86400000)
  const p = n => String(n).padStart(2, '0')
  const minDate = `${minD.getFullYear()}-${p(minD.getMonth() + 1)}-${p(minD.getDate())}`
  if (date < minDate) return res.status(400).json({ error: '只能补 90 天内的打卡' })
  const exist = db.prepare('SELECT id FROM habit_checks WHERE habit_id = ? AND date = ?').get(req.params.id, date)
  if (exist) {
    db.prepare('DELETE FROM habit_checks WHERE id = ?').run(exist.id)
    return res.json({ ok: true, checked: false, date })
  }
  db.prepare('INSERT INTO habit_checks(habit_id, date) VALUES(?,?)').run(req.params.id, date)
  res.json({ ok: true, checked: true, date })
})

// ---------- 番茄钟 ----------
router.get('/pomodoros/today', (req, res) => {
  const db = getDb()
  const today = todayStr()
  const rows = db.prepare('SELECT * FROM pomodoros WHERE date = ? ORDER BY id DESC').all(today)
  res.json({ count: rows.length, totalMinutes: rows.reduce((s, r) => s + r.minutes, 0), records: rows })
})

router.post('/pomodoros', (req, res) => {
  const db = getDb()
  // 时长：显式传值必须是 1-180 的整数（非法拒绝，不静默钳制）；不传默认 25
  const rawMinutes = req.body?.minutes
  let minutes = 25
  if (rawMinutes !== undefined && rawMinutes !== null && rawMinutes !== '') {
    const m = Number(rawMinutes)
    if (!Number.isInteger(m) || m < 1 || m > 180) return res.status(400).json({ error: '番茄钟时长应在 1-180 分钟之间' })
    minutes = m
  }
  const todo_id = req.body?.todo_id || null
  const now = new Date()
  const date = req.body?.date || todayStr(now)
  const info = db.prepare('INSERT INTO pomodoros(date, minutes, todo_id, started_at, finished_at) VALUES(?,?,?,?,?)')
    .run(date, minutes, todo_id, new Date(now.getTime() - minutes * 60000).toISOString(), now.toISOString())
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.get('/pomodoros/week', (req, res) => {
  const db = getDb()
  const now = resolveNow(req)
  const p = n => String(n).padStart(2, '0')
  const monday = new Date(now)
  const day = monday.getDay() === 0 ? 7 : monday.getDay()
  monday.setDate(monday.getDate() - (day - 1))
  const start = `${monday.getFullYear()}-${p(monday.getMonth() + 1)}-${p(monday.getDate())}`
  const rows = db.prepare('SELECT date, SUM(minutes) AS minutes FROM pomodoros WHERE date >= ? GROUP BY date ORDER BY date').all(start)
  res.json(rows)
})

export default router