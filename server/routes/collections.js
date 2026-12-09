import fs from 'node:fs'
import path from 'node:path'
import { Router } from 'express'
import { getDb, todayStr, UPLOADS_DIR } from '../db/index.js'

const router = Router()
const KINDS = ['music', 'movie', 'book', 'link']

const COVER_DIR = path.join(UPLOADS_DIR, 'covers')
fs.mkdirSync(COVER_DIR, { recursive: true })

function normalizeKind(k) {
  return KINDS.includes(k) ? k : 'music'
}

// 列表：?kind=music 按类型过滤；不传则按类型 + 播放次数排序
router.get('/', (req, res) => {
  const db = getDb()
  const kind = req.query.kind
  const rows = kind
    ? db.prepare('SELECT * FROM collections WHERE kind = ? ORDER BY play_count DESC, id DESC').all(normalizeKind(kind))
    : db.prepare('SELECT * FROM collections ORDER BY kind, play_count DESC, id DESC').all()
  res.json(rows)
})

// 今日推荐：按日期做种子，当天稳定不随机跳动
router.get('/daily', (req, res) => {
  const db = getDb()
  const kind = normalizeKind(req.query.kind || 'music')
  const rows = db.prepare('SELECT * FROM collections WHERE kind = ? ORDER BY id').all(kind)
  if (!rows.length) return res.json(null)
  const seed = Number(todayStr().replace(/-/g, ''))
  const idx = seed % rows.length
  res.json({ ...rows[idx], reason: '今日随机' })
})

router.post('/', (req, res) => {
  const db = getDb()
  const b = req.body || {}
  const title = b.title === undefined ? '' : String(b.title).trim()
  if (!title) return res.status(400).json({ error: '标题必填' })
  const info = db.prepare(`INSERT INTO collections(kind,title,subtitle,url,cover,note,rating,play_count,last_active,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?)`).run(
    normalizeKind(b.kind),
    title,
    b.subtitle ?? '',
    b.url ?? '',
    b.cover ?? '',
    b.note ?? '',
    Number(b.rating) || 0,
    0,
    null,
    new Date().toISOString()
  )
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.put('/:id', (req, res) => {
  const db = getDb()
  const cur = db.prepare('SELECT * FROM collections WHERE id = ?').get(req.params.id)
  if (!cur) return res.status(404).json({ error: '收藏不存在' })
  const b = req.body || {}
  const title = b.title === undefined ? cur.title : String(b.title).trim()
  if (!title) return res.status(400).json({ error: '标题必填' })
  db.prepare(`UPDATE collections SET kind=?, title=?, subtitle=?, url=?, cover=?, note=?, rating=? WHERE id=?`).run(
    b.kind === undefined ? cur.kind : normalizeKind(b.kind),
    title,
    b.subtitle === undefined ? cur.subtitle : b.subtitle,
    b.url === undefined ? cur.url : b.url,
    b.cover === undefined ? cur.cover : b.cover,
    b.note === undefined ? cur.note : b.note,
    b.rating === undefined ? cur.rating : (Number(b.rating) || 0),
    cur.id
  )
  res.json({ ok: true })
})

router.delete('/:id', (req, res) => {
  getDb().prepare('DELETE FROM collections WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// 封面上传：dataURL → uploads/covers/*，返回可直接存入 cover 字段的相对地址
router.post('/cover', (req, res) => {
  const m = String(req.body?.dataUrl || '').match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/)
  if (!m) return res.status(400).json({ error: '请上传图片（png/jpg/webp）' })
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1]
  const file = `cover-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  fs.writeFileSync(path.join(COVER_DIR, file), Buffer.from(m[2], 'base64'))
  res.json({ url: `uploads/covers/${file}` })
})

// 记一次播放/重看：次数 +1，记录最近活跃时间
router.post('/:id/play', (req, res) => {
  const db = getDb()
  const cur = db.prepare('SELECT * FROM collections WHERE id = ?').get(req.params.id)
  if (!cur) return res.status(404).json({ error: '收藏不存在' })
  db.prepare('UPDATE collections SET play_count = play_count + 1, last_active = ? WHERE id = ?')
    .run(new Date().toISOString(), cur.id)
  res.json({ ok: true, play_count: cur.play_count + 1 })
})

export default router