import { Router } from 'express'
import { getDb, todayStr } from '../db/index.js'
import { setVolume, volumeByDate, trainingStreak, PARTS, PART_NAMES, isBetterPr } from '../services/fitness.js'
import { resolveNow } from '../services/time.js'

const router = Router()

// ---------- 分化计划 ----------
router.get('/plan', (req, res) => {
  const db = getDb()
  const rows = db.prepare('SELECT * FROM workout_plan').all()
  const map = {}
  for (let i = 1; i <= 7; i++) map[i] = rows.find(r => r.weekday === i)?.part || 'rest'
  res.json(map)
})

router.put('/plan', (req, res) => {
  const db = getDb()
  const body = req.body || {}
  const up = db.prepare('INSERT INTO workout_plan(weekday, part) VALUES(?, ?) ON CONFLICT(weekday) DO UPDATE SET part = excluded.part')
  for (let i = 1; i <= 7; i++) {
    const part = body[i] ?? body[String(i)]
    if (part && PARTS.includes(part)) up.run(i, part)
  }
  res.json({ ok: true })
})

// ---------- 动作库 ----------
router.get('/exercises', (req, res) => {
  const db = getDb()
  const part = req.query.part
  const rows = part
    ? db.prepare('SELECT * FROM exercises WHERE part = ? ORDER BY id').all(String(part))
    : db.prepare('SELECT * FROM exercises ORDER BY part, id').all()
  res.json(rows)
})

