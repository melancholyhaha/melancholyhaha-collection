import { Router } from 'express'
import { getDb } from '../db/index.js'
import { computeWeekNumber } from '../services/timetable.js'

const router = Router()
const LIMIT = 10

// 转义 LIKE 通配符，避免用户输入 % _ 影响匹配
function like(q) {
  return `%${q.replace(/[\\%_]/g, m => '\\' + m)}%`
}

router.get('/', (req, res) => {
  const q = String(req.query.q || '').trim()
  if (!q) return res.json([])
  const scope = String(req.query.scope || '').trim()
  const want = s => !scope || scope === s
  const db = getDb()
  const w = like(q)
  const out = []

  const ssRow = db.prepare("SELECT value FROM settings WHERE key = 'semesterStart'").get()
  let semesterStart = ''
  try { semesterStart = ssRow ? JSON.parse(ssRow.value) : '' } catch { semesterStart = '' }
  const curWeek = computeWeekNumber(semesterStart, new Date()) || 1

  if (want('course')) {
    const courses = db.prepare(
      `SELECT id, name, classroom, teacher FROM courses
       WHERE name LIKE ? ESCAPE '\\' OR classroom LIKE ? ESCAPE '\\' OR teacher LIKE ? ESCAPE '\\'
       ORDER BY name LIMIT ?`
    ).all(w, w, w, LIMIT)
    for (const c of courses) {
      out.push({
        type: 'course',
        id: c.id,
        title: c.name,
        subtitle: [c.classroom, c.teacher].filter(Boolean).join(' · ') || '课程',
        route: '/timetable',
        query: { courseId: c.id, week: curWeek }
      })
    }
  }

  if (want('todo')) {
    const todos = db.prepare(
      `SELECT id, title, due_at, done FROM todos
       WHERE title LIKE ? ESCAPE '\\' ORDER BY done, id DESC LIMIT ?`
    ).all(w, LIMIT)
    for (const t of todos) {
      out.push({
        type: 'todo',
        id: t.id,
        title: t.title,
        subtitle: t.done ? '已完成' : (t.due_at ? `截止 ${t.due_at}` : '待办'),
        route: '/todo',
        query: { id: t.id, done: t.done ? 1 : 0, date: String(t.due_at || '').slice(0, 10) }
      })
    }
  }

  if (want('diary')) {
    const diaries = db.prepare(
      `SELECT id, date, content FROM diaries
       WHERE content LIKE ? ESCAPE '\\' OR date LIKE ? ESCAPE '\\'
       ORDER BY date DESC LIMIT ?`
    ).all(w, w, LIMIT)
    for (const d of diaries) {
      out.push({
        type: 'diary',
        id: d.id,
        title: d.date,
        subtitle: String(d.content || '').slice(0, 60),
        route: '/diary',
        query: { date: d.date }
      })
    }
  }

  if (want('collection')) {
    const collections = db.prepare(
      `SELECT id, kind, title, subtitle, note FROM collections
       WHERE title LIKE ? ESCAPE '\\' OR subtitle LIKE ? ESCAPE '\\' OR note LIKE ? ESCAPE '\\'
       ORDER BY play_count DESC, id DESC LIMIT ?`
    ).all(w, w, w, LIMIT)
    for (const c of collections) {
      out.push({
        type: 'collection',
        id: c.id,
        title: c.title,
        subtitle: c.subtitle || c.note || '收藏',
        route: '/collections',
        query: { id: c.id }
      })
    }
  }

  if (want('finance')) {
    const exps = db.prepare(
      `SELECT id, note, category, amount, date FROM expense_records
       WHERE note LIKE ? ESCAPE '\\' OR category LIKE ? ESCAPE '\\'
       ORDER BY date DESC LIMIT ?`
    ).all(w, w, LIMIT)
    for (const e of exps) {
      out.push({
        type: 'finance',
        id: e.id,
        title: e.note || e.category || '支出',
        subtitle: `${e.category || '未分类'} · ¥${e.amount}`,
        route: '/finance',
        query: { id: e.id }
      })
    }
    const incs = db.prepare(
      `SELECT id, note, kind, amount, date FROM income_records
       WHERE note LIKE ? ESCAPE '\\' OR kind LIKE ? ESCAPE '\\'
       ORDER BY date DESC LIMIT ?`
    ).all(w, w, LIMIT)
    for (const e of incs) {
      out.push({
        type: 'finance',
        id: e.id,
        title: e.note || e.kind || '收入',
        subtitle: `${e.kind || '收入'} · ¥${e.amount}`,
        route: '/finance-income',
        query: { id: e.id }
      })
    }
  }

  if (want('diet')) {
    const foods = db.prepare(
      `SELECT id, name, calories, date FROM food_entries
       WHERE name LIKE ? ESCAPE '\\' ORDER BY date DESC LIMIT ?`
    ).all(w, LIMIT)
    for (const f of foods) {
      out.push({
        type: 'diet',
        id: f.id,
        title: f.name,
        subtitle: `${f.calories || 0} kcal · ${f.date || ''}`,
        route: '/diet',
        query: { id: f.id }
      })
    }
  }

  if (want('habit')) {
    const habits = db.prepare(
      `SELECT id, name FROM habits WHERE name LIKE ? ESCAPE '\\' ORDER BY id LIMIT ?`
    ).all(w, LIMIT)
    for (const h of habits) {
      out.push({
        type: 'habit',
        id: h.id,
        title: h.name,
        subtitle: '习惯',
        route: '/habits',
        query: { id: h.id }
      })
    }
  }

  res.json(out)
})

export default router