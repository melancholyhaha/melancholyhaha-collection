import { Router } from 'express'
import { getDb, todayStr } from '../db/index.js'
import { computeWeekNumber, filterWeekCourses, expandCourse } from '../services/timetable.js'
import { dueInfo } from '../services/todo.js'
import { resolveNow } from '../services/time.js'

const router = Router()

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const ITEM_RE = /^(course:\d+:\d+|todo:\d+)$/

function loadSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all()
  const s = {}
  for (const r of rows) { try { s[r.key] = JSON.parse(r.value) } catch { s[r.key] = r.value } }
  return s
}

const toMin = t => { const [H, M] = String(t).split(':').map(Number); return (H || 0) * 60 + (M || 0) }

// 从 'YYYY-MM-DD HH:mm' 或 ISO 字符串里取 HH:mm（兼容 UTC 带 Z 的历史数据）
function timeOf(due) {
  const m = String(due || '').match(/(\d{2}):(\d{2})/)
  return m ? `${m[1]}:${m[2]}` : null
}

function validateDate(raw) {
  if (!raw || !DATE_RE.test(String(raw))) return null
  const d = new Date(`${raw}T00:00:00`)
  if (Number.isNaN(d.getTime())) return null
  return { date: String(raw), dateObj: d }
}

router.get('/today', (req, res) => {
  const db = getDb()
  const now = resolveNow(req)
  const today = todayStr(now)
  let date = today
  let dateObj = new Date(`${today}T00:00:00`)
  if (req.query.date !== undefined && req.query.date !== '') {
    const v = validateDate(req.query.date)
    if (!v) return res.status(400).json({ error: '日期格式应为 YYYY-MM-DD' })
    date = v.date
    dateObj = v.dateObj
  }
  const weekday = dateObj.getDay() === 0 ? 7 : dateObj.getDay()
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const isToday = date === today
  const s = loadSettings(db)

  const items = []

  // 课程：课程表 → 展开节次 → 按周次过滤 → 取当天星期
  const week = computeWeekNumber(s.semesterStart, dateObj)
  const courses = db.prepare('SELECT * FROM courses ORDER BY weekday, start_time').all()
    .flatMap(expandCourse)
    .filter(c => Number(c.weekday) === weekday)
  for (const c of filterWeekCourses(courses, week)) {
    const st = toMin(c.start_time)
    const en = toMin(c.end_time)
    const state = !isToday ? 'upcoming' : (nowMinutes >= en ? 'done' : nowMinutes >= st ? 'ongoing' : 'upcoming')
    items.push({
      key: `course:${c.id}:${c.sectionIndex}`,
      type: 'course',
      id: c.id,
      title: c.name,
      start: c.start_time,
      end: c.end_time,
      minutes: st,
      sub: [c.classroom, c.teacher].filter(Boolean).join(' · '),
      state,
      link: '/timetable'
    })
  }

  // 待办：只保留当天到期、已逾期、3 天内到期（与首页原口径一致）
  const redHours = Number(s.ddlRedHours ?? 24)
  const todos = db.prepare('SELECT * FROM todos WHERE done = 0').all()
  for (const t of todos) {
    const info = dueInfo(t.due_at, redHours, now)
    if (info.level !== 'red' && info.level !== 'orange') continue
    const hm = timeOf(t.due_at)
    items.push({
      key: `todo:${t.id}`,
      type: 'todo',
      id: t.id,
      title: t.title,
      start: hm,
      end: null,
      minutes: hm ? toMin(hm) : 24 * 60,
      sub: info.text,
      state: 'pending',
      level: info.level,
      overdue: info.overdue,
      link: '/todo'
    })
  }

  // 排序：有手动记录按 seq，未记录项追加在后；无记录按时间升序（同分钟课程优先）
  const rows = db.prepare('SELECT item_key, seq FROM agenda_order WHERE date = ? ORDER BY seq').all(date)
  const manual = rows.length > 0
  const seqMap = new Map(rows.map(r => [r.item_key, r.seq]))
  const byTime = (a, b) => a.minutes - b.minutes || (a.type === b.type ? 0 : a.type === 'course' ? -1 : 1)
  items.sort((a, b) => {
    if (manual) {
      const sa = seqMap.has(a.key) ? seqMap.get(a.key) : Number.MAX_SAFE_INTEGER
      const sb = seqMap.has(b.key) ? seqMap.get(b.key) : Number.MAX_SAFE_INTEGER
      if (sa !== sb) return sa - sb
    }
    return byTime(a, b)
  })

  res.json({ date, manual, items })
})

