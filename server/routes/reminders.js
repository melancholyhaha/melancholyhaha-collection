import { Router } from 'express'
import { getDb } from '../db/index.js'
import { computeDueReminders } from '../services/reminder.js'

const router = Router()

function parseRule(row) {
  try { return { ...row, rule: JSON.parse(row.rule) } } catch { return { ...row, rule: {} } }
}

router.get('/', (req, res) => {
  const db = getDb()
  res.json(db.prepare('SELECT * FROM reminders ORDER BY id').all().map(parseRule))
})

router.post('/', (req, res) => {
  const db = getDb()
  const { type, title, rule, lead_minutes = 0, ref_type = null, ref_id = null } = req.body || {}
  if (!type || !title || !rule) return res.status(400).json({ error: 'type/title/rule 必填' })
  const info = db.prepare(
    'INSERT INTO reminders(type, title, rule, lead_minutes, ref_type, ref_id) VALUES(?,?,?,?,?,?)'
  ).run(type, title, JSON.stringify(rule), lead_minutes, ref_type, ref_id)
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.put('/:id', (req, res) => {
  const db = getDb()
  const cur = db.prepare('SELECT * FROM reminders WHERE id = ?').get(req.params.id)
  if (!cur) return res.status(404).json({ error: '提醒不存在' })
  const b = req.body || {}
  const rule = b.rule !== undefined ? JSON.stringify(b.rule) : cur.rule
  db.prepare(
    'UPDATE reminders SET type=?, title=?, rule=?, lead_minutes=?, ref_type=?, ref_id=?, enabled=? WHERE id=?'
  ).run(
    b.type ?? cur.type, b.title ?? cur.title, rule,
    b.lead_minutes ?? cur.lead_minutes, b.ref_type ?? cur.ref_type, b.ref_id ?? cur.ref_id,
    b.enabled === undefined ? cur.enabled : (b.enabled ? 1 : 0), cur.id
  )
  res.json({ ok: true })
})

router.delete('/:id', (req, res) => {
  getDb().prepare('DELETE FROM reminders WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// 待触发：fresh=本次新触发（弹横幅），unacked=全部未确认（铃铛列表，点了确认才消）
router.get('/pending', (req, res) => {
  const db = getDb()
  const rules = db.prepare('SELECT * FROM reminders WHERE enabled = 1').all()
  const now = req.query.now ? new Date(String(req.query.now)) : new Date()
  const due = computeDueReminders(rules, now)
  const insert = db.prepare(
    'INSERT OR IGNORE INTO notification_log(reminder_id, type, title, trigger_key, fire_at, created_at) VALUES(?,?,?,?,?,?)'
  )
  const nowIso = new Date().toISOString()
  const fresh = []
  for (const d of due) {
    const info = insert.run(d.reminder.id, d.type, d.title, d.triggerKey, d.fireAt, nowIso)
    if (info.changes > 0) fresh.push({ logId: info.lastInsertRowid, triggerKey: d.triggerKey, fireAt: d.fireAt, title: d.title, type: d.type, reminderId: d.reminder.id, refType: d.reminder.ref_type, refId: d.reminder.ref_id })
  }
  const unacked = db.prepare(
    `SELECT nl.id AS logId, nl.reminder_id AS reminderId, nl.type, nl.title, nl.trigger_key AS triggerKey, nl.fire_at AS fireAt, nl.created_at, r.ref_type AS refType, r.ref_id AS refId
     FROM notification_log nl LEFT JOIN reminders r ON r.id = nl.reminder_id
     WHERE nl.ack = 0 ORDER BY nl.id DESC LIMIT 100`
  ).all()
  res.json({ fresh, unacked })
})

router.post('/ack/:logId', (req, res) => {
  const db = getDb()
  const info = db.prepare('UPDATE notification_log SET ack = 1, ack_at = ? WHERE id = ?').run(new Date().toISOString(), req.params.logId)
  res.json({ ok: info.changes > 0 })
})

router.get('/log', (req, res) => {
  const db = getDb()
  res.json(db.prepare(
    'SELECT id, reminder_id AS reminderId, type, title, trigger_key AS triggerKey, fire_at AS fireAt, created_at, ack, ack_at FROM notification_log ORDER BY id DESC LIMIT 100'
  ).all())
})

export default router