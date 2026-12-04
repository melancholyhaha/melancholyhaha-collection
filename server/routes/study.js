import { Router } from 'express'
import { getDb } from '../db/index.js'
import { calcGpa, gapToTarget } from '../services/study.js'

const router = Router()

function loadSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all()
  const s = {}
  for (const r of rows) { try { s[r.key] = JSON.parse(r.value) } catch { s[r.key] = r.value } }
  return s
}

// ---------- 成绩 ----------
router.get('/grades', (req, res) => {
  res.json(getDb().prepare('SELECT * FROM grade_records ORDER BY term, id').all())
})

router.post('/grades', (req, res) => {
  const db = getDb()
  const { course, credit, score, category = 'required', term = '' } = req.body || {}
  if (!course || score === undefined || score === null) return res.status(400).json({ error: '课程/学分/分数必填' })
  const s = Number(score)
  if (!Number.isFinite(s) || s < 0 || s > 100) return res.status(400).json({ error: '分数应在 0-100 之间' })
  const c = Number(credit)
  if (!Number.isFinite(c) || c <= 0 || c > 20) return res.status(400).json({ error: '学分应在 0-20 之间' })
  const info = db.prepare('INSERT INTO grade_records(course, credit, score, category, term, created_at) VALUES(?,?,?,?,?,?)')
    .run(course, c, s, category, term, new Date().toISOString())
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.put('/grades/:id', (req, res) => {
  const db = getDb()
  const cur = db.prepare('SELECT * FROM grade_records WHERE id = ?').get(req.params.id)
  if (!cur) return res.status(404).json({ error: '记录不存在' })
  const b = req.body || {}
  const s = Number(b.score !== undefined ? b.score : cur.score)
  if (!Number.isFinite(s) || s < 0 || s > 100) return res.status(400).json({ error: '分数应在 0-100 之间' })
  const c = Number(b.credit !== undefined ? b.credit : cur.credit)
  if (!Number.isFinite(c) || c <= 0 || c > 20) return res.status(400).json({ error: '学分应在 0-20 之间' })
  db.prepare('UPDATE grade_records SET course=?, credit=?, score=?, category=?, term=? WHERE id=?').run(
    b.course ?? cur.course, c, s, b.category ?? cur.category, b.term ?? cur.term, cur.id
  )
  res.json({ ok: true })
})

router.delete('/grades/:id', (req, res) => {
  getDb().prepare('DELETE FROM grade_records WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// GPA：默认算库内全部成绩，可用 hypothetical 传入模拟成绩（保研线预估）
router.post('/gpa', (req, res) => {
  const db = getDb()
  const s = loadSettings(db)
  const scale = req.body?.scale || s.gpaScale || '4.0'
  const target = Number(req.body?.target ?? s.gpaTarget ?? 3.5)
  const dbItems = db.prepare('SELECT course, credit, score, category FROM grade_records').all()
  const hyp = (req.body?.hypothetical || []).map(h => ({ ...h, _hyp: true }))
  const items = [...dbItems, ...hyp]
  const result = calcGpa(items, scale)
  res.json({ ...result, scale, target, gap: gapToTarget(result.gpa, target) })
})

// ---------- 竞赛 / 证书 / 项目 ----------
router.get('/competitions', (req, res) => {
  res.json(getDb().prepare('SELECT * FROM competitions ORDER BY id DESC').all())
})

router.post('/competitions', (req, res) => {
  const db = getDb()
  const { name, category = 'competition', status = 'preparing', target_date = null, progress = 0, note = '' } = req.body || {}
  if (!name) return res.status(400).json({ error: '名称必填' })
  const info = db.prepare('INSERT INTO competitions(name, category, status, target_date, progress, note) VALUES(?,?,?,?,?,?)')
    .run(name, category, status, target_date, progress, note)
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.put('/competitions/:id', (req, res) => {
  const db = getDb()
  const cur = db.prepare('SELECT * FROM competitions WHERE id = ?').get(req.params.id)
  if (!cur) return res.status(404).json({ error: '不存在' })
  const b = req.body || {}
  db.prepare('UPDATE competitions SET name=?, category=?, status=?, target_date=?, progress=?, note=? WHERE id=?').run(
    b.name ?? cur.name, b.category ?? cur.category, b.status ?? cur.status,
    b.target_date === undefined ? cur.target_date : b.target_date,
    b.progress === undefined ? cur.progress : b.progress, b.note ?? cur.note, cur.id
  )
  res.json({ ok: true })
})

router.delete('/competitions/:id', (req, res) => {
  getDb().prepare('DELETE FROM competitions WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// ---------- 里程碑（考研/考公/四六级/毕设节点） ----------
router.get('/milestones', (req, res) => {
  const db = getDb()
  const rows = db.prepare('SELECT * FROM milestones ORDER BY plan_name, sort, node_date').all()
  const plans = {}
  for (const r of rows) (plans[r.plan_name] = plans[r.plan_name] || []).push(r)
  res.json(plans)
})

router.post('/milestones', (req, res) => {
  const db = getDb()
  const { plan_name, node_name, node_date = null, sort = 0 } = req.body || {}
  if (!plan_name || !node_name) return res.status(400).json({ error: '计划名与节点名必填' })
  const info = db.prepare('INSERT INTO milestones(plan_name, node_name, node_date, done, sort) VALUES(?,?,?,?,?)')
    .run(plan_name, node_name, node_date, 0, sort)
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.put('/milestones/:id', (req, res) => {
  const db = getDb()
  const cur = db.prepare('SELECT * FROM milestones WHERE id = ?').get(req.params.id)
  if (!cur) return res.status(404).json({ error: '不存在' })
  const b = req.body || {}
  db.prepare('UPDATE milestones SET node_name=?, node_date=?, done=?, sort=? WHERE id=?').run(
    b.node_name ?? cur.node_name, b.node_date === undefined ? cur.node_date : b.node_date,
    b.done === undefined ? cur.done : (b.done ? 1 : 0), b.sort ?? cur.sort, cur.id
  )
  res.json({ ok: true })
})

router.delete('/milestones/:id', (req, res) => {
  getDb().prepare('DELETE FROM milestones WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

export default router