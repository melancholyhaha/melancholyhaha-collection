import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-m5-'))
process.env.DATA_DIR = tmp

const { createApp } = await import('../server/index.js')
const { closeDb } = await import('../server/db/index.js')
const fit = await import('../server/services/fitness.js')

const server = createApp().listen(0)
const base = `http://127.0.0.1:${server.address().port}`
after(() => { server.close(); closeDb() })

const j = r => r.json()
const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const put = (p, body) => fetch(base + p, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const del = p => fetch(base + p, { method: 'DELETE' })

test('容量与 PR 判定纯函数', () => {
  assert.equal(fit.setVolume({ sets: 5, reps: 5, weight: 60 }), 1500)
  assert.equal(fit.isBetterPr({ weight: 60, reps: 5 }, null), true)
  assert.equal(fit.isBetterPr({ weight: 60, reps: 5 }, { weight: 55, reps: 5 }), true)
  assert.equal(fit.isBetterPr({ weight: 55, reps: 8 }, { weight: 60, reps: 5 }), false)
  assert.equal(fit.isBetterPr({ weight: 60, reps: 8 }, { weight: 60, reps: 5 }), true)
  assert.equal(fit.isBetterPr({ weight: 60, reps: 5 }, { weight: 60, reps: 5 }), false)
  assert.equal(fit.trainingStreak(['2026-12-01', '2026-11-30'], '2026-12-01', '2026-11-30'), 2)
  assert.equal(fit.trainingStreak(['2026-11-28'], '2026-12-01', '2026-11-30'), 0)
})

test('种子动作库已插入（24 个动作，含卧推）', async () => {
  const all = await j(await fetch(`${base}/api/fitness/exercises`))
  assert.equal(all.length, 24)
  const push = await j(await fetch(`${base}/api/fitness/exercises?part=push`))
  assert.ok(push.some(e => e.name === '卧推'))
})

test('GET /today: 默认推拉腿计划（周一推 / 周二休息）', async () => {
  const mon = await j(await fetch(`${base}/api/fitness/today?now=2026-11-30T08:00:00`))
  assert.equal(mon.weekday, 1)
  assert.equal(mon.part, 'push')
  assert.match(mon.partName, /推/)
  assert.ok(mon.exercises.length >= 5)
  const tue = await j(await fetch(`${base}/api/fitness/today?now=2026-12-01T08:00:00`))
  assert.equal(tue.part, 'rest')
  assert.equal(tue.exercises.length, 0)
})

test('PUT /plan 自定义分化并回读', async () => {
  await put('/api/fitness/plan', { 2: 'upper', 4: 'lower', 6: 'full' })
  const plan = await j(await fetch(`${base}/api/fitness/plan`))
  assert.equal(plan[2], 'upper')
  assert.equal(plan[4], 'lower')
  assert.equal(plan[6], 'full')
  assert.equal(plan[1], 'push')
})

test('A11: 训练记录 → PR 自动判定与更新', async () => {
  const ex = (await j(await fetch(`${base}/api/fitness/exercises?part=push`))).find(e => e.name === '卧推')
  const r1 = await j(await post('/api/fitness/sets', { exercise_id: ex.id, sets: 5, reps: 5, weight: 55, date: '2026-12-01' }))
  assert.equal(r1.newPr, true)
  const r2 = await j(await post('/api/fitness/sets', { exercise_id: ex.id, sets: 5, reps: 5, weight: 60, date: '2026-12-01' }))
  assert.equal(r2.newPr, true)
  const r3 = await j(await post('/api/fitness/sets', { exercise_id: ex.id, sets: 5, reps: 5, weight: 60, date: '2026-12-01' }))
  assert.equal(r3.newPr, false)
  const r4 = await j(await post('/api/fitness/sets', { exercise_id: ex.id, sets: 5, reps: 8, weight: 60, date: '2026-12-01' }))
  assert.equal(r4.newPr, true)
  const prs = await j(await fetch(`${base}/api/fitness/prs`))
  const bench = prs.find(p => p.exercise_name === '卧推')
  assert.equal(bench.weight, 60)
  assert.equal(bench.reps, 8)
  const invalid = await post('/api/fitness/sets', { exercise_id: ex.id, sets: 0, reps: 5, weight: 60 })
  assert.equal(invalid.status, 400)
})

test('当天训练列表 + 容量', async () => {
  const sets = await j(await fetch(`${base}/api/fitness/sets?date=2026-12-01`))
  assert.equal(sets.length, 4)
  assert.ok(sets[0].volume > 0)
  await del(`/api/fitness/sets/${sets[sets.length - 1].id}`)
  const sets2 = await j(await fetch(`${base}/api/fitness/sets?date=2026-12-01`))
  assert.equal(sets2.length, 3)
})

test('周容量对比（本周 vs 上周）', async () => {
  // 本周（11-25 属上周，12-01 属本周，以 now=12-06 周日为界）
  await post('/api/fitness/sets', { exercise_id: (await j(await fetch(`${base}/api/fitness/exercises?part=legs`))).find(e => e.name === '深蹲').id, sets: 5, reps: 5, weight: 100, date: '2026-11-25' })
  await post('/api/fitness/sets', { exercise_id: (await j(await fetch(`${base}/api/fitness/exercises?part=legs`))).find(e => e.name === '腿举').id, sets: 4, reps: 10, weight: 200, date: '2026-12-04' })
  const v = await j(await fetch(`${base}/api/fitness/volume?now=2026-12-06T12:00:00`))
  // 本周: 12-01 三条(60*25 + 60*25 + 60*40，55kg 那条已在上一测试删除) = 5400 + 12-04 腿举 8000 = 13400
  assert.equal(v.thisWeek, 13400)
  assert.equal(v.lastWeek, 2500)  // 深蹲 5*5*100
})

test('身体数据记录', async () => {
  await post('/api/fitness/body', { date: '2026-12-01', weight: 62.5, bodyfat: 18.2 })
  await post('/api/fitness/body', { date: '2026-12-05', weight: 62.1, bodyfat: 18.0 })
  const body = await j(await fetch(`${base}/api/fitness/body`))
  assert.equal(body.length, 2)
  assert.equal(body[0].weight, 62.5)
  await del(`/api/fitness/body/${body[0].id}`)
  assert.equal((await j(await fetch(`${base}/api/fitness/body`))).length, 1)
})

test('训练日志 upsert', async () => {
  await post('/api/fitness/logs', { date: '2026-12-01', feeling: '状态好', soreness: '胸酸' })
  await post('/api/fitness/logs', { date: '2026-12-01', feeling: '状态很好', soreness: '胸酸腿酸' })
  const logs = await j(await fetch(`${base}/api/fitness/logs`))
  assert.equal(logs.length, 1)
  assert.equal(logs[0].feeling, '状态很好')
})

test('连续打卡天数', async () => {
  const s = await j(await fetch(`${base}/api/fitness/streak?now=2026-12-01T20:00:00`))
  assert.equal(s.streak, 1)   // 12-01 有记录，11-30 无
  await post('/api/fitness/sets', { exercise_id: 1, sets: 3, reps: 8, weight: 40, date: '2026-11-30' })
  const s2 = await j(await fetch(`${base}/api/fitness/streak?now=2026-12-01T20:00:00`))
  assert.equal(s2.streak, 2)
})