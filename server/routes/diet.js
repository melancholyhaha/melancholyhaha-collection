import fs from 'node:fs'
import path from 'node:path'
import { Router } from 'express'
import { getDb, todayStr, UPLOADS_DIR } from '../db/index.js'
import { calcGoals, MEALS, MEAL_NAMES, COMMON_FOODS } from '../services/diet.js'
import { askJson } from '../services/ai.js'

const router = Router()

const FOOD_DIR = path.join(UPLOADS_DIR, 'food')
fs.mkdirSync(FOOD_DIR, { recursive: true })

function loadSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all()
  const s = {}
  for (const r of rows) { try { s[r.key] = JSON.parse(r.value) } catch { s[r.key] = r.value } }
  return s
}

// ---------- 目标 ----------
router.get('/goals', (req, res) => {
  const db = getDb()
  const s = loadSettings(db)
  const row0 = db.prepare('SELECT * FROM nutrition_goals WHERE id = 1').get()
  // settings 的体重/身高是真源：每次都用它重算，避免表里永远停在第一次的旧值
  const mode = s.dietMode || row0?.mode || 'gain'
  const weight = Number(s.weightKg) || Number(row0?.weight) || 60
  const height = Number(s.heightCm) || Number(row0?.height) || 170
  const auto = calcGoals(mode, { weight, height })
  db.prepare(`INSERT INTO nutrition_goals(id, mode, weight, height, target_calories, target_protein, target_carbs, target_fat)
    VALUES(1,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET mode=excluded.mode, weight=excluded.weight, height=excluded.height,
      target_calories=excluded.target_calories, target_protein=excluded.target_protein,
      target_carbs=excluded.target_carbs, target_fat=excluded.target_fat`)
    .run(mode, weight, height, auto.target_calories, auto.target_protein, auto.target_carbs, auto.target_fat)
  res.json({ mode, weight, height, ...auto, mealNames: MEAL_NAMES })
})

router.put('/goals', (req, res) => {
  const db = getDb()
  const { mode, weight, height } = req.body || {}
  const cur = db.prepare('SELECT * FROM nutrition_goals WHERE id = 1').get()
  const m = mode || cur?.mode || 'gain'
  const w = Number(weight ?? cur?.weight ?? 60)
  const h = Number(height ?? cur?.height ?? 170)
  const auto = calcGoals(m, { weight: w, height: h })
  db.prepare(`INSERT INTO nutrition_goals(id, mode, weight, height, target_calories, target_protein, target_carbs, target_fat) VALUES(1,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET mode=excluded.mode, weight=excluded.weight, height=excluded.height, target_calories=excluded.target_calories, target_protein=excluded.target_protein, target_carbs=excluded.target_carbs, target_fat=excluded.target_fat`)
    .run(m, w, h, auto.target_calories, auto.target_protein, auto.target_carbs, auto.target_fat)
  res.json({ ok: true, ...auto })
})

// ---------- 三餐记录 ----------
router.get('/entries', (req, res) => {
  const db = getDb()
  const date = req.query.date || todayStr()
  const rows = db.prepare('SELECT * FROM food_entries WHERE date = ? ORDER BY id').all(date)
  const byMeal = {}
  for (const m of MEALS) byMeal[m] = rows.filter(r => r.meal === m)
  const totals = {
    calories: Math.round(rows.reduce((s, r) => s + r.calories, 0) * 10) / 10,
    protein: Math.round(rows.reduce((s, r) => s + r.protein, 0) * 10) / 10,
    carbs: Math.round(rows.reduce((s, r) => s + (r.carbs || 0), 0) * 10) / 10,
    fat: Math.round(rows.reduce((s, r) => s + (r.fat || 0), 0) * 10) / 10
  }
  res.json({ date, entries: rows, byMeal, totals })
})

