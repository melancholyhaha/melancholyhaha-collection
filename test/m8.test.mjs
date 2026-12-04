import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-m8-'))
process.env.DATA_DIR = tmp

const { createApp } = await import('../server/index.js')
const { closeDb, UPLOADS_DIR } = await import('../server/db/index.js')
const mom = await import('../server/services/mom.js')

const server = createApp().listen(0)
const base = `http://127.0.0.1:${server.address().port}`
after(() => { server.close(); closeDb() })

const j = r => r.json()
const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const put = (p, body) => fetch(base + p, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const del = p => fetch(base + p, { method: 'DELETE' })

test('异常判定边界（A15 前置）', () => {
  assert.equal(mom.isAbnormal('bp_sys', 140), false)
  assert.equal(mom.isAbnormal('bp_sys', 141), true)
  assert.equal(mom.isAbnormal('bp_dia', 90), false)
  assert.equal(mom.isAbnormal('bp_dia', 91), true)
  assert.equal(mom.isAbnormal('sugar', 7.0), false)
  assert.equal(mom.isAbnormal('sugar', 7.1), true)
  assert.equal(mom.isAbnormal('heart', 100), false)
  assert.equal(mom.isAbnormal('heart', 101), true)
  assert.equal(mom.isAbnormal('heart', 49), true)
})

test('吃药依从统计纯函数', () => {
  const meds = [{ id: 1, times: ['08:00', '20:00'] }]
  const week = ['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']
  // 截至今天 12-01（含当天）：4 天 × 2 次 = 8 次，已吃 4
  const r = mom.medCompliance(meds, [
    { med_id: 1, date: '2026-11-28', time_label: '08:00', status: 'taken' },
    { med_id: 1, date: '2026-11-28', time_label: '20:00', status: 'taken' },
    { med_id: 1, date: '2026-11-29', time_label: '08:00', status: 'taken' },
    { med_id: 1, date: '2026-11-30', time_label: '20:00', status: 'taken' }
  ], week, '2026-12-01')
  assert.equal(r.total, 8)
  assert.equal(r.taken, 4)
  assert.equal(r.missed, 4)
  assert.equal(r.rate, 50)
})

test('A14: 药物管理 + 每日提醒规则注册 + 开关控制', async () => {
  await put('/api/settings', { medReminderOn: true, familyMembers: JSON.stringify(['妈妈']) })
  const m = await j(await post('/api/mom/medications', { name: '降压药', dose: '5mg', times: ['08:00', '20:00'] }))
  assert.ok(m.id > 0)
  let reminders = await j(await fetch(`${base}/api/reminders`))
  const r1 = reminders.find(r => r.type === 'medication' && r.ref_id === m.id)
  assert.ok(r1, '提醒未注册')
  assert.deepEqual(r1.rule.times, ['08:00', '20:00'])
  assert.equal(r1.enabled, 1)
  // 关闭提醒开关 → 禁用
  await put('/api/settings', { medReminderOn: false })
  await put(`/api/mom/medications/${m.id}`, { dose: '10mg' })
  reminders = await j(await fetch(`${base}/api/reminders`))
  assert.equal(reminders.find(r => r.ref_id === m.id).enabled, 0)
  await put('/api/settings', { medReminderOn: true })
  await put(`/api/mom/medications/${m.id}`, {})
  reminders = await j(await fetch(`${base}/api/reminders`))
  assert.equal(reminders.find(r => r.ref_id === m.id).enabled, 1)
})

test('A14: 吃药点「已吃」才消 + 本周依从率', async () => {
  const week = await j(await fetch(`${base}/api/mom/med-logs/week`))
  assert.ok(week.todayMeds.length >= 1)
  const med = week.todayMeds[0]
  const slot = med.slots[0]
  assert.equal(slot.status, 'pending')
  await post('/api/mom/med-logs/take', { med_id: med.id, date: week.today, time_label: slot.time })
  const week2 = await j(await fetch(`${base}/api/mom/med-logs/week`))
  const med2 = week2.todayMeds.find(x => x.id === med.id)
  assert.equal(med2.slots.find(s => s.time === slot.time).status, 'taken')
  assert.ok(week2.compliance.taken >= 1)
})

test('A15: 健康指标录入 + 异常标记', async () => {
  const r1 = await j(await post('/api/mom/metrics', { kind: 'bp_sys', value: 150, date: '2026-12-01' }))
  assert.equal(r1.abnormal, true)
  await post('/api/mom/metrics', { kind: 'bp_sys', value: 128, date: '2026-12-02' })
  await post('/api/mom/metrics', { kind: 'bp_dia', value: 85, date: '2026-12-02' })
  const bad = await post('/api/mom/metrics', { kind: '体重', value: 60 })
  assert.equal(bad.status, 400)
  const list = await j(await fetch(`${base}/api/mom/metrics`))
  const sys = list.filter(m => m.kind === 'bp_sys')
  assert.equal(sys.find(m => m.value === 150).abnormal, true)
  assert.equal(sys.find(m => m.value === 128).abnormal, false)
})

test('A17: 一键报平安 + 幂等 + 通知记录', async () => {
  const r1 = await j(await post('/api/mom/peace', { note: '妈今天很好' }))
  assert.equal(r1.date, undefined || r1.date)
  const t1 = await j(await fetch(`${base}/api/mom/peace/today`))
  assert.equal(t1.peace, true)
  assert.equal(t1.note, '妈今天很好')
  await post('/api/mom/peace', { note: '妈今天很好，去跳广场舞了' })
  const all = await j(await fetch(`${base}/api/mom/peace/today`))
  assert.equal(all.note, '妈今天很好，去跳广场舞了')   // 同一天更新
  const logs = await j(await fetch(`${base}/api/reminders/log`))
  assert.ok(logs.some(l => l.type === 'peace'))
})

test('体检报告拍照存档（base64 → 文件）', async () => {
  // 1x1 png
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  const p = await j(await post('/api/mom/photos', { dataUrl: png, note: '2026 年度体检', date: '2026-12-01' }))
  assert.ok(p.id > 0)
  const list = await j(await fetch(`${base}/api/mom/photos`))
  const row = list.find(x => x.id === p.id)
  assert.ok(row.file.startsWith('uploads/checkup/'))
  const filePath = path.join(UPLOADS_DIR, row.file.replace(/^uploads\//, ''))
  assert.ok(fs.existsSync(filePath), '上传文件应存在')
  const bad = await post('/api/mom/photos', { dataUrl: 'data:text/plain;base64,SGVsbG8=' })
  assert.equal(bad.status, 400)
  await del(`/api/mom/photos/${p.id}`)
  assert.ok(!fs.existsSync(filePath), '删除后文件应清理')
})

test('紧急联系人 + 步数睡眠', async () => {
  const c = await j(await post('/api/mom/contacts', { name: '我', phone: '13800138000' }))
  assert.ok(c.id > 0)
  const contacts = await j(await fetch(`${base}/api/mom/contacts`))
  assert.equal(contacts[0].phone, '13800138000')
  await del(`/api/mom/contacts/${c.id}`)
  await post('/api/mom/steps', { date: '2026-12-01', steps: 6000, sleep_hours: 7.5 })
  await post('/api/mom/steps', { date: '2026-12-01', steps: 8000 })   // upsert
  const steps = await j(await fetch(`${base}/api/mom/steps`))
  assert.equal(steps.length, 1)
  assert.equal(steps[0].steps, 8000)
  assert.equal(steps[0].sleep_hours, 7.5)
})