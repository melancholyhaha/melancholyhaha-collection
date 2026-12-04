import { Router } from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { getDb, todayStr, UPLOADS_DIR } from '../db/index.js'
import { isAbnormal, METRIC_NAMES, medCompliance } from '../services/mom.js'
import { resolveNow } from '../services/time.js'

const router = Router()

function loadSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all()
  const s = {}
  for (const r of rows) { try { s[r.key] = JSON.parse(r.value) } catch { s[r.key] = r.value } }
  return s
}

// 家人维度解析：
// 读操作（GET）空名单兜底「妈妈」（展示层不拦，历史数据仍可见）
// 写操作（POST/PUT）空名单 → 400「请先在设置里添加家人」（避免新数据记到不存在的人名下）
function parseFamilyList(db) {
  const s = loadSettings(db)
  let members = []
  try { members = JSON.parse(s.familyMembers || '[]') } catch { members = [] }
  return Array.isArray(members) ? members : []
}

function memberOf(req, db) {
  const explicit = String(req.query.member || '').slice(0, 20)
  if (explicit) return explicit
  const members = parseFamilyList(db)
  if (!members.length) return '妈妈'
  return String(members[0]).slice(0, 20)
}

function memberWrite(req, db) {
  const explicit = String(req.query.member || req.body?.member || '').slice(0, 20)
  if (explicit) return explicit
  const members = parseFamilyList(db)
  if (!members.length) {
    const e = new Error('请先在设置里添加家人')
    e.statusCode = 400
    throw e
  }
  return String(members[0]).slice(0, 20)
}

// ---------- 药物管理 ----------
router.get('/medications', (req, res) => {
  const db = getDb()
  const member = memberOf(req, db)
  const rows = db.prepare('SELECT * FROM medications WHERE member = ? ORDER BY id').all(member)
  res.json(rows.map(r => ({ ...r, times: JSON.parse(r.times) })))
})

function syncMedReminders(db, med, enabled) {
  const rule = { kind: 'daily', times: med.times }
  const exist = db.prepare("SELECT id FROM reminders WHERE type = 'medication' AND ref_id = ?").get(med.id)
  if (!enabled) {
    if (exist) db.prepare('UPDATE reminders SET enabled = 0 WHERE id = ?').run(exist.id)
    return
  }
  if (exist) {
    db.prepare('UPDATE reminders SET title=?, rule=?, enabled=1 WHERE id=?').run(`吃药：${med.name}（${med.dose}）`, JSON.stringify(rule), exist.id)
  } else {
    db.prepare("INSERT INTO reminders(type, title, rule, lead_minutes, ref_type, ref_id) VALUES('medication', ?, ?, 0, 'medication', ?)")
      .run(`吃药：${med.name}（${med.dose}）`, JSON.stringify(rule), med.id)
  }
}