router.post('/exercises', (req, res) => {
  const db = getDb()
  const { name, part } = req.body || {}
  if (!name || !PARTS.includes(part)) return res.status(400).json({ error: '名称与部位必填' })
  const info = db.prepare('INSERT INTO exercises(name, part, created_at) VALUES(?,?,?)').run(name, part, new Date().toISOString())
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.delete('/exercises/:id', (req, res) => {
  getDb().prepare('DELETE FROM exercises WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// ---------- 训练记录 + PR 判定 ----------
router.get('/sets', (req, res) => {
  const db = getDb()
  const date = req.query.date || todayStr()
  const rows = db.prepare(
    'SELECT ws.*, e.name AS exercise_name, e.part FROM workout_sets ws JOIN exercises e ON e.id = ws.exercise_id WHERE ws.date = ? ORDER BY ws.id DESC'
  ).all(date)
  res.json(rows.map(r => ({ ...r, volume: setVolume(r) })))
})

router.post('/sets', (req, res) => {
  const db = getDb()
  const { exercise_id, sets, reps, weight, date } = req.body || {}
  const ex = db.prepare('SELECT * FROM exercises WHERE id = ?').get(exercise_id)
  if (!ex) return res.status(400).json({ error: '动作不存在' })
  if (!(sets > 0) || !(reps > 0) || !(weight >= 0)) return res.status(400).json({ error: '组数/次数/重量不合法' })
  const d = date || todayStr()
  const info = db.prepare('INSERT INTO workout_sets(exercise_id, date, sets, reps, weight, created_at) VALUES(?,?,?,?,?,?)')
    .run(exercise_id, d, sets, reps, weight, new Date().toISOString())
  // PR 判定
  const oldPr = db.prepare('SELECT * FROM prs WHERE exercise_id = ?').get(exercise_id)
  const newSet = { weight: Number(weight), reps: Number(reps) }
  let newPr = false
  if (isBetterPr(newSet, oldPr)) {
    db.prepare('INSERT INTO prs(exercise_id, weight, reps, date, updated_at) VALUES(?,?,?,?,?) ON CONFLICT(exercise_id) DO UPDATE SET weight=excluded.weight, reps=excluded.reps, date=excluded.date, updated_at=excluded.updated_at')
      .run(exercise_id, newSet.weight, newSet.reps, d, new Date().toISOString())
    newPr = true
  }
  res.json({ ok: true, id: info.lastInsertRowid, newPr, pr: newPr ? { weight: newSet.weight, reps: newSet.reps } : null })
})

router.delete('/sets/:id', (req, res) => {
  getDb().prepare('DELETE FROM workout_sets WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// PR 列表（带动作名）
router.get('/prs', (req, res) => {
  const db = getDb()
  res.json(db.prepare(
    'SELECT p.exercise_id, e.name AS exercise_name, e.part, p.weight, p.reps, p.date FROM prs p JOIN exercises e ON e.id = p.exercise_id ORDER BY p.updated_at DESC'
  ).all())
})

// ---------- 今日排练 ----------
router.get('/today', (req, res) => {
  const db = getDb()
  const now = resolveNow(req)
  const weekday = now.getDay() === 0 ? 7 : now.getDay()
  const part = db.prepare('SELECT part FROM workout_plan WHERE weekday = ?').get(weekday)?.part || 'rest'
  const exercises = part === 'rest' ? [] : db.prepare('SELECT * FROM exercises WHERE part = ? ORDER BY id').all(part)
  res.json({ weekday, part, partName: PART_NAMES[part] || part, exercises })
})

// ---------- 容量对比（本周 vs 上周） ----------
router.get('/volume', (req, res) => {
  const db = getDb()
  const now = resolveNow(req)
  const fmt = d => todayStr(d)
  const daysAgo = n => { const d = new Date(now); d.setDate(d.getDate() - n); return d }
  const weekStart = fmt(daysAgo(6))
  const lastWeekStart = fmt(daysAgo(13))
  const all = db.prepare('SELECT * FROM workout_sets WHERE date >= ?').all(lastWeekStart)
  const byDate = volumeByDate(all)
  const thisWeek = all.filter(s => s.date >= weekStart).reduce((sum, s) => sum + setVolume(s), 0)
  const lastWeek = all.filter(s => s.date < weekStart).reduce((sum, s) => sum + setVolume(s), 0)
  res.json({
    thisWeek: Math.round(thisWeek * 100) / 100,
    lastWeek: Math.round(lastWeek * 100) / 100,
    diff: Math.round((thisWeek - lastWeek) * 100) / 100,
    byDate
  })
})

// ---------- 身体数据 ----------
router.get('/body', (req, res) => {
  res.json(getDb().prepare('SELECT * FROM body_metrics ORDER BY date').all())
})

router.post('/body', (req, res) => {
  const db = getDb()
  const { date, weight, bodyfat, measure = '{}' } = req.body || {}
  if (!date) return res.status(400).json({ error: '日期必填' })
  const info = db.prepare('INSERT INTO body_metrics(date, weight, bodyfat, measure) VALUES(?,?,?,?)').run(date, weight ?? null, bodyfat ?? null, JSON.stringify(measure))
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.delete('/body/:id', (req, res) => {
  getDb().prepare('DELETE FROM body_metrics WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// ---------- 训练日志 ----------
router.get('/logs', (req, res) => {
  res.json(getDb().prepare('SELECT * FROM workout_logs ORDER BY date DESC LIMIT 30').all())
})

router.post('/logs', (req, res) => {
  const db = getDb()
  if (!req.body || !Object.keys(req.body).length) return res.status(400).json({ error: '缺少日志内容' })
  const { date, feeling = '', soreness = '' } = req.body || {}
  const d = date || todayStr()
  db.prepare('INSERT INTO workout_logs(date, feeling, soreness) VALUES(?,?,?) ON CONFLICT(date) DO UPDATE SET feeling=excluded.feeling, soreness=excluded.soreness')
    .run(d, feeling, soreness)
  res.json({ ok: true })
})

// ---------- 连续打卡 ----------
router.get('/streak', (req, res) => {
  const db = getDb()
  const now = resolveNow(req)
  const p = n => String(n).padStart(2, '0')
  const fmt = d => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  const today = fmt(now)
  const y = new Date(now); y.setDate(y.getDate() - 1)
  const dates = db.prepare('SELECT DISTINCT date FROM workout_sets').all().map(r => r.date)
  res.json({ streak: trainingStreak(dates, today, fmt(y)), trainedDates: dates.length })
})

export default router