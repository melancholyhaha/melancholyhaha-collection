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
  delete body.asrKey
  const s = { ...loadSettings(getDb()), ...body }
  const result = await testConnection(s)
  res.json(result)
})

// 语音识别（ASR）后端降级通道：浏览器语音不可用时，前端录音 → base64 → 这里转发
// 转发到 OpenAI 兼容的 {aiBaseUrl}/audio/transcriptions（Bearer asrKey）
router.post('/asr', async (req, res) => {
  const db = getDb()
  const s = loadSettings(db)
  const asrKey = String(s.asrKey || '')
  if (!asrKey) return res.status(400).json({ error: '请先在设置里填写语音识别密钥（asrKey）' })
  const { audio, mime = 'audio/webm' } = req.body || {}
  const m = String(audio || '').match(/^data:audio\/[^;]+;base64,(.+)$/)
  if (!m) return res.status(400).json({ error: '缺少音频数据（应为 base64 dataURL）' })
  try {
    const baseUrl = (s.aiBaseUrl || 'https://open.bigmodel.cn/api/paas/v4').replace(/\/+$/, '')
    const buf = Buffer.from(m[1], 'base64')
    const form = new FormData()
    form.append('file', new Blob([buf], { type: mime }), 'audio.webm')
    form.append('model', 'glm-asr')
    const upstream = await fetch(`${baseUrl}/audio/transcriptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${asrKey}` },
      body: form
    })
    if (!upstream.ok) {
      const t = await upstream.text().catch(() => '')
      return res.status(502).json({ error: `ASR 服务返回错误 ${upstream.status}: ${String(t).slice(0, 200)}` })
    }
    const j = await upstream.json()
    res.json({ ok: true, text: String(j.text || '') })
  } catch (e) {
    res.status(502).json({ error: `ASR 转发失败：${String(e.message || e).slice(0, 200)}` })
  }
})

export default router