router.post('/medications', (req, res) => {
  const db = getDb()
  const { name, dose = '', times } = req.body || {}
  if (!name || !Array.isArray(times) || !times.length) return res.status(400).json({ error: '药名与服药时间点必填' })
  const member = memberWrite(req, db)
  const s = loadSettings(db)
  const info = db.prepare('INSERT INTO medications(name, dose, times, member) VALUES(?,?,?,?)').run(name, dose, JSON.stringify(times), member)
  const med = { id: info.lastInsertRowid, name, dose, times }
  syncMedReminders(db, med, s.medReminderOn !== false)
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.put('/medications/:id', (req, res) => {
  const db = getDb()
  const cur = db.prepare('SELECT * FROM medications WHERE id = ?').get(req.params.id)
  if (!cur) return res.status(404).json({ error: '药物不存在' })
  const b = req.body || {}
  const name = b.name ?? cur.name
  const dose = b.dose ?? cur.dose
  const times = b.times !== undefined ? JSON.stringify(b.times) : cur.times
  db.prepare('UPDATE medications SET name=?, dose=?, times=? WHERE id=?').run(name, dose, times, cur.id)
  syncMedReminders(db, { id: cur.id, name, dose, times: JSON.parse(times) }, loadSettings(db).medReminderOn !== false)
  res.json({ ok: true })
})

router.delete('/medications/:id', (req, res) => {
  const db = getDb()
  db.prepare('DELETE FROM medications WHERE id = ?').run(req.params.id)
  db.prepare("DELETE FROM reminders WHERE type = 'medication' AND ref_id = ?").run(req.params.id)
  res.json({ ok: true })
})

// ---------- 吃药记录 + 本周依从率 ----------
router.get('/med-logs/week', (req, res) => {
  const db = getDb()
  const member = memberOf(req, db)
  const now = resolveNow(req)
  const today = todayStr(now)
  const weekDates = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now); d.setDate(d.getDate() - i)
    weekDates.push(todayStr(d))
  }
  const meds = db.prepare('SELECT * FROM medications WHERE member = ? ORDER BY id').all(member).map(r => ({ ...r, times: JSON.parse(r.times) }))
  const logs = db.prepare('SELECT l.* FROM med_logs l JOIN medications m ON l.med_id = m.id WHERE l.date >= ? AND m.member = ? ORDER BY l.date').all(weekDates[0], member)
  const todayLogs = logs.filter(l => l.date === today)
  res.json({
    today: today,
    todayMeds: meds.map(m => ({
      ...m,
      slots: m.times.map(t => {
        const log = todayLogs.find(l => l.med_id === m.id && l.time_label === t)
        return { time: t, status: log?.status || 'pending' }
      })
    })),
    compliance: medCompliance(meds, logs, weekDates, today)
  })
})

// 点「已吃」确认（点了才消）
router.post('/med-logs/take', (req, res) => {
  const db = getDb()
  const { med_id, date, time_label } = req.body || {}
  if (!med_id || !date || !time_label) return res.status(400).json({ error: '参数不全' })
  db.prepare('INSERT INTO med_logs(med_id, date, time_label, status) VALUES(?,?,?,?) ON CONFLICT(med_id, date, time_label) DO UPDATE SET status=excluded.status')
    .run(med_id, date, time_label, 'taken')
  res.json({ ok: true })
})

// ---------- 健康指标 ----------
router.get('/metrics', (req, res) => {
  const db = getDb()
  const member = memberOf(req, db)
  const rows = db.prepare('SELECT * FROM health_metrics WHERE member = ? ORDER BY date, id').all(member)
  res.json(rows.map(r => ({ ...r, abnormal: isAbnormal(r.kind, r.value), name: METRIC_NAMES[r.kind] || r.kind })))
})

const METRIC_LIMITS = { bp_sys: 300, bp_dia: 200, sugar: 33.3, heart: 250 }

router.post('/metrics', (req, res) => {
  const db = getDb()
  const { kind, value, date } = req.body || {}
  const v = Number(value)
  if (!['bp_sys', 'bp_dia', 'sugar', 'heart'].includes(kind)) return res.status(400).json({ error: '指标类型不合法' })
  if (!(v > 0) || v > METRIC_LIMITS[kind]) return res.status(400).json({ error: `数值超出合理范围（0 < ${METRIC_NAMES[kind] || kind} ≤ ${METRIC_LIMITS[kind]}）` })
  const member = memberWrite(req, db)
  const info = db.prepare('INSERT INTO health_metrics(kind, value, date, member, created_at) VALUES(?,?,?,?,?)')
    .run(kind, v, date || todayStr(), member, new Date().toISOString())
  res.json({ ok: true, id: info.lastInsertRowid, abnormal: isAbnormal(kind, v) })
})

