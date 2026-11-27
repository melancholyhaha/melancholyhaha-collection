import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-m9-'))
process.env.DATA_DIR = tmp

const { createApp } = await import('../server/index.js')
const { closeDb, UPLOADS_DIR } = await import('../server/db/index.js')

const server = createApp().listen(0)
const base = `http://127.0.0.1:${server.address().port}`
after(() => { server.close(); closeDb() })

const j = r => r.json()
const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const put = (p, body) => fetch(base + p, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const del = p => fetch(base + p, { method: 'DELETE' })

test('A22: 证件到期倒计时（30 天内 expiring）', async () => {
  await post('/api/stuff/documents', { kind: '学生证', name: '学生证', expire_date: '2026-12-15' })
  await post('/api/stuff/documents', { kind: '身份证', name: '身份证', expire_date: '2031-06-30' })
  const list = await j(await fetch(`${base}/api/stuff/documents?now=2026-12-01T12:00:00`))
  const stu = list.find(d => d.kind === '学生证')
  const idc = list.find(d => d.kind === '身份证')
  assert.equal(stu.daysUntil, 14)
  assert.equal(stu.expiring, true)
  assert.equal(idc.expiring, false)
  // 排序：临期在前
  assert.equal(list[0].kind, '学生证')
})

test('物品清单 CRUD', async () => {
  const i = await j(await post('/api/stuff/items', { name: 'Kindle', location: '宿舍书架', warranty_until: '2027-05-01' }))
  const list = await j(await fetch(`${base}/api/stuff/items`))
  assert.equal(list.find(x => x.id === i.id).name, 'Kindle')
  await del(`/api/stuff/items/${i.id}`)
  assert.equal((await j(await fetch(`${base}/api/stuff/items`))).length, 0)
})

test('校园卡流水', async () => {
  await post('/api/stuff/card', { amount: 200, kind: 'recharge', balance: 200, date: '2026-12-01' })
  await post('/api/stuff/card', { amount: 15.5, kind: 'consume', note: '午饭', date: '2026-12-01' })
  const bad = await post('/api/stuff/card', { amount: 10, kind: '转账' })
  assert.equal(bad.status, 400)
  const list = await j(await fetch(`${base}/api/stuff/card`))
  assert.equal(list.length, 2)
})

test('出行模板种子 + 一键生成打包清单', async () => {
  const tpls = await j(await fetch(`${base}/api/stuff/travel/templates`))
  const names = tpls.map(t => t.name)
  assert.deepEqual(names.sort(), ['旅行', '回家', '露营'].sort())
  const home = tpls.find(t => t.name === '回家')
  const pack = await j(await post('/api/stuff/travel/pack', { template_name: '回家' }))
  assert.equal(pack.items.length, home.items.length)
  assert.ok(pack.items.every(i => i.done === false))
  // 勾选一项
  pack.items[0].done = true
  await put(`/api/stuff/travel/packs/${pack.id}`, { items: pack.items })
  const packs = await j(await fetch(`${base}/api/stuff/travel/packs`))
  assert.equal(packs[0].items[0].done, true)
  await del(`/api/stuff/travel/packs/${pack.id}`)
  assert.equal((await j(await fetch(`${base}/api/stuff/travel/packs`))).length, 0)
})

test('车票归档（含截图）', async () => {
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  const t = await j(await post('/api/stuff/tickets', { kind: 'train', info: 'G123 北京西-武汉 12-01 08:00', dataUrl: png, date: '2026-12-01' }))
  const list = await j(await fetch(`${base}/api/stuff/tickets`))
  const row = list.find(x => x.id === t.id)
  assert.ok(row.file.startsWith('uploads/tickets/'))
  assert.ok(fs.existsSync(path.join(UPLOADS_DIR, row.file.replace(/^uploads\//, ''))))
  const t2 = await j(await post('/api/stuff/tickets', { kind: 'flight', info: '无截图订单' }))
  assert.equal((await j(await fetch(`${base}/api/stuff/tickets`))).find(x => x.id === t2.id).file, null)
  await del(`/api/stuff/tickets/${t.id}`)
  assert.ok(!fs.existsSync(path.join(UPLOADS_DIR, row.file.replace(/^uploads\//, ''))))
})

test('日记 upsert + 当天读取', async () => {
  await post('/api/diary', { content: '今天训练很累', mood: 3, date: '2026-12-01' })
  await post('/api/diary', { content: '今天训练很累但是值得', mood: 4, date: '2026-12-01' })
  const today = await j(await fetch(`${base}/api/diary/today?now=2026-12-01T20:00:00`))
  assert.equal(today.diary.content, '今天训练很累但是值得')
  assert.equal(today.diary.mood, 4)
})

test('情绪曲线（30 天）', async () => {
  await post('/api/diary', { content: '开心', mood: 5, date: '2026-11-25' })
  const curve = await j(await fetch(`${base}/api/diary/mood-curve?now=2026-12-01T12:00:00`))
  assert.equal(curve.length, 30)
  assert.equal(curve[curve.length - 1].mood, 4)
  assert.equal(curve.find(c => c.date === '2026-11-25').mood, 5)
  assert.equal(curve.find(c => c.date === '2026-11-20').mood, null)
})

test('去年的今天', async () => {
  await post('/api/diary', { content: '去年的今天在准备期末', mood: 2, date: '2025-12-01' })
  const ly = await j(await fetch(`${base}/api/diary/last-year?now=2026-12-01T12:00:00`))
  assert.equal(ly.date, '2025-12-01')
  assert.match(ly.diary.content, /期末/)
  const ly2 = await j(await fetch(`${base}/api/diary/last-year?now=2026-12-02T12:00:00`))
  assert.equal(ly2.diary, null)
})