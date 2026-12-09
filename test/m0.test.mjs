import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-m0-'))
process.env.DATA_DIR = tmp

const { createApp } = await import('../server/index.js')
const { getDb, closeDb, DB_PATH } = await import('../server/db/index.js')
const { computeDueReminders } = await import('../server/services/reminder.js')
const ai = await import('../server/services/ai.js')
const { SETTINGS_DEFAULTS } = await import('../server/routes/settings.js')

const server = createApp().listen(0)
const base = `http://127.0.0.1:${server.address().port}`

after(() => {
  server.close()
  closeDb()
})

const j = (r) => r.json()
const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const put = (p, body) => fetch(base + p, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

test('A2 核心: settings 写入后立即持久化到磁盘文件', async () => {
  const r = await put('/api/settings', { theme: 'light', aiKey: 'k-test-123' })
  assert.equal(r.status, 200)
  const s = await j(await fetch(`${base}/api/settings`))
  assert.equal(s.theme, 'light')
  assert.equal(s.aiKey, '****', '接口层 10 位 key 应整体掩码（Y1 脱敏）')
  // 用第二个只读连接打开同一 db 文件，验证 WAL 已提交落盘
  const Database = (await import('better-sqlite3')).default
  const db2 = new Database(DB_PATH, { readonly: true })
  const row = db2.prepare("SELECT value FROM settings WHERE key = 'theme'").get()
  const rowAi = db2.prepare("SELECT value FROM settings WHERE key = 'aiKey'").get()
  db2.close()
  assert.equal(JSON.parse(row.value), 'light')
  assert.equal(JSON.parse(rowAi.value), 'k-test-123', '磁盘应存完整明文（脱敏只在接口层）')
})

test('主题默认浅色（未设置时 light）', () => {
  assert.equal(SETTINGS_DEFAULTS.theme, 'light')
})

test('reminder 规则 CRUD', async () => {
  const r = await j(await post('/api/reminders', { type: 'medication', title: '降压药', rule: { kind: 'daily', times: ['08:00'] }, lead_minutes: 0 }))
  assert.ok(r.id > 0)
  const list = await j(await fetch(`${base}/api/reminders`))
  assert.equal(list.length, 1)
  assert.deepEqual(list[0].rule, { kind: 'daily', times: ['08:00'] })
  await put(`/api/reminders/${r.id}`, { enabled: false })
  const list2 = await j(await fetch(`${base}/api/reminders`))
  assert.equal(list2[0].enabled, 0)
  await put(`/api/reminders/${r.id}`, { enabled: true })
  const del = await fetch(`${base}/api/reminders/${r.id}`, { method: 'DELETE' })
  assert.equal((await j(del)).ok, true)
  assert.equal((await j(await fetch(`${base}/api/reminders`))).length, 0)
})

test('computeDueReminders: daily + 提前量 + 触发窗口', () => {
  const rules = [{ id: 1, type: 'medication', title: '早药', rule: { kind: 'daily', times: ['08:00'] }, lead_minutes: 15, enabled: 1 }]
  assert.equal(computeDueReminders(rules, new Date('2026-12-01T07:46:00')).length, 1)
  assert.equal(computeDueReminders(rules, new Date('2026-12-01T07:00:00')).length, 0)
  assert.equal(computeDueReminders(rules, new Date('2026-12-01T10:00:00')).length, 0)
  assert.equal(computeDueReminders(rules.filter(() => false), new Date('2026-12-01T07:46:00')).length, 0)
})

test('computeDueReminders: weekly 指定星期触发', () => {
  const rules = [{ id: 2, type: 'course', title: '高数', rule: { kind: 'weekly', weekdays: [1], time: '08:00' }, lead_minutes: 15, enabled: 1 }]
  assert.equal(computeDueReminders(rules, new Date('2026-11-30T08:00:00')).length, 1)
  assert.equal(computeDueReminders(rules, new Date('2026-12-01T08:00:00')).length, 0)
})

test('computeDueReminders: once 指定日期触发', () => {
  const rules = [{ id: 3, type: 'custom', title: '复诊', rule: { kind: 'once', at: '2026-12-01 10:00' }, lead_minutes: 0, enabled: 1 }]
  assert.equal(computeDueReminders(rules, new Date('2026-12-01T10:30:00')).length, 1)
  assert.equal(computeDueReminders(rules, new Date('2026-12-02T10:30:00')).length, 0)
})

test('GET /pending: fresh 去重 + unacked 点确认才消', async () => {
  const r = await j(await post('/api/reminders', { type: 'medication', title: '降压药', rule: { kind: 'daily', times: ['08:00'] }, lead_minutes: 0 }))
  assert.ok(r.id > 0)
  const p1 = await j(await fetch(`${base}/api/reminders/pending?now=2026-12-01T08:05:00`))
  assert.equal(p1.fresh.length, 1)
  assert.equal(p1.unacked.length, 1)
  const p2 = await j(await fetch(`${base}/api/reminders/pending?now=2026-12-01T08:06:00`))
  assert.equal(p2.fresh.length, 0)
  assert.equal(p2.unacked.length, 1)
  const ack = await j(await post(`/api/reminders/ack/${p1.unacked[0].logId}`, {}))
  assert.equal(ack.ok, true)
  const p3 = await j(await fetch(`${base}/api/reminders/pending?now=2026-12-01T08:07:00`))
  assert.equal(p3.fresh.length, 0)
  assert.equal(p3.unacked.length, 0)
  const log = await j(await fetch(`${base}/api/reminders/log`))
  assert.equal(log.length, 1)
  assert.equal(log[0].ack, 1)
})

test('AI: parseJsonLoose 容错解析', () => {
  assert.deepEqual(ai.parseJsonLoose('```json\n[{"a":1}]\n```'), [{ a: 1 }])
  assert.deepEqual(ai.parseJsonLoose('识别结果如下：{"x":2} 以上'), { x: 2 })
  assert.equal(ai.parseJsonLoose(''), null)
  assert.equal(ai.parseJsonLoose('没有 json 内容'), null)
})

test('AI: testConnection mock 成功/失败', async () => {
  ai._setFetcher(async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: '成功' } }] }) }))
  const ok = await j(await post('/api/ai/test', { aiBaseUrl: 'https://mock/api' }))
  assert.equal(ok.ok, true)
  ai._setFetcher(async () => ({ ok: false, status: 401, text: async () => 'unauthorized' }))
  const bad = await j(await post('/api/ai/test', { aiBaseUrl: 'https://mock/api' }))
  assert.equal(bad.ok, false)
  assert.match(bad.error, /401/)
  ai._resetFetcher()
  await put('/api/settings', { aiKey: '' })
  const noKey = await j(await post('/api/ai/test', {}))
  assert.equal(noKey.ok, false)
  assert.match(noKey.error, /未配置/)
})

test('schema 建表完整（核心表存在）', () => {
  const db = getDb()
  for (const t of ['settings', 'reminders', 'notification_log', 'courses', 'todos', 'expense_records', 'medications', 'diaries', 'games']) {
    assert.ok(db.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name=?`).get(t), `缺表 ${t}`)
  }
})