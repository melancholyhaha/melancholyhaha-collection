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

// 上传（前端已压到 1920 宽，正常只有 200–400KB）；固定文件名，新图覆盖旧图
router.post('/', (req, res) => {
  upload.single('file')(req, res, err => {
    if (err) return res.status(400).json({ error: err.message || '上传失败' })
    if (!req.file) return res.status(400).json({ error: '没有收到文件' })
    const target = path.join(DIR, 'custom.webp')
    fs.writeFileSync(target, req.file.buffer)
    res.json({ ok: true, url: '/uploads/wallpaper/custom.webp', updatedAt: Date.now() })
  })
})

// 删除（回到纯色）
router.delete('/', (req, res) => {
  const f = path.join(DIR, 'custom.webp')
  if (fs.existsSync(f)) fs.unlinkSync(f)
  res.json({ ok: true })
})

export default router