import { Router } from 'express'
import { resolveNow } from '../services/time.js'
import { getDb, todayStr } from '../db/index.js'

const router = Router()

// 当天日记（一条，upsert）
router.get('/today', (req, res) => {
  const db = getDb()
  const now = resolveNow(req)
  const row = db.prepare('SELECT * FROM diaries WHERE date = ?').get(todayStr(now))
  res.json({ diary: row || null })
})

router.post('/', (req, res) => {
  const db = getDb()
  const { content = '', mood = 4, date } = req.body || {}
  if (!req.body || !Object.keys(req.body).length) return res.status(400).json({ error: '日记内容必填' })
  const m = Number(mood)
  if (!Number.isInteger(m) || m < 1 || m > 7) return res.status(400).json({ error: '心情只能是 1-7' })
  if (String(content).length > 5000) return res.status(400).json({ error: '日记内容不能超过 5000 字' })
  const d = date || todayStr()
  db.prepare(`INSERT INTO diaries(date, content, mood, created_at) VALUES(?,?,?,?)
    ON CONFLICT(date) DO UPDATE SET content=excluded.content, mood=excluded.mood`)
    .run(d, content, m, new Date().toISOString())
  res.json({ ok: true, date: d })
})

// 只改当天心情，不碰正文（首页心情贴纸用）
router.patch('/mood', (req, res) => {
  const db = getDb()
  const { mood, date } = req.body || {}
  const m = Number(mood)
  if (!Number.isInteger(m) || m < 1 || m > 7) return res.status(400).json({ error: '心情只能是 1-7' })
  const now = resolveNow(req)
  const d = date || todayStr(now)
  const exist = db.prepare('SELECT id FROM diaries WHERE date = ?').get(d)
  if (exist) db.prepare('UPDATE diaries SET mood = ? WHERE date = ?').run(m, d)
  else db.prepare('INSERT INTO diaries(date, content, mood, created_at) VALUES(?,?,?,?)').run(d, '', m, new Date().toISOString())
  res.json({ ok: true, date: d, mood: m })
})

router.delete('/:id', (req, res) => {
  const db = getDb()
  const id = Number(req.params.id)
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: '无效的日记 id' })
  const r = db.prepare('DELETE FROM diaries WHERE id = ?').run(id)
  if (r.changes === 0) return res.status(404).json({ error: '日记不存在' })
  res.json({ ok: true, id })
})

router.get('/list', (req, res) => {
  const db = getDb()
  const limit = Math.min(100, Number(req.query.limit) || 30)
  res.json(db.prepare('SELECT * FROM diaries ORDER BY date DESC LIMIT ?').all(limit))
})

// 近 30 天情绪曲线
router.get('/mood-curve', (req, res) => {
  const db = getDb()
  const now = resolveNow(req)
  const p = n => String(n).padStart(2, '0')
  const days = []
  for (let i = 29; i >= 0; i--) {
    const d = new Date(now); d.setDate(d.getDate() - i)
    days.push(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`)
  }
  const rows = db.prepare('SELECT date, mood FROM diaries WHERE date >= ? ORDER BY date').all(days[0])
  const map = Object.fromEntries(rows.map(r => [r.date, r.mood]))
  res.json(days.map(d => ({ date: d, mood: map[d] ?? null })))
})

// 去年的今天
router.get('/last-year', (req, res) => {
  const db = getDb()
  const now = resolveNow(req)
  const p = n => String(n).padStart(2, '0')
  const today = todayStr(now)
  const ly = `${now.getFullYear() - 1}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
  const row = db.prepare('SELECT * FROM diaries WHERE date = ?').get(ly)
  res.json({ date: ly, diary: row || null })
})

export default router