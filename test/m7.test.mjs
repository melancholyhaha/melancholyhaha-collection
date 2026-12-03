import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-m7-'))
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

test('游戏库 CRUD + 状态', async () => {
  const g = await j(await post('/api/entertainment/games', { name: '塞尔达·王国之泪', platform: 'Switch' }))
  assert.ok(g.id > 0)
  const list = await j(await fetch(`${base}/api/entertainment/games`))
  const row = list.find(x => x.id === g.id)
  assert.equal(row.statusName, '在玩')
  await put(`/api/entertainment/games/${g.id}`, { status: 'finished' })
  const list2 = await j(await fetch(`${base}/api/entertainment/games`))
  assert.equal(list2.find(x => x.id === g.id).statusName, '已通关')
})

test('游玩时长累计 + 手动补录', async () => {
  const g = (await j(await fetch(`${base}/api/entertainment/games`)))[0]
  const bad = await post('/api/entertainment/sessions', { game_id: g.id, minutes: 0 })
  assert.equal(bad.status, 400)
  const d = new Date(); d.setDate(d.getDate() - 2)
  const p = n => String(n).padStart(2, '0')
  const twoDaysAgo = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  await post('/api/entertainment/sessions', { game_id: g.id, minutes: 60, date: twoDaysAgo })
  await post('/api/entertainment/sessions', { game_id: g.id, minutes: 70, date: twoDaysAgo })
  const list = await j(await fetch(`${base}/api/entertainment/games`))
  const row = list.find(x => x.id === g.id)
  assert.equal(row.total_minutes, 130)
  assert.equal(row.today_minutes, 0)   // today 是真实今天，记录在前天
})

test('A13 核心: 每日预算状态（累计满上限 → over）', async () => {
  const d = new Date()
  const p = n => String(n).padStart(2, '0')
  const day = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  const next = new Date(d.getTime() + 86400000)
  const nd = `${next.getFullYear()}-${p(next.getMonth() + 1)}-${p(next.getDate())}`
  await put('/api/settings', { gameBudgetMinutes: 120 })
  const ok = await j(await fetch(`${base}/api/entertainment/budget-status?now=${day}T10:00:00`))
  assert.equal(ok.played, 0)
  assert.equal(ok.over, false)
  // 今天记 130 分钟
  const g = (await j(await fetch(`${base}/api/entertainment/games`)))[0]
  await post('/api/entertainment/sessions', { game_id: g.id, minutes: 130, date: day })
  const over = await j(await fetch(`${base}/api/entertainment/budget-status?now=${day}T22:00:00`))
  assert.equal(over.played, 130)
  assert.equal(over.over, true)
  assert.equal(over.remaining, 0)
  const early = await j(await fetch(`${base}/api/entertainment/budget-status?now=${nd}T09:00:00`))
  assert.equal(early.over, false)
})

test('追剧进度 + 下次接着看', async () => {
  const s = await j(await post('/api/entertainment/shows', { name: '进击的巨人', season: 2, episode: 5 }))
  const nx = await j(await put(`/api/entertainment/shows/${s.id}/next`, {}))
  assert.equal(nx.episode, 6)
  const list = await j(await fetch(`${base}/api/entertainment/shows`))
  assert.equal(list.find(x => x.id === s.id).episode, 6)
})

test('心愿单 CRUD', async () => {
  const w = await j(await post('/api/entertainment/wishlist', { name: '黑神话·悟空', note: '等打折' }))
  const list = await j(await fetch(`${base}/api/entertainment/wishlist`))
  assert.equal(list[0].name, '黑神话·悟空')
  await del(`/api/entertainment/wishlist/${w.id}`)
  assert.equal((await j(await fetch(`${base}/api/entertainment/wishlist`))).length, 0)
})

test('本周娱乐 vs 学习对比', async () => {
  // pomodoros 本周插入（date = now 日期）
  const d = new Date()
  const p = n => String(n).padStart(2, '0')
  const today = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  await post('/api/todo/pomodoros', { minutes: 50 })
  const g = (await j(await fetch(`${base}/api/entertainment/games`)))[0]
  await post('/api/entertainment/sessions', { game_id: g.id, minutes: 30, date: today })
  const c = await j(await fetch(`${base}/api/entertainment/week-compare`))
  assert.ok(c.playMinutes >= 30)
  assert.ok(c.studyMinutes >= 50)
})

test('删除游戏联动清理时长记录', async () => {
  const g = await j(await post('/api/entertainment/games', { name: '临时游戏' }))
  await post('/api/entertainment/sessions', { game_id: g.id, minutes: 20 })
  await del(`/api/entertainment/games/${g.id}`)
  const list = await j(await fetch(`${base}/api/entertainment/games`))
  assert.ok(!list.some(x => x.id === g.id))
})