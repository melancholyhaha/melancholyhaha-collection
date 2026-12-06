import { Router } from 'express'
import { getDb } from '../db/index.js'
import { computeWeekNumber, filterWeekCourses, expandCourse } from '../services/timetable.js'
import { resolveNow } from '../services/time.js'

const router = Router()
const p = n => String(n).padStart(2, '0')
const dateStr = d => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }

function loadSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all()
  const s = {}
  for (const r of rows) { try { s[r.key] = JSON.parse(r.value) } catch { s[r.key] = r.value } }
  return s
}

// 某周周一（offset=0 本周，-1 上周）
function mondayOf(now, offset = 0) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const wd = d.getDay() === 0 ? 7 : d.getDay()
  d.setDate(d.getDate() - (wd - 1) + offset * 7)
  return d
}

// ISO 时间 → 本地日期 YYYY-MM-DD
function localDate(iso) {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return dateStr(d)
}

function todoStats(rows, start, end) {
  let done = 0
  let overdue = 0
  for (const t of rows) {
    const d = localDate(t.done_at)
    if (!d || d < start || d > end) continue
    done++
    if (t.due_at) {
      const due = new Date(String(t.due_at).replace(' ', 'T'))
      const doneAt = new Date(t.done_at)
      if (!Number.isNaN(due.getTime()) && !Number.isNaN(doneAt.getTime()) && doneAt > due) overdue++
    }
  }
  return { done, overdue }
}

function moodStats(rows) {
  if (!rows.length) return { avg: null, count: 0, bestDay: null }
  const sum = rows.reduce((s, x) => s + Number(x.mood || 0), 0)
  const avg = Math.round((sum / rows.length) * 10) / 10
  const best = rows.reduce((a, b) => (Number(b.mood) > Number(a.mood) ? b : a), rows[0])
  const wd = new Date(`${best.date}T00:00:00`).getDay()
  const labels = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  return { avg, count: rows.length, bestDay: labels[wd] || null }
}

// 一周复盘聚合：课程 / 待办 / 花销 / 训练 / 音乐 / 心情 / 专注
router.get('/week', (req, res) => {
  const db = getDb()
  const s = loadSettings(db)
  const now = resolveNow(req)
  const offset = Number(req.query.offset) || 0
  const monday = mondayOf(now, offset)
  const sunday = addDays(monday, 6)
  const start = dateStr(monday)
  const end = dateStr(sunday)
  const prevStart = dateStr(addDays(monday, -7))
  const prevEnd = dateStr(addDays(monday, -1))

  // 课程
  const weekNo = computeWeekNumber(s.semesterStart, monday)
  const allCourses = db.prepare('SELECT * FROM courses').all().flatMap(expandCourse)
  const inWeek = filterWeekCourses(allCourses, weekNo)
  const courseDays = new Set(inWeek.map(c => Number(c.weekday))).size

  // 待办（本周完成 / 其中逾期）
  const doneRows = db.prepare('SELECT * FROM todos WHERE done = 1 AND done_at IS NOT NULL').all()
  const cur = todoStats(doneRows, start, end)
  const prev = todoStats(doneRows, prevStart, prevEnd)

  // 花销
  const exp = db.prepare('SELECT category, SUM(amount) AS amount FROM expense_records WHERE date >= ? AND date <= ? GROUP BY category ORDER BY amount DESC').all(start, end)
  const spent = Math.round(exp.reduce((sum, x) => sum + Number(x.amount || 0), 0) * 100) / 100
  const top = exp[0] || null

  // 训练
  const wsets = db.prepare('SELECT date, sets FROM workout_sets WHERE date >= ? AND date <= ?').all(start, end)
  const sessions = new Set(wsets.map(x => x.date)).size
  const totalSets = wsets.reduce((sum, x) => sum + Number(x.sets || 0), 0)

  // 专注
  const pomo = db.prepare('SELECT date, minutes FROM pomodoros WHERE date >= ? AND date <= ?').all(start, end)
  const pomoMinutes = pomo.reduce((sum, x) => sum + Number(x.minutes || 0), 0)

  // 心情
  const moods = db.prepare('SELECT date, mood FROM diaries WHERE date >= ? AND date <= ? AND mood IS NOT NULL').all(start, end)

  // 最常回听
  const topMusic = db.prepare('SELECT id, kind, title, subtitle, play_count, last_active FROM collections WHERE play_count > 0 ORDER BY play_count DESC, last_active DESC LIMIT 1').get() || null

  res.json({
    week: { number: weekNo, start, end, offset },
    courses: { count: inWeek.length, days: courseDays, names: [...new Set(inWeek.map(c => c.name))].slice(0, 5) },
    todos: { done: cur.done, overdue: cur.overdue, deltaOverdue: cur.overdue - prev.overdue },
    money: { spent, topCategory: top?.category || null, topAmount: top ? Math.round(Number(top.amount) * 100) / 100 : 0 },
    workouts: { sessions, sets: totalSets },
    pomodoro: { minutes: pomoMinutes, sessions: pomo.length },
    music: topMusic,
    mood: moodStats(moods)
  })
})

export default router