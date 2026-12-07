import { Router } from 'express'
import { getDb } from '../db/index.js'
import { testConnection } from '../services/ai.js'

const router = Router()

function loadSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all()
  const s = {}
  for (const r of rows) { try { s[r.key] = JSON.parse(r.value) } catch { s[r.key] = r.value } }
  return s
}

router.post('/test', async (req, res) => {
  // 密钥只从数据库读取，不接受前端传回（前端表单显示的是掩码）；baseUrl/模型允许即时覆盖便于测试
  const body = req.body || {}
  delete body.aiKey

  const s = { ...loadSettings(getDb()), ...body }
  const result = await testConnection(s)
  res.json(result)
})


export default router