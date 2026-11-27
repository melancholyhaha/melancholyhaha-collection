import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-m4-'))
process.env.DATA_DIR = tmp

const { createApp } = await import('../server/index.js')
const { closeDb } = await import('../server/db/index.js')
const study = await import('../server/services/study.js')

const server = createApp().listen(0)
const base = `http://127.0.0.1:${server.address().port}`
after(() => { server.close(); closeDb() })

const j = r => r.json()
const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const put = (p, body) => fetch(base + p, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const del = p => fetch(base + p, { method: 'DELETE' })

test('4.0 制绩点换算边界', () => {
  assert.equal(study.scoreToGp(100, '4.0'), 4.0)
  assert.equal(study.scoreToGp(90, '4.0'), 4.0)
  assert.equal(study.scoreToGp(89, '4.0'), 3.7)
  assert.equal(study.scoreToGp(85, '4.0'), 3.7)
  assert.equal(study.scoreToGp(84, '4.0'), 3.3)
  assert.equal(study.scoreToGp(78, '4.0'), 3.0)
  assert.equal(study.scoreToGp(60, '4.0'), 1.0)
  assert.equal(study.scoreToGp(59, '4.0'), 0)
})

test('5.0 制绩点换算', () => {
  assert.equal(study.scoreToGp(60, '5.0'), 1.0)
  assert.equal(study.scoreToGp(70, '5.0'), 2.0)
  assert.equal(study.scoreToGp(92, '5.0'), 4.2)
  assert.equal(study.scoreToGp(100, '5.0'), 5.0)
  assert.equal(study.scoreToGp(59, '5.0'), 0)
})

test('A10 核心: 加权 GPA 与手算一致', () => {
  // 4学分92分 + 3学分85分 + 2学分78分
  // GPA = (4*4.0 + 3*3.7 + 2*3.0) / 9 = 33.1/9 = 3.678
  // 加权平均分 = (4*92 + 3*85 + 2*78) / 9 = 779/9 = 86.56
  const r = study.calcGpa([{ credit: 4, score: 92 }, { credit: 3, score: 85 }, { credit: 2, score: 78 }], '4.0')
  assert.equal(r.gpa, 3.678)
  assert.equal(r.weightedAvg, 86.56)
  assert.equal(r.totalCredits, 9)
})

test('GPA API 与手算一致 + 保研差距', async () => {
  await post('/api/study/grades', { course: '高等数学', credit: 4, score: 92 })
  await post('/api/study/grades', { course: '大学英语', credit: 3, score: 85 })
  await post('/api/study/grades', { course: '思政', credit: 2, score: 78 })
  const g = await j(await post('/api/study/gpa', { scale: '4.0', target: 3.5 }))
  assert.equal(g.gpa, 3.678)
  assert.equal(g.gap, -0.178)
  // 保研模拟：假设新增 3 学分 95 分 → (33.1 + 12)/12 = 3.758
  const sim = await j(await post('/api/study/gpa', { scale: '4.0', target: 3.8, hypothetical: [{ credit: 3, score: 95 }] }))
  assert.equal(sim.gpa, 3.758)
  assert.equal(sim.gap, 0.042)
})

test('成绩 CRUD', async () => {
  const list = await j(await fetch(`${base}/api/study/grades`))
  const id = list[0].id
  await put(`/api/study/grades/${id}`, { score: 88 })
  const after2 = await j(await fetch(`${base}/api/study/grades`))
  assert.equal(after2.find(g => g.id === id).score, 88)
  await del(`/api/study/grades/${id}`)
  const after3 = await j(await fetch(`${base}/api/study/grades`))
  assert.equal(after3.length, 2)
})

test('竞赛/证书/项目 CRUD', async () => {
  const c = await j(await post('/api/study/competitions', { name: '蓝桥杯', category: 'competition', target_date: '2027-04-10' }))
  await put(`/api/study/competitions/${c.id}`, { status: 'doing', progress: 60 })
  const list = await j(await fetch(`${base}/api/study/competitions`))
  const row = list.find(x => x.id === c.id)
  assert.equal(row.status, 'doing')
  assert.equal(row.progress, 60)
  await del(`/api/study/competitions/${c.id}`)
  assert.equal((await j(await fetch(`${base}/api/study/competitions`))).length, 0)
})

test('里程碑分组（考研/四六级节点）', async () => {
  await post('/api/study/milestones', { plan_name: '考研', node_name: '网上报名', node_date: '2026-10-25', sort: 1 })
  await post('/api/study/milestones', { plan_name: '考研', node_name: '初试', node_date: '2026-12-20', sort: 2 })
  await post('/api/study/milestones', { plan_name: '四六级', node_name: '考试', node_date: '2026-12-19', sort: 1 })
  const plans = await j(await fetch(`${base}/api/study/milestones`))
  assert.equal(plans['考研'].length, 2)
  assert.equal(plans['四六级'].length, 1)
  const mid = plans['考研'][0].id
  await put(`/api/study/milestones/${mid}`, { done: true })
  const plans2 = await j(await fetch(`${base}/api/study/milestones`))
  assert.equal(plans2['考研'].find(m => m.id === mid).done, 1)
})