router.delete('/metrics/:id', (req, res) => {
  getDb().prepare('DELETE FROM health_metrics WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// ---------- 一键报平安 ----------
router.post('/peace', (req, res) => {
  const db = getDb()
  const member = memberWrite(req, db)
  const today = todayStr(resolveNow(req))
  const note = req.body?.note || `${member}今天很好`
  db.prepare('INSERT INTO peace_records(member, date, note, created_at) VALUES(?,?,?,?) ON CONFLICT(member, date) DO UPDATE SET note=excluded.note')
    .run(member, today, note, new Date().toISOString())
  db.prepare('INSERT OR IGNORE INTO notification_log(reminder_id, type, title, trigger_key, fire_at, created_at) VALUES(NULL, ?, ?, ?, ?, ?)')
    .run('peace', `${member}已报平安：${note}`, `peace-${member}-${today}`, today, new Date().toISOString())
  res.json({ ok: true, date: today, note })
})

router.get('/peace/today', (req, res) => {
  const db = getDb()
  const member = memberOf(req, db)
  const today = todayStr(resolveNow(req))
  const row = db.prepare('SELECT * FROM peace_records WHERE member = ? AND date = ?').get(member, today)
  res.json({ peace: !!row, note: row?.note || '', date: row?.date || null })
})

// ---------- 家人删除与孤儿数据 ----------
// 删除家人：一个事务里清掉该家人的全部健康数据，并从 settings.familyMembers 移除（体检文件在事务外清理）
router.delete('/member/:name', (req, res) => {
  const db = getDb()
  const member = String(req.params.name).slice(0, 20)
  if (!member) return res.status(400).json({ error: '家人称呼必填' })
  const files = db.prepare('SELECT file FROM checkup_photos WHERE member = ?').all(member)
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM med_logs WHERE med_id IN (SELECT id FROM medications WHERE member = ?)').run(member)
    db.prepare('DELETE FROM medications WHERE member = ?').run(member)
    db.prepare('DELETE FROM health_metrics WHERE member = ?').run(member)
    db.prepare('DELETE FROM peace_records WHERE member = ?').run(member)
    db.prepare('DELETE FROM checkup_photos WHERE member = ?').run(member)
    db.prepare('DELETE FROM emergency_contacts WHERE member = ?').run(member)
    db.prepare('DELETE FROM steps_sleep WHERE member = ?').run(member)
    // 药物已删，遗留的用药提醒规则一并清理
    db.prepare("DELETE FROM reminders WHERE type = 'medication' AND ref_id NOT IN (SELECT id FROM medications)").run()
    // 从名单移除
    const members = parseFamilyList(db).filter(m => m !== member)
    const kv = db.prepare('SELECT key FROM settings WHERE key = ?').get('familyMembers')
    if (kv) db.prepare('UPDATE settings SET value = ? WHERE key = ?').run(JSON.stringify(members), 'familyMembers')
    else db.prepare('INSERT INTO settings(key, value) VALUES(?, ?)').run('familyMembers', JSON.stringify(members))
  })
  tx()
  for (const f of files) {
    try { fs.unlinkSync(path.join(UPLOADS_DIR, f.file.replace(/^uploads\//, ''))) } catch { /* 文件可能已不存在 */ }
  }
  res.json({ ok: true, member, dataRemoved: true })
})

// 孤儿家人：有健康数据但不在名单中（供设置页展示并按需清理）
router.get('/orphan-members', (req, res) => {
  const db = getDb()
  const members = parseFamilyList(db)
  const notIn = members.length ? `WHERE member NOT IN (${members.map(() => '?').join(',')})` : ''
  const rows = db.prepare(`
    SELECT member,
      SUM(peace) AS peace, SUM(metrics) AS metrics, SUM(meds) AS meds,
      SUM(photos) AS photos, SUM(contacts) AS contacts, SUM(steps) AS steps
    FROM (
      SELECT member, 1 AS peace, 0 AS metrics, 0 AS meds, 0 AS photos, 0 AS contacts, 0 AS steps FROM peace_records
      UNION ALL SELECT member, 0, 1, 0, 0, 0, 0 FROM health_metrics
      UNION ALL SELECT member, 0, 0, 1, 0, 0, 0 FROM medications
      UNION ALL SELECT member, 0, 0, 0, 1, 0, 0 FROM checkup_photos
      UNION ALL SELECT member, 0, 0, 0, 0, 1, 0 FROM emergency_contacts
      UNION ALL SELECT member, 0, 0, 0, 0, 0, 1 FROM steps_sleep
    ) ${notIn}
    GROUP BY member ORDER BY member
  `).all(...members)
  res.json(rows)
})

// ---------- 体检报告（base64 图片存档） ----------
const CHECKUP_DIR = path.join(UPLOADS_DIR, 'checkup')
fs.mkdirSync(CHECKUP_DIR, { recursive: true })

router.get('/photos', (req, res) => {
  const db = getDb()
  const member = memberOf(req, db)
  res.json(db.prepare('SELECT * FROM checkup_photos WHERE member = ? ORDER BY id DESC').all(member))
})

router.post('/photos', (req, res) => {
  const db = getDb()
  const member = memberWrite(req, db)
  const { dataUrl, note = '', date } = req.body || {}
  const m = String(dataUrl || '').match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/)
  if (!m) return res.status(400).json({ error: '请上传图片（png/jpg/webp）' })
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1]
  const file = `checkup-${Date.now()}.${ext}`
  fs.writeFileSync(path.join(CHECKUP_DIR, file), Buffer.from(m[2], 'base64'))
  const info = db.prepare('INSERT INTO checkup_photos(file, note, date, member, created_at) VALUES(?,?,?,?,?)')
    .run(`uploads/checkup/${file}`, note, date || todayStr(), member, new Date().toISOString())
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.delete('/photos/:id', (req, res) => {
  const db = getDb()
  const row = db.prepare('SELECT * FROM checkup_photos WHERE id = ?').get(req.params.id)
  if (row) {
    try { fs.unlinkSync(path.join(UPLOADS_DIR, row.file.replace(/^uploads\//, ''))) } catch { /* 文件可能已不存在 */ }
    db.prepare('DELETE FROM checkup_photos WHERE id = ?').run(row.id)
  }
  res.json({ ok: true })
})

// ---------- 紧急联系人 ----------
router.get('/contacts', (req, res) => {
  const db = getDb()
  const member = memberOf(req, db)
  res.json(db.prepare('SELECT * FROM emergency_contacts WHERE member = ? ORDER BY id').all(member))
})

router.post('/contacts', (req, res) => {
  const db = getDb()
  const member = memberWrite(req, db)
  const { name, phone } = req.body || {}
  if (!name || !phone) return res.status(400).json({ error: '姓名与电话必填' })
  const info = db.prepare('INSERT INTO emergency_contacts(name, phone, member) VALUES(?,?,?)').run(name, phone, member)
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.delete('/contacts/:id', (req, res) => {
  getDb().prepare('DELETE FROM emergency_contacts WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// ---------- 步数 / 睡眠 ----------
router.get('/steps', (req, res) => {
  const db = getDb()
  const member = memberOf(req, db)
  res.json(db.prepare('SELECT * FROM steps_sleep WHERE member = ? ORDER BY date DESC LIMIT 30').all(member))
})

router.post('/steps', (req, res) => {
  const db = getDb()
  const member = memberWrite(req, db)
  const { date, steps, sleep_hours } = req.body || {}
  const d = date || todayStr()
  db.prepare(`INSERT INTO steps_sleep(date, steps, sleep_hours, member) VALUES(?,?,?,?)
    ON CONFLICT(date) DO UPDATE SET steps=COALESCE(excluded.steps, steps_sleep.steps), sleep_hours=COALESCE(excluded.sleep_hours, steps_sleep.sleep_hours)`)
    .run(d, steps ?? null, sleep_hours ?? null, member)
  res.json({ ok: true })
})

// 统一错误响应（如空名单 400）
router.use((err, req, res, next) => {
  res.status(err.statusCode || 500).json({ error: err.message || '服务器错误' })
})

export default router