import { Router } from 'express'
import multer from 'multer'
import fs from 'node:fs'
import path from 'node:path'
import { UPLOADS_DIR } from '../db/index.js'

const DIR = path.join(UPLOADS_DIR, 'wallpaper')
fs.mkdirSync(DIR, { recursive: true })

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.mimetype)) {
      return cb(new Error('只支持 jpg / png / webp'))
    }
    cb(null, true)
  }
})

const router = Router()
const FILE_RE = /^custom-\d+\.webp$/

function listCustom() {
  return fs.readdirSync(DIR)
    .filter(f => FILE_RE.test(f))
    .map(f => ({
      file: f,
      url: `/uploads/wallpaper/${f}`,
      createdAt: Math.round(fs.statSync(path.join(DIR, f)).mtimeMs)
    }))
    .sort((a, b) => b.createdAt - a.createdAt)
}

// 图库列表（新图在前）
router.get('/list', (req, res) => res.json(listCustom()))

// 上传（前端已压到 1920 宽）；按时间戳存新文件，不覆盖旧图
router.post('/', (req, res) => {
  upload.single('file')(req, res, err => {
    if (err) return res.status(400).json({ error: err.message || '上传失败' })
    if (!req.file) return res.status(400).json({ error: '没有收到文件' })
    const file = `custom-${Date.now()}.webp`
    fs.writeFileSync(path.join(DIR, file), req.file.buffer)
    res.json({ ok: true, file, url: `/uploads/wallpaper/${file}`, updatedAt: Date.now() })
  })
})

// 删除指定上传图
router.delete('/:file', (req, res) => {
  const f = String(req.params.file || '')
  if (!FILE_RE.test(f)) return res.status(400).json({ error: '文件名不合法' })
  const p = path.join(DIR, f)
  if (fs.existsSync(p)) fs.unlinkSync(p)
  res.json({ ok: true })
})

// 兼容旧接口：删除老版固定名 custom.webp
router.delete('/', (req, res) => {
  const f = path.join(DIR, 'custom.webp')
  if (fs.existsSync(f)) fs.unlinkSync(f)
  res.json({ ok: true })
})

export default router