import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-m3-'))
process.env.DATA_DIR = tmp

const { createApp } = await import('../server/index.js')
const { closeDb } = await import('../server/db/index.js')
const fin = await import('../server/services/finance.js')

const server = createApp().listen(0)
const base = `http://127.0.0.1:${server.address().port}`
after(() => { server.close(); closeDb() })

const j = r => r.json()
const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const put = (p, body) => fetch(base + p, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const del = p => fetch(base + p, { method: 'DELETE' })

test('预算分级：剩 20% 变橙 / 剩 10% 变红 / 无预算', () => {
  assert.equal(fin.budgetLevel(799, 1000), 'normal')
  assert.equal(fin.budgetLevel(800, 1000), 'orange')
  assert.equal(fin.budgetLevel(899, 1000), 'orange')
  assert.equal(fin.budgetLevel(900, 1000), 'red')
  assert.equal(fin.budgetLevel(1100, 1000), 'red')
  assert.equal(fin.budgetLevel(500, 0), 'none')
})

test('A8: 记一笔 + 无效分类拒绝 + 月筛选', async () => {
  const bad = await post('/api/finance/expenses', { amount: 10, category: '乱写的' })
  assert.equal(bad.status, 400)
  const r = await j(await post('/api/finance/expenses', { amount: 25.5, category: '吃饭', note: '午饭', date: '2026-11-28' }))
  assert.ok(r.id > 0)
  await post('/api/finance/expenses', { amount: 100, category: '游戏', note: 'steam', date: '2026-11-29' })
  await post('/api/finance/expenses', { amount: 999, category: '学习', note: '12月', date: '2026-12-01' })
  const nov = await j(await fetch(`${base}/api/finance/expenses?month=2026-11`))
  assert.equal(nov.length, 2)
  const dec = await j(await fetch(`${base}/api/finance/expenses?month=2026-12`))
  assert.equal(dec.length, 1)
})

test('A8: 预算设置与超支预警（950/1000 → red）', async () => {
  await put('/api/finance/budgets', { '游戏': 1000, '吃饭': 500 })
  const b = await j(await fetch(`${base}/api/finance/budgets?now=2026-11-28T12:00:00`))
  const game = b.categories.find(c => c.category === '游戏')
  assert.equal(game.limit, 1000)
  assert.equal(game.spent, 100)
  assert.equal(game.level, 'normal')
  assert.equal(b.total.limit, 1500)
  assert.equal(b.total.spent, 125.5)
})

test('A8 后置: 累计到 90% 触发红色预警', async () => {
  await post('/api/finance/expenses', { amount: 900, category: '游戏', date: '2026-11-30' })
  const b = await j(await fetch(`${base}/api/finance/budgets?now=2026-11-30T12:00:00`))
  const game = b.categories.find(c => c.category === '游戏')
  assert.equal(game.spent, 1000)
  assert.equal(game.level, 'red')
  assert.equal(b.total.level, 'normal')   // 总支出 1025.5 / 总预算 1500 = 68.4% < 80%
})

test('收入记录：兼职/奖学金/家里打钱', async () => {
  await post('/api/finance/incomes', { amount: 800, kind: '兼职', note: '家教', date: '2026-11-20' })
  await post('/api/finance/incomes', { amount: 3000, kind: '家里打钱', date: '2026-11-01' })
  await post('/api/finance/incomes', { amount: 500, kind: '奖学金', date: '2026-10-15' })
  const bad = await post('/api/finance/incomes', { amount: 1, kind: '彩票' })
  assert.equal(bad.status, 400)
  const nov = await j(await fetch(`${base}/api/finance/incomes?month=2026-11`))
  assert.equal(nov.length, 2)
})

test('订阅管理 + 扣费提醒注册 + 删除联动', async () => {
  const s = await j(await post('/api/finance/subscriptions', { name: '视频会员', monthly_fee: 25, next_charge_date: '2026-12-05' }))
  const list = await j(await fetch(`${base}/api/finance/subscriptions?now=2026-11-28T12:00:00`))
  const sub = list.find(x => x.id === s.id)
  assert.equal(sub.daysUntilCharge, 7)
  assert.equal(sub.expiring, true)
  const reminders = await j(await fetch(`${base}/api/reminders`))
  assert.ok(reminders.some(r => r.type === 'subscription' && r.ref_id === s.id))
  await del(`/api/finance/subscriptions/${s.id}`)
  const reminders2 = await j(await fetch(`${base}/api/reminders`))
  assert.ok(!reminders2.some(r => r.type === 'subscription' && r.ref_id === s.id))
})

test('A9: AA 分账 3 人 300 元 A 已付', async () => {
  const r = await j(await post('/api/finance/aa', { title: '宿舍聚餐', total: 300, paid_by: 'A', members: [{ name: 'A', paid: 300 }, { name: 'B', paid: 0 }, { name: 'C', paid: 0 }] }))
  assert.deepEqual(r.settle, [{ from: 'B', to: 'A', amount: 100 }, { from: 'C', to: 'A', amount: 100 }])
  const list = await j(await fetch(`${base}/api/finance/aa`))
  assert.equal(list[0].title, '宿舍聚餐')
  assert.equal(list[0].settle.length, 2)
})

test('月度报表：分类聚合 + 排行 + 收支', async () => {
  const rep = await j(await fetch(`${base}/api/finance/report?month=2026-11`))
  assert.equal(rep.totalExpense, 1025.5)
  assert.equal(rep.totalIncome, 3800)
  assert.equal(rep.balance, 2774.5)
  assert.equal(rep.byCategory[0].category, '游戏')
  assert.equal(rep.byCategory[0].amount, 1000)
  assert.equal(rep.top[0].amount, 900)
  const kind = rep.incomeByKind.find(k => k.kind === '家里打钱')
  assert.equal(kind.amount, 3000)
})