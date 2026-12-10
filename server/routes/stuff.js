import { Router } from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { getDb, todayStr, UPLOADS_DIR } from '../db/index.js'
import { daysUntil } from '../services/finance.js'
import { resolveNow } from '../services/time.js'

const router = Router()

// ---------- 证件 ----------
router.get('/documents', (req, res) => {
  const db = getDb()
  const now = resolveNow(req)
  const rows = db.prepare('SELECT * FROM documents ORDER BY expire_date').all()
  res.json(rows.map(r => {
    const days = daysUntil(r.expire_date, now)
    return { ...r, daysUntil: days, expiring: days !== null && days <= 30, expired: days !== null && days < 0 }
  }))
})

router.post('/documents', (req, res) => {
  const db = getDb()
  const { kind, name, expire_date, note = '' } = req.body || {}
  if (!kind || !name) return res.status(400).json({ error: '类型与名称必填' })
  const info = db.prepare('INSERT INTO documents(kind, name, expire_date, note) VALUES(?,?,?,?)').run(kind, name, expire_date || null, note)
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.put('/documents/:id', (req, res) => {
  const b = req.body || {}
  getDb().prepare(
    'UPDATE documents SET kind=?, name=?, expire_date=?, note=? WHERE id=?'
  ).run(
    String(b.kind || '').trim() || '其他',
    String(b.name || '').trim(),
    b.expire_date || null,
    String(b.note || ''),
    Number(req.params.id)
  )
  res.json({ ok: true })
})

router.delete('/documents/:id', (req, res) => {
  getDb().prepare('DELETE FROM documents WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// ---------- 物品清单 ----------
router.get('/items', (req, res) => {
  res.json(getDb().prepare('SELECT * FROM items ORDER BY id DESC').all())
})

router.post('/items', (req, res) => {
  const db = getDb()
  const { name, category = '', location = '', warranty_until = null, note = '' } = req.body || {}
  if (!name) return res.status(400).json({ error: '名称必填' })
  const cat = String(category).slice(0, 30)
  const info = db.prepare('INSERT INTO items(name, category, location, warranty_until, note) VALUES(?,?,?,?,?)').run(name, cat, location, warranty_until, note)
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.delete('/items/:id', (req, res) => {
  getDb().prepare('DELETE FROM items WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// ---------- 校园卡 ----------
router.get('/card', (req, res) => {
  const rows = getDb().prepare('SELECT * FROM campus_card_records ORDER BY date ASC, id ASC').all()
  // 按 (date,id) 顺序链式补算缺失的 balance（历史数据不回写，仅展示）
  let bal = 0
  const out = rows.map(r => {
    if (r.balance === null || r.balance === undefined) {
      bal = Math.round((bal + (r.kind === 'recharge' ? r.amount : -r.amount)) * 100) / 100
      return { ...r, balance: bal }
    }
    bal = r.balance
    return r
  })
  res.json(out.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id))
})

router.post('/card', (req, res) => {
  const db = getDb()
  const { amount, kind = 'consume', balance = null, date, note = '' } = req.body || {}
  if (!(amount > 0) || !['recharge', 'consume'].includes(kind)) return res.status(400).json({ error: '金额需大于0，类型须为充值/消费' })
  // 余额链：手填以手填为准（标记手动修正）；留空自动按上一笔链式计算
  let bal
  let manual = 0
  if (balance !== undefined && balance !== null && balance !== '') {
    bal = Number(balance)
    if (!Number.isFinite(bal) || bal < 0) return res.status(400).json({ error: '余额应为不小于 0 的数字' })
    manual = 1
  } else {
    const d = date || todayStr()
    const prev = db.prepare('SELECT balance FROM campus_card_records WHERE date <= ? ORDER BY date DESC, id DESC LIMIT 1').get(d)
    const baseBal = prev?.balance ?? 0
    bal = Math.round((baseBal + (kind === 'recharge' ? amount : -amount)) * 100) / 100
  }
  const info = db.prepare('INSERT INTO campus_card_records(date, amount, kind, balance, manual, note) VALUES(?,?,?,?,?,?)')
    .run(date || todayStr(), amount, kind, bal, manual, note)
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.delete('/card/:id', (req, res) => {
  getDb().prepare('DELETE FROM campus_card_records WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// ---------- 出行模板与打包清单 ----------
router.get('/travel/templates', (req, res) => {
  const db = getDb()
  const rows = db.prepare('SELECT * FROM travel_templates ORDER BY id').all()
  res.json(rows.map(r => ({ ...r, items: JSON.parse(r.items) })))
})

router.post('/travel/templates', (req, res) => {
  const db = getDb()
  const { name, items } = req.body || {}
  if (!name || !Array.isArray(items)) return res.status(400).json({ error: '名称与条目必填' })
  const info = db.prepare('INSERT INTO travel_templates(name, items) VALUES(?,?)').run(name, JSON.stringify(items))
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.get('/travel/packs', (req, res) => {
  const db = getDb()
  const rows = db.prepare('SELECT * FROM travel_packs ORDER BY id DESC').all()
  res.json(rows.map(r => ({ ...r, items: JSON.parse(r.items) })))
})

// 从模板一键生成打包清单
router.post('/travel/pack', (req, res) => {
  const db = getDb()
  const tpl = db.prepare('SELECT * FROM travel_templates WHERE id = ? OR name = ?').get(req.body?.template_id, req.body?.template_name)
  if (!tpl) return res.status(404).json({ error: '模板不存在' })
  const items = JSON.parse(tpl.items).map(n => ({ name: n, done: false }))
  const info = db.prepare('INSERT INTO travel_packs(template_name, items, created_at) VALUES(?,?,?)')
    .run(tpl.name, JSON.stringify(items), new Date().toISOString())
  res.json({ ok: true, id: info.lastInsertRowid, items })
})

router.put('/travel/packs/:id', (req, res) => {
  const db = getDb()
  const cur = db.prepare('SELECT * FROM travel_packs WHERE id = ?').get(req.params.id)
  if (!cur) return res.status(404).json({ error: '清单不存在' })
  const b = req.body || {}
  const items = b.items !== undefined ? JSON.stringify(b.items) : cur.items
  db.prepare('UPDATE travel_packs SET items=? WHERE id=?').run(items, cur.id)
  res.json({ ok: true })
})

router.delete('/travel/packs/:id', (req, res) => {
  getDb().prepare('DELETE FROM travel_packs WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// ---------- 车票机票归档 ----------
const TICKET_DIR = path.join(UPLOADS_DIR, 'tickets')
fs.mkdirSync(TICKET_DIR, { recursive: true })

router.get('/tickets', (req, res) => {
  res.json(getDb().prepare('SELECT * FROM tickets ORDER BY date DESC, id DESC').all())
})

router.post('/tickets', (req, res) => {
  const db = getDb()
  const { kind = 'train', info = '', dataUrl = null, date } = req.body || {}
  if (!String(info).trim()) return res.status(400).json({ error: '票据信息必填' })
  let file = null
  const m = String(dataUrl || '').match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/)
  if (m) {
    const ext = m[1] === 'jpeg' ? 'jpg' : m[1]
    file = `ticket-${Date.now()}.${ext}`
    fs.writeFileSync(path.join(TICKET_DIR, file), Buffer.from(m[2], 'base64'))
  }
  const infoRec = db.prepare('INSERT INTO tickets(kind, info, file, date, created_at) VALUES(?,?,?,?,?)')
    .run(kind, info, file ? `uploads/tickets/${file}` : null, date || todayStr(), new Date().toISOString())
  res.json({ ok: true, id: infoRec.lastInsertRowid })
})

router.delete('/tickets/:id', (req, res) => {
  const db = getDb()
  const row = db.prepare('SELECT * FROM tickets WHERE id = ?').get(req.params.id)
  if (row?.file) {
    try { fs.unlinkSync(path.join(UPLOADS_DIR, row.file.replace(/^uploads\//, ''))) } catch { /* 忽略 */ }
    db.prepare('DELETE FROM tickets WHERE id = ?').run(row.id)
  }
  res.json({ ok: true })
})

export default router