import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-fix-'))
process.env.DATA_DIR = tmp

const { createApp } = await import('../server/index.js')
const { closeDb } = await import('../server/db/index.js')

const server = createApp().listen(0)
const base = `http://127.0.0.1:${server.address().port}`
after(() => { server.close(); closeDb() })

const j = r => r.json()
const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const put = (p, body) => fetch(base + p, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const del = p => fetch(base + p, { method: 'DELETE' })

test('H2: 待办编辑标题与截止时间', async () => {
  const t = await j(await post('/api/todo/todos', { title: '旧标题', due_at: '2027-01-05 10:00' }))
  await put(`/api/todo/todos/${t.id}`, { title: '新标题', due_at: '2027-01-08 18:00' })
  const list = await j(await fetch(`${base}/api/todo/todos?now=2027-01-01T10:00:00`))
  const row = list.find(x => x.id === t.id)
  assert.equal(row.title, '新标题')
  assert.equal(row.due_at, '2027-01-08 18:00')
  await del(`/api/todo/todos/${t.id}`)
})
test('H3: 补录指定日期的时长落在该日', async () => {
  const g = await j(await post('/api/entertainment/games', { name: 'H3测试游戏' }))
  await post('/api/entertainment/sessions', { game_id: g.id, minutes: 33, date: '2027-02-01' })
  const b = await j(await fetch(`${base}/api/entertainment/budget-status?now=2027-02-01T20:00:00`))
  assert.equal(b.played, 33)
  const other = await j(await fetch(`${base}/api/entertainment/budget-status?now=2027-02-02T20:00:00`))
  assert.equal(other.played, 0)
  await del(`/api/entertainment/games/${g.id}`)
})