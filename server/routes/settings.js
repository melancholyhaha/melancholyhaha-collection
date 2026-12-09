import { Router } from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { getDb, closeDb, DB_PATH, UPLOADS_DIR, DATA_DIR, todayStr } from '../db/index.js'

const require = createRequire(import.meta.url)

const AdmZip = require('adm-zip')

export const SETTINGS_DEFAULTS = {
  theme: 'light',
  skin: 'glass',
  wallpaperId: 'preset-1',
  wallpaperBlur: 5,
  wallpaperDim: 0,
  wallpaperDark: true,

  wallpaperUpdatedAt: 0,
  bigFont: false,
  showFitnessCard: true,
  semesterStart: '',
  semesterEnd: '',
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

  momHospitals: '',
  momMeds: '',
  homeCards: '',
  homeCardOrder: '[]',
  familyMembers: '[]',
  collectionTabs: '[]'
}

const router = Router()

// 关键字段的范围/格式校验（未列出的白名单字段不校验，宽松接受）
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const SETTING_RULES = {
  gpaScale: v => ['4.0', '5.0'].includes(String(v)) || '绩点制应为 4.0 或 5.0',
  ddlRedHours: v => (Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 168) || '截止变红提前时长应为 1-168 的整数（小时）',
  heightCm: v => (Number.isInteger(Number(v)) && Number(v) >= 50 && Number(v) <= 250) || '身高应为 50-250 的整数（cm）',
  weightKg: v => (Number(v) >= 20 && Number(v) <= 300) || '体重应为 20-300（kg）',
  leadMinutes: v => (Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 120) || '提醒提前时长应为 0-120 的整数（分钟）',
  gameBudgetMinutes: v => (Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 1440) || '游戏每日预算应为 0-1440 的整数（分钟）',
  theme: v => ['light', 'dark'].includes(String(v)) || '主题应为 light 或 dark',
  skin: v => ['classic', 'glass'].includes(String(v)) || '风格应为 classic 或 glass',
  wallpaperId: v => v === '' || ['preset-1', 'preset-2', 'preset-3', 'preset-4', 'custom'].includes(String(v)) || /^custom-\d+\.webp$/.test(String(v)) || '背景图应为空、预设编号、custom 或上传文件名',
  wallpaperBlur: v => (Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 60) || '背景模糊应为 0-60 的整数',
  wallpaperDim: v => (Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 80) || '背景淡化应为 0-80 的整数',
  wallpaperDark: v => typeof v === 'boolean' || '深色背景加暗应为布尔值',

  collectionTabs: v => {
    let arr
    try { arr = typeof v === 'string' ? JSON.parse(v) : v } catch { return '收藏板块格式不合法' }
    if (!Array.isArray(arr)) return '收藏板块应为数组'
    if (arr.length > 20) return '收藏板块不能超过 20'
    if (arr.some(t => !t || typeof t !== 'object' || typeof t.kind !== 'string' || !t.kind || typeof t.label !== 'string' || !t.label)) return '收藏板块需有 kind 与 label'
    return true
  },
  familyMembers: v => {
    let arr
    try { arr = typeof v === 'string' ? JSON.parse(v) : v } catch { return '家人名单格式不合法' }
    if (!Array.isArray(arr)) return '家人名单应为数组'
    if (arr.length > 20) return '家人数量不能超过 20'
    if (arr.some(m => typeof m !== 'string' || m.trim().length < 1 || m.trim().length > 20)) return '家人称呼应为 1-20 字符'
    return true
  },
  homeCards: v => {
    let obj
    try { obj = typeof v === 'string' ? JSON.parse(v) : v } catch { return '首页板块设置格式不合法' }
    if (typeof obj !== 'object' || Array.isArray(obj) || obj === null) return '首页板块设置应为对象'
    return true
  },
  homeCardOrder: v => {
    let arr
    try { arr = typeof v === 'string' ? JSON.parse(v) : v } catch { return '首页卡片顺序格式不合法' }
    if (!Array.isArray(arr)) return '首页卡片顺序应为数组'
    if (arr.length > 30) return '首页卡片数量不能超过 30'
    if (arr.some(k => typeof k !== 'string' || !/^[a-zA-Z][a-zA-Z0-9]*$/.test(k))) return '首页卡片标识应为字母开头的字符串'
    if (new Set(arr).size !== arr.length) return '首页卡片顺序不能有重复项'
    return true
  },
  periods: v => {
    let arr
    try { arr = typeof v === 'string' ? JSON.parse(v) : v } catch { return '作息表格式不合法' }
    if (!Array.isArray(arr)) return '作息表应为数组'
    for (const p of arr) {
      if (!p || typeof p !== 'object' || !TIME_RE.test(String(p.start || '')) || !TIME_RE.test(String(p.end || ''))) return '作息表每项应包含合法的 start 与 end（HH:mm）'
    }
    return true
  }
}

