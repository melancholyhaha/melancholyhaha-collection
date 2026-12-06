import { Router } from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { getDb, UPLOADS_DIR, STICKER_DIR } from '../db/index.js'

const router = Router()
const MAX_STICKERS = 20

fs.mkdirSync(STICKER_DIR, { recursive: true })

function clamp(n, lo, hi, fallback) {
  const v = Number(n)
  if (!Number.isFinite(v)) return fallback
  return Math.min(hi, Math.max(lo, v))
}

// 列表：按层级 z 升序，同层按创建顺序
router.get('/', (req, res) => {
  res.json(getDb().prepare('SELECT * FROM stickers ORDER BY z ASC, id ASC').all())
})

router.post('/', (req, res) => {
  const db = getDb()
  const count = db.prepare('SELECT COUNT(*) AS c FROM stickers').get().c
  if (count >= MAX_STICKERS) {
    return res.status(400).json({ error: `最多贴 ${MAX_STICKERS} 个，先删几个` })
  }
  const b = req.body || {}
  const kind = b.kind === 'emoji' ? 'emoji' : 'image'
  let src = ''
  if (kind === 'emoji') {
    src = String(b.emoji || '').trim()
    if (!src || src.length > 16) return res.status(400).json({ error: '请选择一个表情' })
  } else {
    const m = String(b.dataUrl || '').match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/)
    if (!m) return res.status(400).json({ error: '请上传图片（png/jpg/webp）' })
    const ext = m[1] === 'jpeg' ? 'jpg' : m[1]
    const file = `sticker-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
    fs.writeFileSync(path.join(STICKER_DIR, file), Buffer.from(m[2], 'base64'))
    src = `uploads/stickers/${file}`
  }
  const x = clamp(b.x, 2, 98, 50)
  const y = clamp(b.y, 2, 98, 50)
  const w = clamp(b.w, 40, 200, 80)
  const rotate = clamp(b.rotate, -180, 180, 0)
  const z = clamp(b.z, 1, 9999, count + 1)
  const info = db.prepare('INSERT INTO stickers(kind,src,x,y,w,rotate,z,created_at) VALUES(?,?,?,?,?,?,?,?)')
    .run(kind, src, x, y, w, rotate, z, new Date().toISOString())
  res.json({ ok: true, id: info.lastInsertRowid, src })
})

router.put('/:id', (req, res) => {
  const db = getDb()
  const cur = db.prepare('SELECT * FROM stickers WHERE id = ?').get(req.params.id)
  if (!cur) return res.status(404).json({ error: '贴纸不存在' })
  const b = req.body || {}
  const x = b.x === undefined ? cur.x : clamp(b.x, 2, 98, cur.x)
  const y = b.y === undefined ? cur.y : clamp(b.y, 2, 98, cur.y)
  const w = b.w === undefined ? cur.w : clamp(b.w, 40, 200, cur.w)
  const rotate = b.rotate === undefined ? cur.rotate : clamp(b.rotate, -180, 180, cur.rotate)
  const z = b.z === undefined ? cur.z : clamp(b.z, 1, 9999, cur.z)
  db.prepare('UPDATE stickers SET x=?, y=?, w=?, rotate=?, z=? WHERE id=?')
    .run(x, y, w, rotate, z, cur.id)
  res.json({ ok: true })
})

router.delete('/:id', (req, res) => {
  const db = getDb()
  const row = db.prepare('SELECT * FROM stickers WHERE id = ?').get(req.params.id)
  if (row) {
    if (row.kind === 'image' && row.src) {
      try { fs.unlinkSync(path.join(UPLOADS_DIR, row.src.replace(/^uploads\//, ''))) } catch { /* 文件可能已不存在 */ }
    }
    db.prepare('DELETE FROM stickers WHERE id = ?').run(row.id)
  }
  res.json({ ok: true })
})

export default router