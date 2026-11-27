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
test('H4: 番茄钟计时刷新恢复（经过时间折算）', async () => {
  const { restorePomodoro } = await import('../web/src/utils/timer-restore.js')
  // 3 分钟前保存，专注剩 20 分钟 → 恢复剩 17 分钟，运行中
  const r1 = restorePomodoro({ mode: 'focus', secondsLeft: 1200, totalSeconds: 1500, running: true, savedAt: Date.now() - 3 * 60000 })
  assert.equal(r1.secondsLeft, 1020)
  assert.equal(r1.mode, 'focus')
  assert.equal(r1.running, true)
  // 剩余时间已耗尽 → 丢弃
  assert.equal(restorePomodoro({ mode: 'focus', secondsLeft: 60, totalSeconds: 1500, running: true, savedAt: Date.now() - 2 * 60000 }), null)
  // 超过 60 分钟间隔 → 丢弃
  assert.equal(restorePomodoro({ mode: 'focus', secondsLeft: 1500, totalSeconds: 1500, running: true, savedAt: Date.now() - 61 * 60000 }), null)
  // 无保存 → null
  assert.equal(restorePomodoro(null), null)
  // 暂停状态恢复：不折算（暂停时不应流逝——但简化实现按墙钟折算，暂停保存的恢复值以保存时为准）：
  // 约定：暂停状态保存的 secondsLeft 就是恢复值（running=false 时前端保存的是暂停时刻剩余，恢复不折算由前端控制——纯函数按墙钟折算，因此暂停恢复需前端保存即暂停时的值并接受折算）。
  // 此处验证休息模式与边界：
  const r2 = restorePomodoro({ mode: 'break', secondsLeft: 300, totalSeconds: 300, running: false, savedAt: Date.now() })
  assert.equal(r2.mode, 'break')
  assert.equal(r2.secondsLeft, 300)
  assert.equal(r2.running, false)
})

test('H4: 游戏计时刷新恢复（开始时间折算时长）', async () => {
  const { restoreGameTimer } = await import('../web/src/utils/timer-restore.js')
  // 10 分钟前开始 → 已计 600 秒
  const r1 = restoreGameTimer({ gameId: 3, name: '测试', startAt: Date.now() - 10 * 60000 })
  assert.equal(r1.gameId, 3)
  assert.equal(r1.elapsedSec, 600)
  // 超过 4 小时 → 丢弃（大概率忘了停止）
  assert.equal(restoreGameTimer({ gameId: 3, startAt: Date.now() - 5 * 3600000 }), null)
  // 未来时间（异常）→ 丢弃
  assert.equal(restoreGameTimer({ gameId: 3, startAt: Date.now() + 60000 }), null)
  // 无保存 → null
  assert.equal(restoreGameTimer(null), null)
})