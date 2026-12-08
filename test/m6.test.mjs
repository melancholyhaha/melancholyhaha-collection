import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-m6-'))
process.env.DATA_DIR = tmp

const { createApp } = await import('../server/index.js')
const { closeDb } = await import('../server/db/index.js')
const diet = await import('../server/services/diet.js')
const ai = await import('../server/services/ai.js')

const server = createApp().listen(0)
const base = `http://127.0.0.1:${server.address().port}`
after(() => { server.close(); closeDb() })

const j = r => r.json()
const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const put = (p, body) => fetch(base + p, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const del = p => fetch(base + p, { method: 'DELETE' })

test('营养目标公式：增肌 1.6g/kg / 减脂缺口', () => {
  const gain60 = diet.calcGoals('gain', { weight: 60, height: 170 })
  assert.ok(gain60.target_calories > 2000, '增肌热量应高于 2000')
  assert.equal(gain60.target_protein, 96, '增肌 60kg 蛋白 96g')
  assert.ok(gain60.target_carbs >= 0 && gain60.target_fat > 0, '应有碳水与脂肪目标')
  const loss60 = diet.calcGoals('loss', { weight: 60, height: 170 })
  assert.ok(loss60.target_calories < gain60.target_calories, '减脂热量应低于增肌')
  for (const [w, h] of [[45, 165], [60, 170], [100, 170]]) {
    const g = diet.calcGoals('gain', { weight: w, height: h })
    assert.ok(g.target_calories > 0 && g.target_protein > 0 && g.target_carbs >= 0 && g.target_fat > 0, `${w}kg/${h}cm 目标应完整`)
  }
})

test('目标设置与读取', async () => {
  const g1 = await j(await fetch(`${base}/api/diet/goals`))
  assert.equal(g1.target_protein, 96)   // 默认 gain 60kg
  await put('/api/diet/goals', { mode: 'loss', weight: 70 })
  const g2 = await j(await fetch(`${base}/api/diet/goals`))
  assert.equal(g2.mode, 'loss')
  assert.equal(g2.target_calories, 2057)   // Mifflin×1.55-450（保底 BMR×1.1）
  assert.equal(g2.target_protein, 126)     // 1.8*70
})

test('A12 前置: 三餐记录与当日合计', async () => {
  await post('/api/diet/entries', { meal: 'breakfast', name: '鸡蛋×2', calories: 288, protein: 26.6, date: '2026-12-01' })
  await post('/api/diet/entries', { meal: 'lunch', name: '鸡胸肉饭', calories: 650, protein: 45, date: '2026-12-01' })
  await post('/api/diet/entries', { meal: 'dinner', name: '虾仁西兰花', calories: 320, protein: 30, date: '2026-12-01' })
  const e = await j(await fetch(`${base}/api/diet/entries?date=2026-12-01`))
  assert.equal(e.entries.length, 3)
  assert.equal(e.totals.calories, 1258)
  assert.equal(e.totals.protein, 101.6)
  assert.equal(e.byMeal.breakfast.length, 1)
  assert.equal(e.byMeal.lunch.length, 1)
  const bad = await post('/api/diet/entries', { meal: '宵夜', name: '泡面' })
  assert.equal(bad.status, 400)
  await del(`/api/diet/entries/${e.entries[0].id}`)
  const e2 = await j(await fetch(`${base}/api/diet/entries?date=2026-12-01`))
  assert.equal(e2.entries.length, 2)
})

test('A12: AI 拍照识别（mock）+ 无 key 拒绝', async () => {
  // 无 key → 400
  const noKey = await post('/api/diet/recognize', { image: 'data:image/jpeg;base64,xxx' })
  assert.equal(noKey.status, 400)
  // mock
  await put('/api/settings', { aiKey: 'fake', aiBaseUrl: 'https://mock/v4', aiModel: 'glm-4v' })
  const mockFoods = [
    { name: '红烧肉', portion: '一碗', calories: 450, protein: 12 },
    { name: '米饭', portion: '一碗', calories: 230, protein: 5.2 }
  ]
  ai._setFetcher(async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: '识别结果：\n' + JSON.stringify(mockFoods) } }] }) }))
  const r = await j(await post('/api/diet/recognize', { image: 'data:image/jpeg;base64,xxx' }))
  assert.equal(r.length, 2)
  assert.equal(r[0].name, '红烧肉')
  assert.equal(r[0].calories, 450)
  ai._resetFetcher()
})

test('常见食物库', async () => {
  const foods = await j(await fetch(`${base}/api/diet/common-foods`))
  assert.ok(foods.length >= 20)
  assert.ok(foods.some(f => f.name === '鸡胸肉'))
})

test('买菜清单 CRUD', async () => {
  const s = await j(await post('/api/diet/shopping', { name: '鸡胸肉 500g' }))
  await post('/api/diet/shopping', { name: '西兰花' })
  await put(`/api/diet/shopping/${s.id}`, { done: true })
  const list = await j(await fetch(`${base}/api/diet/shopping`))
  assert.equal(list.length, 2)
  const done = list.find(x => x.id === s.id)
  assert.equal(done.done, 1)
  await del(`/api/diet/shopping/${s.id}`)
  assert.equal((await j(await fetch(`${base}/api/diet/shopping`))).length, 1)
})