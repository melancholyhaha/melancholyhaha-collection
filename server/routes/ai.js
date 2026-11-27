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
  const s = { ...loadSettings(getDb()), ...(req.body || {}) }
  const result = await testConnection(s)
  res.json(result)
})

export default router