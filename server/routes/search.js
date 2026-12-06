import { Router } from 'express'
import { getDb } from '../db/index.js'

const router = Router()
const LIMIT = 10

// 转义 LIKE 通配符，避免用户输入 % _ 影响匹配
function like(q) {
  return `%${q.replace(/[\\%_]/g, m => '\\' + m)}%`
}

router.get('/', (req, res) => {
  const q = String(req.query.q || '').trim()
  if (!q) return res.json([])
  const db = getDb()
  const w = like(q)
  const out = []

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
      route: '/timetable'
    })
  }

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
      route: '/todo'
    })
  }

  const diaries = db.prepare(
    `SELECT id, date, content FROM diaries
     WHERE content LIKE ? ESCAPE '\\' ORDER BY date DESC LIMIT ?`
  ).all(w, LIMIT)
  for (const d of diaries) {
    out.push({
      type: 'diary',
      id: d.id,
      title: d.date,
      subtitle: String(d.content || '').slice(0, 60),
      route: '/diary'
    })
  }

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
      route: '/collections'
    })
  }

  res.json(out)
})

export default router