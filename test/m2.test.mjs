import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-m2-'))
process.env.DATA_DIR = tmp

const { createApp } = await import('../server/index.js')
const { closeDb } = await import('../server/db/index.js')
const todo = await import('../server/services/todo.js')

const server = createApp().listen(0)
const base = `http://127.0.0.1:${server.address().port}`
after(() => { server.close(); closeDb() })

const j = r => r.json()
const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const put = (p, body) => fetch(base + p, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

test('A7 核心: dueInfo 倒计时文案与紧急分级', () => {
  const now = new Date('2026-12-01T10:00:00')
  assert.deepEqual(todo.dueInfo('2026-12-01 22:00', 24, now), { level: 'red', text: '剩 12 小时', overdue: false })
  assert.deepEqual(todo.dueInfo('2026-12-01 10:30', 24, now), { level: 'red', text: '剩 0 小时 30 分', overdue: false })
  assert.deepEqual(todo.dueInfo('2026-12-05 10:00', 24, now), { level: 'orange', text: '剩 4 天', overdue: false })
  assert.deepEqual(todo.dueInfo('2026-12-20 10:00', 24, now), { level: 'normal', text: '剩 19 天', overdue: false })
  assert.deepEqual(todo.dueInfo('2026-11-30 08:00', 24, now), { level: 'red', text: '已逾期 26 小时', overdue: true })
  assert.deepEqual(todo.dueInfo(null, 24, now), { level: 'none', text: '', overdue: false })
})

test('习惯连续打卡天数', () => {
  assert.equal(todo.habitStreak(['2026-11-30', '2026-11-29', '2026-11-28'], '2026-12-01', '2026-11-30'), 3)
  assert.equal(todo.habitStreak(['2026-12-01', '2026-11-30'], '2026-12-01', '2026-11-30'), 2)
  assert.equal(todo.habitStreak(['2026-11-28'], '2026-12-01', '2026-11-30'), 0)
  assert.equal(todo.habitStreak([], '2026-12-01', '2026-11-30'), 0)
})

test('AA 分账算法（A9 前置）', () => {
  const r = todo.aaSettle(300, [{ name: 'A', paid: 300 }, { name: 'B', paid: 0 }, { name: 'C', paid: 0 }])
  assert.deepEqual(r, [{ from: 'B', to: 'A', amount: 100 }, { from: 'C', to: 'A', amount: 100 }])
  const r2 = todo.aaSettle(90, [{ name: 'A', paid: 0 }, { name: 'B', paid: 90 }])
  assert.equal(r2.length, 1)
  assert.equal(r2[0].amount, 45)
  assert.equal(r2[0].from, 'A')
})

test('待办 CRUD + 完成切换', async () => {
  const r = await j(await post('/api/todo/todos', { title: '高数作业', due_at: '2026-12-01 22:00' }))
  assert.ok(r.id > 0)
  const list = await j(await fetch(`${base}/api/todo/todos?now=2026-12-01T20:00:00`))
  const t = list.find(x => x.id === r.id)
  assert.equal(t.level, 'red')
  assert.match(t.text, /剩/)
  await put(`/api/todo/todos/${r.id}`, { done: true })
  const list2 = await j(await fetch(`${base}/api/todo/todos?now=2026-12-01T20:00:00`))
  assert.equal(list2.find(x => x.id === r.id).done, 1)
  await fetch(`${base}/api/todo/todos/${r.id}`, { method: 'DELETE' })
})

test('考试倒计时', async () => {
  const r = await j(await post('/api/todo/exams', { name: '四六级', exam_date: '2026-12-19' }))
  assert.ok(r.id > 0)
  const list = await j(await fetch(`${base}/api/todo/exams?now=2026-12-01T12:00:00`))
  assert.equal(list.find(e => e.id === r.id).days, 18)
})

test('习惯打卡与连续天数', async () => {
  const h = await j(await post('/api/todo/habits', { name: '早起' }))
  const before = await j(await fetch(`${base}/api/todo/habits`))
  assert.equal(before.find(x => x.id === h.id).checkedToday, false)
  const c1 = await j(await post(`/api/todo/habits/${h.id}/check`, {}))
  assert.equal(c1.checked, true)
  const mid = await j(await fetch(`${base}/api/todo/habits`))
  const habit = mid.find(x => x.id === h.id)
  assert.equal(habit.checkedToday, true)
  assert.ok(habit.streak >= 1)
  const c2 = await j(await post(`/api/todo/habits/${h.id}/check`, {}))
  assert.equal(c2.checked, false)
})

test('番茄钟记录与统计', async () => {
  const p1 = await j(await post('/api/todo/pomodoros', { minutes: 25 }))
  await post('/api/todo/pomodoros', { minutes: 25 })
  const today = await j(await fetch(`${base}/api/todo/pomodoros/today`))
  assert.equal(today.count, 2)
  assert.equal(today.totalMinutes, 50)
  const week = await j(await fetch(`${base}/api/todo/pomodoros/week`))
  assert.ok(Array.isArray(week))
  assert.ok(week.length >= 1)
})