const MASK_KEYS = ['aiKey']
function maskKey(v) {
  const s = String(v || '')
  if (s.length < 12) return s ? '****' : ''
  return s.slice(0, 6) + '****' + s.slice(-4)
}

router.get('/', (req, res) => {
  const db = getDb()
  const rows = db.prepare('SELECT key, value FROM settings').all()
  const out = { ...SETTINGS_DEFAULTS }
  for (const r of rows) {
    try { out[r.key] = JSON.parse(r.value) } catch { out[r.key] = r.value }
  }
  // 密钥脱敏：GET 只返回掩码（前 6 后 4），完整 key 不出接口
  for (const k of MASK_KEYS) if (out[k]) out[k] = maskKey(out[k])
  res.json(out)
})

router.put('/', (req, res) => {
  const db = getDb()
  const body = req.body || {}
  if (typeof body !== 'object' || Array.isArray(body)) return res.status(400).json({ error: 'body 应为对象' })
  // 白名单过滤 + 关键字段校验：白名单外的键直接忽略（不报错，方便前端多传）；非法值 400 并说清字段与允许范围
  const errors = []
  const entries = []
  for (const [k, v] of Object.entries(body)) {
    if (!(k in SETTINGS_DEFAULTS)) continue
    // 掩码防护：前端未修改密钥时提交的是掩码（含 ****），跳过该字段避免覆盖真值
    if (k === 'aiKey' && String(v || '').includes('****')) continue
    let val = v
    const rule = SETTING_RULES[k]
    if (rule) {
      const ok = rule(v)
      if (ok !== true) { errors.push(`${k}：${ok}`); continue }
      // familyMembers：无论传字符串（JSON）还是数组，统一规范为单层 JSON 数组存储
      if (k === 'familyMembers') {
        try { val = typeof v === 'string' ? JSON.parse(v) : v } catch { /* 校验已拦 */ }
      }
    }
    entries.push([k, val])
  }
  if (errors.length) return res.status(400).json({ error: errors.join('；') })
  const up = db.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
  const tx = db.transaction(items => {
    for (const [k, v] of items) up.run(k, JSON.stringify(v))
  })
  tx(entries)
  res.json({ ok: true, saved: entries.map(e => e[0]) })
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

// ---------- 数据导出（JSON / CSV，纯文本，可被记事本打开） ----------
function csvCell(v) {
  if (v === null || v === undefined) return ''
  const s = String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function sendCsv(res, filename, headers, rows) {
  const lines = [headers.join(',')]
  for (const r of rows) lines.push(headers.map(h => csvCell(r[h])).join(','))
  const body = '\uFEFF' + lines.join('\r\n') + '\r\n'
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
  res.send(body)
}

router.get('/export/json', (req, res) => {
  const db = getDb()
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r => r.name)
  const data = {}
  for (const t of tables) data[t] = db.prepare(`SELECT * FROM "${t}"`).all()
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="life-data-${todayStr()}.json"`)
  res.send(JSON.stringify({ exportedAt: new Date().toISOString(), version: 1, tables: data }, null, 2))
})

router.get('/export/expenses.csv', (req, res) => {
  const db = getDb()
  const rows = db.prepare('SELECT date, category, amount, note FROM expense_records ORDER BY date, id').all()
  sendCsv(res, `expenses-${todayStr()}.csv`, ['date', 'category', 'amount', 'note'], rows)
})

router.get('/export/todos.csv', (req, res) => {
  const db = getDb()
  const rows = db.prepare('SELECT id, title, due_at, done, done_at, created_at FROM todos ORDER BY id').all()
  sendCsv(res, `todos-${todayStr()}.csv`, ['id', 'title', 'due_at', 'done', 'done_at', 'created_at'], rows)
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