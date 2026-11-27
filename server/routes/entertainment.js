import { Router } from 'express'
import { getDb, todayStr } from '../db/index.js'

const router = Router()

function loadSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all()
  const s = {}
  for (const r of rows) { try { s[r.key] = JSON.parse(r.value) } catch { s[r.key] = r.value } }
  return s
}

const STATUS = { playing: '在玩', backlog: '待玩', finished: '已通关', dropped: '弃坑' }

// ---------- 游戏库 ----------
router.get('/games', (req, res) => {
  const db = getDb()
  const today = todayStr()
  const rows = db.prepare('SELECT * FROM games ORDER BY id DESC').all()
  const todayMap = {}
  for (const r of db.prepare('SELECT game_id, SUM(minutes) AS m FROM game_sessions WHERE date = ? GROUP BY game_id').all(today)) {
    todayMap[r.game_id] = r.m
  }
  res.json(rows.map(g => ({ ...g, statusName: STATUS[g.status] || g.status, today_minutes: todayMap[g.id] || 0 })))
})

router.post('/games', (req, res) => {
  const db = getDb()
  const { name, status = 'playing', platform = '' } = req.body || {}
  if (!name) return res.status(400).json({ error: '名称必填' })
  const info = db.prepare('INSERT INTO games(name, status, total_minutes, platform) VALUES(?,?,0,?)').run(name, status, platform)
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.put('/games/:id', (req, res) => {
  const db = getDb()
  const cur = db.prepare('SELECT * FROM games WHERE id = ?').get(req.params.id)
  if (!cur) return res.status(404).json({ error: '游戏不存在' })
  const b = req.body || {}
  db.prepare('UPDATE games SET name=?, status=?, platform=? WHERE id=?').run(
    b.name ?? cur.name, b.status ?? cur.status, b.platform ?? cur.platform, cur.id
  )
  res.json({ ok: true })
})

router.delete('/games/:id', (req, res) => {
  const db = getDb()
  db.prepare('DELETE FROM games WHERE id = ?').run(req.params.id)
  db.prepare('DELETE FROM game_sessions WHERE game_id = ?').run(req.params.id)
  res.json({ ok: true })
})

// ---------- 游玩时长 ----------
router.post('/sessions', (req, res) => {
  const db = getDb()
  const { game_id, minutes, date } = req.body || {}
  if (!db.prepare('SELECT id FROM games WHERE id = ?').get(game_id)) return res.status(400).json({ error: '游戏不存在' })
  if (!(minutes > 0)) return res.status(400).json({ error: '时长需大于 0 分钟' })
  const info = db.prepare('INSERT INTO game_sessions(game_id, date, minutes, created_at) VALUES(?,?,?,?)')
    .run(game_id, date || todayStr(), Math.round(minutes), new Date().toISOString())
  db.prepare('UPDATE games SET total_minutes = total_minutes + ? WHERE id = ?').run(Math.round(minutes), game_id)
  res.json({ ok: true, id: info.lastInsertRowid })
})

// ---------- 每日预算状态（全屏提醒数据源） ----------
router.get('/budget-status', (req, res) => {
  const db = getDb()
  const s = loadSettings(db)
  const now = req.query.now ? new Date(String(req.query.now)) : new Date()
  const today = todayStr(now)
  const played = db.prepare('SELECT COALESCE(SUM(minutes), 0) AS m FROM game_sessions WHERE date = ?').get(today).m
  const budget = Number(s.gameBudgetMinutes ?? 120)
  res.json({ played, budget, over: budget > 0 && played >= budget, remaining: Math.max(0, budget - played) })
})

// ---------- 追剧 ----------
router.get('/shows', (req, res) => {
  res.json(getDb().prepare('SELECT * FROM shows ORDER BY id DESC').all())
})

router.post('/shows', (req, res) => {
  const db = getDb()
  const { name, season = 1, episode = 0, note = '' } = req.body || {}
  if (!name) return res.status(400).json({ error: '名称必填' })
  const info = db.prepare('INSERT INTO shows(name, season, episode, note) VALUES(?,?,?,?)').run(name, season, episode, note)
  res.json({ ok: true, id: info.lastInsertRowid })
})

// 下次接着看：集数 +1
router.put('/shows/:id/next', (req, res) => {
  const db = getDb()
  const cur = db.prepare('SELECT * FROM shows WHERE id = ?').get(req.params.id)
  if (!cur) return res.status(404).json({ error: '不存在' })
  db.prepare('UPDATE shows SET episode = episode + 1 WHERE id = ?').run(cur.id)
  res.json({ ok: true, episode: cur.episode + 1 })
})

router.delete('/shows/:id', (req, res) => {
  getDb().prepare('DELETE FROM shows WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// ---------- 心愿单 ----------
router.get('/wishlist', (req, res) => {
  res.json(getDb().prepare('SELECT * FROM wishlist ORDER BY id DESC').all())
})

router.post('/wishlist', (req, res) => {
  const db = getDb()
  const { name, note = '' } = req.body || {}
  if (!name) return res.status(400).json({ error: '名称必填' })
  const info = db.prepare('INSERT INTO wishlist(name, note, created_at) VALUES(?,?,?)').run(name, note, new Date().toISOString())
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.delete('/wishlist/:id', (req, res) => {
  getDb().prepare('DELETE FROM wishlist WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// ---------- 本周娱乐 vs 学习（自然周：周一为起点） ----------
router.get('/week-compare', (req, res) => {
  const db = getDb()
  const now = req.query.now ? new Date(String(req.query.now)) : new Date()
  const p = n => String(n).padStart(2, '0')
  const fmt = d => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  const monday = new Date(now)
  const day = monday.getDay() === 0 ? 7 : monday.getDay()
  monday.setDate(monday.getDate() - (day - 1))
  const start = fmt(monday)
  const play = db.prepare('SELECT COALESCE(SUM(minutes), 0) AS m FROM game_sessions WHERE date >= ?').get(start).m
  const study = db.prepare('SELECT COALESCE(SUM(minutes), 0) AS m FROM pomodoros WHERE date >= ?').get(start).m
  res.json({ playMinutes: play, studyMinutes: study, start })
})

export default router