router.post('/entries', (req, res) => {
  const db = getDb()
  const { meal, name, calories = 0, protein = 0, carbs = 0, fat = 0, date, source = 'manual', portion = '', note = '' } = req.body || {}
  if (!MEALS.includes(meal) || !name) return res.status(400).json({ error: '餐次与食物名必填' })
  const cal = Number(calories)
  if (!Number.isFinite(cal) || cal < 0 || cal > 5000) return res.status(400).json({ error: '热量应在 0-5000 kcal 之间' })
  const pro = Number(protein)
  if (!Number.isFinite(pro) || pro < 0 || pro > 500) return res.status(400).json({ error: '蛋白质应在 0-500 g 之间' })
  const carb = Number(carbs)
  if (!Number.isFinite(carb) || carb < 0 || carb > 1000) return res.status(400).json({ error: '碳水应在 0-1000 g 之间' })
  const fatV = Number(fat)
  if (!Number.isFinite(fatV) || fatV < 0 || fatV > 500) return res.status(400).json({ error: '脂肪应在 0-500 g 之间' })
  let photo = null
  if (req.body?.photoDataUrl) {
    const m = String(req.body.photoDataUrl).match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/)
    if (m) {
      const ext = m[1] === 'jpeg' ? 'jpg' : m[1]
      const file = `food-${Date.now()}.${ext}`
      fs.writeFileSync(path.join(FOOD_DIR, file), Buffer.from(m[2], 'base64'))
      photo = `uploads/food/${file}`
    }
  } else if (req.body?.photoPath) {
    photo = String(req.body.photoPath).slice(0, 120)
  }
  const por = String(portion || '').trim().slice(0, 40)
  const nt = String(note || '').trim().slice(0, 200)
  const info = db.prepare('INSERT INTO food_entries(meal, name, calories, protein, carbs, fat, date, source, photo, portion, note, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(meal, name, cal, pro, carb, fatV, date || todayStr(), source, photo, por, nt, new Date().toISOString())
  res.json({ ok: true, id: info.lastInsertRowid, photo })
})

router.delete('/entries/:id', (req, res) => {
  getDb().prepare('DELETE FROM food_entries WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// ---------- AI 拍照识别 ----------
router.post('/recognize', async (req, res) => {
  const db = getDb()
  const image = req.body?.image
  if (!image) return res.status(400).json({ error: '缺少图片' })
  const s = loadSettings(db)
  if (!s.aiKey) return res.status(400).json({ error: 'AI key 未配置，请到设置里填写' })
  const mode = req.body?.mode === 'fitness' ? 'fitness' : 'plain'
  const fields = mode === 'fitness'
    ? '"calories": 千卡数, "protein": 蛋白克数, "carbs": 碳水克数, "fat": 脂肪克数'
    : '"calories": 千卡数, "protein": 蛋白克数'
  const prompt = `这是一张食物照片。请识别照片中的每种食物/菜品，按每份实际摄入量估算营养。输出 JSON 数组，每项：
name(食物名，如"红烧肉"), portion(份量描述，如"一拳大小/一碗"), ${fields}。
不要把整张桌子合并，分开列出每种食物。碳水/脂肪允许为 0，不确定就返回 0，不要瞎编。只输出 JSON。`
  try {
    const data = await askJson(s, prompt, [image], { temperature: 0.1 })
    const arr = Array.isArray(data) ? data : (Array.isArray(data?.foods) ? data.foods : null)
    if (!arr) return res.status(422).json({ error: 'AI 未能识别出食物，请换个角度拍照或手动添加' })
    res.json(arr.map(f => ({
      name: String(f.name || '未知食物').slice(0, 40),
      portion: String(f.portion || '').slice(0, 30),
      calories: Math.max(0, Math.round(Number(f.calories) || 0)),
      protein: Math.max(0, Math.round(Number(f.protein) * 10) / 10 || 0),
      carbs: mode === 'fitness' ? Math.max(0, Math.round(Number(f.carbs) || 0)) : 0,
      fat: mode === 'fitness' ? Math.max(0, Math.round(Number(f.fat) || 0)) : 0
    })))
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) })
  }
})

// ---------- 常见食物库 ----------
router.get('/common-foods', (req, res) => {
  res.json(COMMON_FOODS)
})

// ---------- 买菜清单 ----------
router.get('/shopping', (req, res) => {
  res.json(getDb().prepare('SELECT * FROM shopping_list ORDER BY done, id DESC').all())
})

router.post('/shopping', (req, res) => {
  const db = getDb()
  const { name } = req.body || {}
  if (!name) return res.status(400).json({ error: '名称必填' })
  const info = db.prepare('INSERT INTO shopping_list(name, done, created_at) VALUES(?,0,?)').run(name, new Date().toISOString())
  res.json({ ok: true, id: info.lastInsertRowid })
})

router.put('/shopping/:id', (req, res) => {
  const db = getDb()
  db.prepare('UPDATE shopping_list SET done = ? WHERE id = ?').run(req.body?.done ? 1 : 0, req.params.id)
  res.json({ ok: true })
})

router.delete('/shopping/:id', (req, res) => {
  getDb().prepare('DELETE FROM shopping_list WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

export default router