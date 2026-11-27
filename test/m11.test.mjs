import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-m11-'))
process.env.DATA_DIR = tmp

const { createApp } = await import('../server/index.js')
const { closeDb, DB_PATH } = await import('../server/db/index.js')
const tt = await import('../server/services/timetable.js')

const server = createApp().listen(0)
const base = `http://127.0.0.1:${server.address().port}`
after(() => { server.close(); closeDb() })

const j = r => r.json()
const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const put = (p, body) => fetch(base + p, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

test('A20 断网综合: AI 端点明确报错，其余全部功能正常', async () => {
  await put('/api/settings', { aiKey: '' })
  // AI 依赖端点：明确提示需配置，不崩
  const r1 = await post('/api/diet/recognize', { image: 'data:image/png;base64,xx' })
  assert.equal(r1.status, 400)
  const r2 = await post('/api/timetable/parse-image', { image: 'data:image/png;base64,xx' })
  assert.equal(r2.status, 400)
  const r3 = await j(await post('/api/ai/test', {}))
  assert.equal(r3.ok, false)
  assert.match(r3.error, /未配置/)
  // 其余业务端点全部正常
  const dashboard = await fetch(`${base}/api/dashboard`)
  assert.equal(dashboard.status, 200)
  for (const p of ['/api/timetable/courses', '/api/todo/todos', '/api/finance/budgets', '/api/study/grades', '/api/fitness/today', '/api/diet/goals', '/api/entertainment/games', '/api/mom/metrics', '/api/stuff/documents', '/api/diary/today']) {
    const r = await fetch(base + p)
    assert.equal(r.status, 200, `${p} 断网下应正常`)
  }
})

test('周次跨年边界（学期跨寒假）', () => {
  // 2026-12-28 开学（第1周周一）→ 2027-01-04 是第 2 周
  assert.equal(tt.computeWeekNumber('2026-12-28', new Date('2026-12-28T08:00:00')), 1)
  assert.equal(tt.computeWeekNumber('2026-12-28', new Date('2027-01-04T08:00:00')), 2)
  assert.equal(tt.computeWeekNumber('2026-12-28', new Date('2027-01-11T08:00:00')), 3)
})

test('A21/A16 前置: 主题与大字模式设置持久化', async () => {
  await put('/api/settings', { theme: 'light', bigFont: true })
  const s = await j(await fetch(`${base}/api/settings`))
  assert.equal(s.theme, 'light')
  assert.equal(s.bigFont, true)
  const Database = (await import('better-sqlite3')).default
  const db2 = new Database(DB_PATH, { readonly: true })
  const row = db2.prepare("SELECT value FROM settings WHERE key = 'bigFont'").get()
  db2.close()
  assert.equal(JSON.parse(row.value), true)
  await put('/api/settings', { theme: 'dark', bigFont: false })
})

test('M11: 演示数据脚本一键填充并落库', async () => {
  const demoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-demo-'))
  execFileSync('node', ['server/scripts/demo-data.mjs'], {
    env: { ...process.env, DATA_DIR: demoDir },
    stdio: 'pipe'
  })
  const Database = (await import('better-sqlite3')).default
  const db = new Database(path.join(demoDir, 'app.db'), { readonly: true })
  const cnt = t => db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get().c
  assert.ok(cnt('courses') >= 5, '课表')
  assert.ok(cnt('todos') >= 5, '待办')
  assert.ok(cnt('grade_records') >= 8, '成绩')
  assert.ok(cnt('expense_records') >= 8, '支出')
  assert.ok(cnt('food_entries') >= 5, '饮食')
  assert.ok(cnt('games') >= 4, '游戏')
  assert.ok(cnt('medications') >= 2, '药物')
  assert.ok(cnt('health_metrics') >= 5, '健康指标')
  assert.ok(cnt('diaries') >= 5, '日记')
  assert.equal(cnt('peace_records'), 1, '报平安')
  db.close()
})

test('PRD 文档与验收清单在位', () => {
  assert.ok(fs.existsSync('PRD.md'), 'PRD.md 应存在')
  assert.ok(fs.existsSync('DEVELOPMENT-PLAN.md'), 'DEVELOPMENT-PLAN.md 应存在')
  assert.ok(fs.existsSync('start.bat'), 'start.bat 应存在')
})