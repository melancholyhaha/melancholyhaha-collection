import { Router } from 'express'
import { getDb, todayStr } from '../db/index.js'
import { CATEGORIES, INCOME_KINDS, budgetLevel, byCategory, monthOf, topExpenses, daysUntil } from '../services/finance.js'
import { aaSettle } from '../services/todo.js'
import { resolveNow } from '../services/time.js'

const router = Router()

// ---------- 支出 ----------
router.get('/expenses', (req, res) => {
  const db = getDb()
  const month = req.query.month
  const rows = month
    ? db.prepare('SELECT * FROM expense_records ORDER BY date DESC, id DESC').all().filter(r => monthOf(r.date) === month)
    : db.prepare('SELECT * FROM expense_records ORDER BY date DESC, id DESC').all()
  res.json(rows)
})

router.post('/expenses', (req, res) => {
  const db = getDb()
  const { amount, category, note = '', date } = req.body || {}
  const cat = category || ''
  if (!(amount > 0) || (cat && !CATEGORIES.includes(cat))) return res.status(400).json({ error: '金额需大于0，分类必须有效' })
  const info = db.prepare('INSERT INTO expense_records(amount, category, note, date, created_at) VALUES(?,?,?,?,?)')
    .run(amount, cat, note, date || todayStr(), new Date().toISOString())
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.delete('/expenses/:id', (req, res) => {
  getDb().prepare('DELETE FROM expense_records WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// ---------- 预算 ----------
router.get('/budgets', (req, res) => {
  const db = getDb()
  const now = resolveNow(req)
  const month = monthOf(todayStr(now))
  const budgets = db.prepare('SELECT * FROM budgets').all()
  const expenses = db.prepare('SELECT * FROM expense_records').all().filter(r => monthOf(r.date) === month)
  const incomes = db.prepare('SELECT * FROM income_records').all().filter(r => monthOf(r.date) === month)
  const totalLimit = budgets.reduce((s, b) => s + b.monthly_limit, 0)
  const totalSpent = Math.round(expenses.reduce((s, e) => s + e.amount, 0) * 100) / 100
  const totalIncome = Math.round(incomes.reduce((s, e) => s + e.amount, 0) * 100) / 100
  const cats = CATEGORIES.map(c => {
    const limit = budgets.find(b => b.category === c)?.monthly_limit || 0
    const spent = Math.round(expenses.filter(e => e.category === c).reduce((s, e) => s + e.amount, 0) * 100) / 100
    return { category: c, limit, spent, level: budgetLevel(spent, limit) }
  })
  res.json({
    month,
    categories: cats,
    total: {
      limit: totalLimit,
      spent: Math.round(totalSpent * 100) / 100,
      level: budgetLevel(totalSpent, totalLimit),
      remaining: totalLimit > 0 ? Math.round((totalLimit - totalSpent) * 100) / 100 : 0,
      totalIncome,
      balance: Math.round((totalIncome - totalSpent) * 100) / 100
    }
  })
})


router.put('/budgets', (req, res) => {
  const db = getDb()
  const body = req.body || {}
  const up = db.prepare('INSERT INTO budgets(category, monthly_limit) VALUES(?, ?) ON CONFLICT(category) DO UPDATE SET monthly_limit = excluded.monthly_limit')
  for (const c of CATEGORIES) {
    if (body[c] !== undefined) up.run(c, Number(body[c]) || 0)
  }
  res.json({ ok: true })
})

// ---------- 收入 ----------
router.get('/incomes', (req, res) => {
  const db = getDb()
  const rows = db.prepare('SELECT * FROM income_records ORDER BY date DESC, id DESC').all()
  const month = req.query.month
  res.json(month ? rows.filter(r => monthOf(r.date) === month) : rows)
})

router.post('/incomes', (req, res) => {
  const db = getDb()
  const { amount, kind, note = '', date } = req.body || {}
  if (!(amount > 0) || !INCOME_KINDS.includes(kind)) return res.status(400).json({ error: '金额需大于0，类型须为兼职/奖学金/家里打钱' })
  const info = db.prepare('INSERT INTO income_records(amount, kind, note, date) VALUES(?,?,?,?)').run(amount, kind, note, date || todayStr())
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.delete('/incomes/:id', (req, res) => {
  getDb().prepare('DELETE FROM income_records WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// ---------- 订阅 ----------
router.get('/subscriptions', (req, res) => {
  const db = getDb()
  const now = resolveNow(req)
  const rows = db.prepare('SELECT * FROM subscriptions ORDER BY next_charge_date').all()
  res.json(rows.map(r => ({ ...r, daysUntilCharge: daysUntil(r.next_charge_date, now), expiring: (daysUntil(r.next_charge_date, now) ?? 99) <= 7 })))
})

router.post('/subscriptions', (req, res) => {
  const db = getDb()
  const { name, monthly_fee = 0, next_charge_date, note = '' } = req.body || {}
  if (!name) return res.status(400).json({ error: '名称必填' })
  const info = db.prepare('INSERT INTO subscriptions(name, monthly_fee, next_charge_date, note) VALUES(?,?,?,?)').run(name, monthly_fee, next_charge_date || null, note)
  if (next_charge_date) {
    db.prepare("INSERT INTO reminders(type, title, rule, lead_minutes, ref_type, ref_id) VALUES('subscription', ?, ?, 0, 'subscription', ?)")
      .run(`订阅扣费：${name}`, JSON.stringify({ kind: 'once', at: `${next_charge_date} 09:00` }), info.lastInsertRowid)
  }
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.delete('/subscriptions/:id', (req, res) => {
  const db = getDb()
  db.prepare('DELETE FROM subscriptions WHERE id = ?').run(req.params.id)
  db.prepare("DELETE FROM reminders WHERE type = 'subscription' AND ref_id = ?").run(req.params.id)
  res.json({ ok: true })
})

// ---------- AA 分账 ----------
router.get('/aa', (req, res) => {
  const db = getDb()
  const rows = db.prepare('SELECT * FROM aa_bills ORDER BY id DESC').all()
  res.json(rows.map(r => ({ ...r, members: JSON.parse(r.members), settle: aaSettle(r.total, JSON.parse(r.members)) })))
})

router.post('/aa', (req, res) => {
  const db = getDb()
  const { title, total, paid_by, members } = req.body || {}
  if (!title || !(total > 0) || !Array.isArray(members) || !members.length) return res.status(400).json({ error: '标题/总金额/参与人必填' })
  const settle = aaSettle(total, members)
  // AA 只把「我承担的那份」计入总账：均摊 = 总额 / 人数
  const myShare = Math.round((Number(total) / members.length) * 100) / 100
  const now = new Date().toISOString()
  let id = null
  const tx = db.transaction(() => {
    const info = db.prepare('INSERT INTO aa_bills(title, total, paid_by, members, my_share, created_at) VALUES(?,?,?,?,?,?)')
      .run(title, total, paid_by || members[0]?.name || '', JSON.stringify(members), myShare, now)
    id = info.lastInsertRowid
    db.prepare('INSERT INTO expense_records(amount, category, note, date, created_at, source, ref_id) VALUES(?,?,?,?,?,?,?)')
      .run(myShare, '社交', `AA · ${title}`, todayStr(), now, 'aa', id)
  })
  tx()
  res.json({ ok: true, id, settle, my_share: myShare })
})

router.delete('/aa/:id', (req, res) => {
  const db = getDb()
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM aa_bills WHERE id = ?').run(req.params.id)
    db.prepare("DELETE FROM expense_records WHERE source = 'aa' AND ref_id = ?").run(req.params.id)
  })
  tx()
  res.json({ ok: true })
})

// ---------- 月度报表 ----------
router.get('/report', (req, res) => {
  const db = getDb()
  const month = req.query.month || monthOf(todayStr())
  const expenses = db.prepare('SELECT * FROM expense_records').all().filter(r => monthOf(r.date) === month)
  const incomes = db.prepare('SELECT * FROM income_records').all().filter(r => monthOf(r.date) === month)
  const budgets = db.prepare('SELECT * FROM budgets').all()
  const cats = byCategory(expenses)
  const totalExpense = Math.round(expenses.reduce((s, e) => s + e.amount, 0) * 100) / 100
  const totalIncome = Math.round(incomes.reduce((s, e) => s + e.amount, 0) * 100) / 100
  res.json({
    month,
    totalExpense,
    totalIncome,
    balance: Math.round((totalIncome - totalExpense) * 100) / 100,
    byCategory: cats,
    top: topExpenses(expenses, 5),
    incomeByKind: INCOME_KINDS.map(k => ({ kind: k, amount: Math.round(incomes.filter(i => i.kind === k).reduce((s, i) => s + i.amount, 0) * 100) / 100 })),
    budgetLines: budgets.map(b => ({ ...b, spent: Math.round(expenses.filter(e => e.category === b.category).reduce((s, e) => s + e.amount, 0) * 100) / 100 }))
  })
})

export default router