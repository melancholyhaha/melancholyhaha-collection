import { Router } from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { getDb, closeDb, DB_PATH, UPLOADS_DIR, DATA_DIR, todayStr } from '../db/index.js'

const require = createRequire(import.meta.url)

const AdmZip = require('adm-zip')

export const SETTINGS_DEFAULTS = {
  theme: 'dark',
  bigFont: false,
  showFitnessCard: true,
  semesterStart: '',
  leadMinutes: 15,
  ddlRedHours: 24,
  gameBudgetMinutes: 120,
  medReminderOn: true,
  dietUiMode: 'fitness',
  periods: [
    { start: '08:00', end: '08:45' }, { start: '08:55', end: '09:40' }, { start: '10:00', end: '10:45' }, { start: '10:55', end: '11:40' },
    { start: '14:00', end: '14:45' }, { start: '14:55', end: '15:40' }, { start: '15:50', end: '16:35' }, { start: '16:45', end: '17:30' },
    { start: '18:00', end: '18:45' }, { start: '18:55', end: '19:40' }, { start: '19:50', end: '20:35' }
  ],
  userName: '',
  heightCm: 170,
  weightKg: 60,
  gpaScale: '4.0',
  gpaTarget: 3.5,
  dietMode: 'gain',
  aiBaseUrl: 'https://open.bigmodel.cn/api/paas/v4',
  aiKey: '',
  aiModel: 'glm-4v-flash',
  asrKey: '',
  momHospitals: '',
  momMeds: '',
  homeCards: '',
  familyMembers: '[]'
}

const router = Router()

router.get('/', (req, res) => {
  const db = getDb()
  const rows = db.prepare('SELECT key, value FROM settings').all()
  const out = { ...SETTINGS_DEFAULTS }
  for (const r of rows) {
    try { out[r.key] = JSON.parse(r.value) } catch { out[r.key] = r.value }
  }
  res.json(out)
})

router.put('/', (req, res) => {
  const db = getDb()
  const body = req.body || {}
  if (typeof body !== 'object' || Array.isArray(body)) return res.status(400).json({ error: 'body 应为对象' })
  const up = db.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
  const tx = db.transaction(entries => {
    for (const [k, v] of Object.entries(entries)) up.run(k, JSON.stringify(v))
  })
  tx(body)
  res.json({ ok: true, saved: Object.keys(body) })
})

// ---------- 数据信息 ----------
router.get('/info', (req, res) => {
  res.json({ dataDir: DATA_DIR, dbFile: DB_PATH, uploadsDir: UPLOADS_DIR })
})

// ---------- 备份 / 恢复 / 清空 ----------
router.get('/backup', (req, res) => {
  const db = getDb()
  db.pragma('wal_checkpoint(TRUNCATE)')
  const zip = new AdmZip()
  zip.addFile('app.db', fs.readFileSync(DB_PATH))
  if (fs.existsSync(UPLOADS_DIR)) zip.addLocalFolder(UPLOADS_DIR, 'uploads')
  res.setHeader('Content-Type', 'application/zip')
  res.setHeader('Content-Disposition', `attachment; filename="life-backup-${todayStr()}.zip"`)
  res.send(zip.toBuffer())
})

router.post('/restore', (req, res) => {
  const b64 = req.body?.zipBase64
  if (!b64) return res.status(400).json({ error: '缺少备份文件内容' })
  let zip
  try { zip = new AdmZip(Buffer.from(b64, 'base64')) } catch { return res.status(400).json({ error: '不是有效的备份 zip' }) }
  const dbEntry = zip.getEntry('app.db')
  if (!dbEntry) return res.status(400).json({ error: '备份中缺少 app.db，无法恢复' })
  closeDb()
  for (const f of [`${DB_PATH}-wal`, `${DB_PATH}-shm`]) { try { fs.rmSync(f) } catch { /* 忽略 */ } }
  fs.writeFileSync(DB_PATH, dbEntry.getData())
  fs.rmSync(UPLOADS_DIR, { recursive: true, force: true })
  fs.mkdirSync(UPLOADS_DIR, { recursive: true })
  for (const e of zip.getEntries()) {
    if (e.entryName.startsWith('uploads/') && !e.isDirectory) {
      const target = path.join(DATA_DIR, e.entryName)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, e.getData())
    }
  }
  res.json({ ok: true, message: '恢复完成，页面将刷新' })
})

router.post('/reset', (req, res) => {
  closeDb()
  fs.rmSync(DB_PATH, { force: true })
  for (const f of [`${DB_PATH}-wal`, `${DB_PATH}-shm`]) { try { fs.rmSync(f) } catch { /* 忽略 */ } }
  fs.rmSync(UPLOADS_DIR, { recursive: true, force: true })
  fs.mkdirSync(UPLOADS_DIR, { recursive: true })
  getDb()
  res.json({ ok: true, message: '数据已清空' })
})

export default router