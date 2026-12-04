import { Router } from 'express'
import { getDb, todayStr } from '../db/index.js'
import { computeDueReminders } from '../services/reminder.js'
import { resolveNow } from '../services/time.js'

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
  const now = resolveNow(req)
  const due = computeDueReminders(rules, now)
  const insert = db.prepare(
    'INSERT OR IGNORE INTO notification_log(reminder_id, type, title, trigger_key, fire_at, created_at) VALUES(?,?,?,?,?,?)'
  )
  const nowIso = new Date().toISOString()
  const fresh = []
  for (const d of due) {
    const info = insert.run(d.reminder.id, d.type, d.title, d.triggerKey, d.fireAt, nowIso)
    if (info.changes > 0) {
      const f = { logId: info.lastInsertRowid, triggerKey: d.triggerKey, fireAt: d.fireAt, title: d.title, type: d.type, reminderId: d.reminder.id, refType: d.reminder.ref_type, refId: d.reminder.ref_id }
      if (d.type === 'medication' && d.reminder.ref_id) {
        const m = db.prepare('SELECT times FROM medications WHERE id = ?').get(d.reminder.ref_id)
        const idx = (d.triggerKey.match(/-t(\d+)$/)) ? d.triggerKey.match(/-t(\d+)$/)[1] : null
        if (m && idx !== null) f.time_label = JSON.parse(m.times)[Number(idx)]
        f.date = todayStr(now)
      }
      fresh.push(f)
    }
  }
  const unacked = db.prepare(
    `SELECT nl.id AS logId, nl.reminder_id AS reminderId, nl.type, nl.title, nl.trigger_key AS triggerKey, nl.fire_at AS fireAt, nl.created_at, r.ref_type AS refType, r.ref_id AS refId
     FROM notification_log nl LEFT JOIN reminders r ON r.id = nl.reminder_id
     WHERE nl.ack = 0 ORDER BY nl.id DESC LIMIT 100`
  ).all().map(u => {
    if (u.type === 'medication' && u.refId) {
      const m = db.prepare('SELECT times FROM medications WHERE id = ?').get(u.refId)
      const idx = (u.triggerKey.match(/-t(\d+)$/)) ? u.triggerKey.match(/-t(\d+)$/)[1] : null
      if (m && idx !== null) u.time_label = JSON.parse(m.times)[Number(idx)]
      const parts = String(u.triggerKey).split('-')
      if (parts[2]) u.date = parts[2]
    }
    // 报平安通知标题动态取最新备注（覆盖报平安后与记录保持一致，避免两处数据不一致）
    if (u.type === 'peace' && String(u.triggerKey || '').startsWith('peace-')) {
      const rest = String(u.triggerKey).slice('peace-'.length)
      const mDate = rest.slice(-10)
      if (/^\d{4}-\d{2}-\d{2}$/.test(mDate)) {
        const mMember = rest.slice(0, rest.length - mDate.length - 1)
        if (mMember) {
          const row = db.prepare('SELECT note FROM peace_records WHERE member = ? AND date = ?').get(mMember, mDate)
          if (row) u.title = `${mMember}已报平安：${row.note}`
        }
      }
    }
    return u
  })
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