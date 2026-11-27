import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-m0s-'))
process.env.DATA_DIR = tmp

const { createApp } = await import('../server/index.js')
const { closeDb } = await import('../server/db/index.js')

const server = createApp().listen(0)
const base = `http://127.0.0.1:${server.address().port}`

after(() => { server.close(); closeDb() })

test('A1 前置: dist 已构建', () => {
  assert.ok(fs.existsSync('web/dist/index.html'), 'web/dist/index.html 不存在，先 npm run build')
})

test('A1 前置: 根路径返回前端页面（无登录直达）', async () => {
  const r = await fetch(base + '/')
  assert.equal(r.status, 200)
  const html = await r.text()
  assert.match(html, /id="app"/)
})

test('SPA 路由 fallback（/settings 等刷新不 404）', async () => {
  const r = await fetch(base + '/settings')
  assert.equal(r.status, 200)
  assert.match(await r.text(), /id="app"/)
})

test('/api/health 正常（页面加载依赖项）', async () => {
  const j = await (await fetch(base + '/api/health')).json()
  assert.equal(j.ok, true)
})