router.put('/order', (req, res) => {
  const b = req.body || {}
  const v = validateDate(b.date)
  if (!v) return res.status(400).json({ error: '日期格式应为 YYYY-MM-DD' })
  if (!Array.isArray(b.items) || !b.items.length) return res.status(400).json({ error: '顺序列表不能为空' })
  const keys = b.items.map(k => String(k))
  const bad = keys.find(k => !ITEM_RE.test(k))
  if (bad !== undefined) return res.status(400).json({ error: '顺序项格式不正确，仅支持 course:课程id:节次 或 todo:待办id' })
  if (new Set(keys).size !== keys.length) return res.status(400).json({ error: '顺序项不能重复' })

  const db = getDb()
  const updatedAt = new Date().toISOString()
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM agenda_order WHERE date = ?').run(v.date)
    const ins = db.prepare('INSERT INTO agenda_order(date, item_key, seq, updated_at) VALUES(?,?,?,?)')
    keys.forEach((k, i) => ins.run(v.date, k, i, updatedAt))
  })
  tx()
  res.json({ ok: true, count: keys.length })
})

router.delete('/order', (req, res) => {
  const v = validateDate(req.query.date)
  if (!v) return res.status(400).json({ error: '日期格式应为 YYYY-MM-DD' })
  getDb().prepare('DELETE FROM agenda_order WHERE date = ?').run(v.date)
  res.json({ ok: true })
})

// ---------- 日程表网格：待办位置（百分比，不吸附时间）----------
const clampNum = (n, lo, hi) => Math.min(hi, Math.max(lo, Number(n) || 0))

router.get('/layout', (req, res) => {
  const v = validateDate(String(req.query.week || '').slice(0, 10))
  if (!v) return res.status(400).json({ error: 'week 格式 YYYY-MM-DD' })
  const rows = getDb().prepare(`
    SELECT l.date, l.todo_id, l.x, l.y, t.title, t.done, t.due_at
    FROM agenda_layout l JOIN todos t ON t.id = l.todo_id
    WHERE l.date >= ? AND l.date <= date(?, '+6 day')
    ORDER BY l.date, l.id
  `).all(v.date, v.date)
  res.json(rows)
})

router.put('/layout', (req, res) => {
  const b = req.body || {}
  const v = validateDate(b.date)
  if (!v) return res.status(400).json({ error: '日期格式应为 YYYY-MM-DD' })
  const todoId = Number(b.todo_id)
  if (!Number.isInteger(todoId) || todoId <= 0) return res.status(400).json({ error: 'todo_id 必填' })
  const db = getDb()
  if (!db.prepare('SELECT id FROM todos WHERE id = ?').get(todoId)) return res.status(400).json({ error: '待办不存在' })
  db.prepare(`
    INSERT INTO agenda_layout(date, todo_id, x, y, updated_at) VALUES(?,?,?,?,?)
    ON CONFLICT(date, todo_id) DO UPDATE SET x=excluded.x, y=excluded.y, updated_at=excluded.updated_at
  `).run(v.date, todoId, clampNum(b.x, 0, 96), clampNum(b.y, 0, 96), new Date().toISOString())
  res.json({ ok: true })
})

router.delete('/layout', (req, res) => {
  const v = validateDate(req.query.date)
  const todoId = Number(req.query.todo_id)
  if (!v || !Number.isInteger(todoId) || todoId <= 0) return res.status(400).json({ error: '参数不全' })
  getDb().prepare('DELETE FROM agenda_layout WHERE date = ? AND todo_id = ?').run(v.date, todoId)
  res.json({ ok: true })
})

export default router