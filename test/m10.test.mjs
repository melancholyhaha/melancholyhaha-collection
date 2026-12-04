import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-m10-'))
process.env.DATA_DIR = tmp

const { createRequire } = await import('node:module')
const require = createRequire(import.meta.url)
const AdmZip = require('adm-zip')

const { createApp } = await import('../server/index.js')
const { closeDb, DB_PATH, UPLOADS_DIR } = await import('../server/db/index.js')

const server = createApp().listen(0)
const base = `http://127.0.0.1:${server.address().port}`
after(() => { server.close(); closeDb() })

const j = r => r.json()
const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const put = (p, body) => fetch(base + p, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

test('M10 前置: 准备九卡数据', async () => {
  await put('/api/settings', { semesterStart: '2026-11-30', gameBudgetMinutes: 120, familyMembers: JSON.stringify(['妈妈']) })
  await post('/api/timetable/courses', { name: '高等数学', weekday: 2, startTime: '10:00', endTime: '11:40', weekStart: 1, weekEnd: 16, weekType: 'all', force: true })
  await post('/api/todo/todos', { title: '今晚交实验报告', due_at: '2026-12-01 22:00' })
  await put('/api/finance/budgets', { '吃饭': 1000 })
  await post('/api/finance/expenses', { amount: 25.5, category: '吃饭', date: '2026-12-01' })
  const h = await j(await post('/api/todo/habits', { name: '早起' }))
  await post(`/api/todo/habits/${h.id}/check?now=2026-12-01T08:00:00`, {})
  await post('/api/todo/pomodoros', { minutes: 25 })
  const g = await j(await post('/api/entertainment/games', { name: '测试游戏' }))
  await post('/api/entertainment/sessions', { game_id: g.id, minutes: 45, date: '2026-12-01' })
  await post('/api/mom/peace?now=2026-12-01T08:00:00', { note: '妈今天很好' })
  await post('/api/mom/metrics', { kind: 'bp_sys', value: 128, date: '2026-12-01' })
  await post('/api/mom/medications', { name: '钙片', dose: '1片', times: ['08:00'] })
})

test('A12/首页聚合: dashboard 一次返回九卡', async () => {
  const d = await j(await fetch(`${base}/api/dashboard?now=2026-12-01T09:30:00`))
  assert.equal(d.week, 1)
  assert.equal(d.courses.list.length, 1)
  assert.equal(d.courses.next.name, '高等数学')
  assert.equal(d.courses.next.minutesLeft, 30)
  assert.equal(d.courses.remainingToday, 1)
  assert.ok(d.todos.some(t => t.title === '今晚交实验报告' && t.level === 'red'))
  assert.equal(d.wallet.limit, 1000)
  assert.equal(d.wallet.spent, 25.5)
  assert.equal(d.wallet.remaining, 974.5)
  assert.equal(d.wallet.level, 'normal')
  assert.match(d.training.partName, /休息|腿/)   // 12-01 周二默认 rest
  assert.equal(d.diet.calories, 0)
  assert.equal(d.diet.targetProtein, 96)
  assert.equal(d.habits.length, 1)
  assert.equal(d.habits[0].checked, true)
  assert.equal(d.mom.peace, true)
  assert.equal(d.mom.metricsRecorded, true)
  assert.equal(d.mom.medStatus, 'partial')   // 钙片 08:00 已过但未吃 → partial
})

test('首页心情一句话写入日记', async () => {
  const r = await j(await post('/api/dashboard/mood?now=2026-12-01T13:00:00', { content: '今天心情不错' }))
  assert.equal(r.ok, true)
  const d = await j(await fetch(`${base}/api/dashboard?now=2026-12-01T13:00:00`))
  assert.equal(d.mood.content, '今天心情不错')
  const diary = await j(await fetch(`${base}/api/diary/today?now=2026-12-01T13:00:00`))
  assert.equal(diary.diary.content, '今天心情不错')
})

test('A19 核心: 一键备份 → 新增数据 → 恢复 → 与备份时刻一致', async () => {
  // 1. 备份前数据：支出 1 笔 + 体检照片 1 张
  await post('/api/mom/photos', { dataUrl: PNG, note: '体检报告A', date: '2026-12-01' })
  // 2. 导出备份 zip
  const resp = await fetch(`${base}/api/settings/backup`)
  assert.equal(resp.status, 200)
  const buf = Buffer.from(await resp.arrayBuffer())
  const zipPath = path.join(tmp, 'backup.zip')
  fs.writeFileSync(zipPath, buf)

  const zip = new AdmZip(zipPath)
  const names = zip.getEntries().map(e => e.entryName)
  assert.ok(names.includes('app.db'), '备份应包含 app.db')
  assert.ok(names.some(n => n.startsWith('uploads/checkup/')), '备份应包含体检照片')
  // 3. 备份后再新增两笔数据
  await post('/api/finance/expenses', { amount: 999, category: '游戏', date: '2026-12-02' })
  await post('/api/todo/todos', { title: '备份后的新待办' })
  const before = await j(await fetch(`${base}/api/finance/expenses`))
  assert.equal(before.length, 2)
  // 4. 恢复
  const r = await j(await post('/api/settings/restore', { zipBase64: buf.toString('base64') }))
  assert.equal(r.ok, true)
  // 5. 恢复后：新增数据消失，回到备份时刻
  const afterRestore = await j(await fetch(`${base}/api/finance/expenses`))
  assert.equal(afterRestore.length, 1)
  assert.equal(afterRestore[0].amount, 25.5)
  const todos = await j(await fetch(`${base}/api/todo/todos`))
  assert.equal(todos.length, 1)   // 只有备份前的那个
  assert.ok(!todos.some(t => t.title === '备份后的新待办'))
  // 体检照片文件恢复
  const photos = await j(await fetch(`${base}/api/mom/photos`))
  assert.equal(photos.length, 1)
  const photoFile = path.join(UPLOADS_DIR, photos[0].file.replace(/^uploads\//, ''))
  assert.ok(fs.existsSync(photoFile), '恢复后照片文件应存在')
})

test('清空数据（reset）后 app 正常重建', async () => {
  const r = await j(await post('/api/settings/reset', {}))
  assert.equal(r.ok, true)
  const d = await j(await fetch(`${base}/api/dashboard?now=2026-12-01T12:00:00`))
  assert.equal(d.courses.list.length, 0)
  assert.equal(d.todos.length, 0)
  assert.equal(d.mom.peace, false)
  const exp = await j(await fetch(`${base}/api/finance/expenses`))
  assert.equal(exp.length, 0)
  // 重建后还能正常写入
  const w = await j(await post('/api/finance/expenses', { amount: 10, category: '吃饭' }))
  assert.ok(w.id > 0)
})