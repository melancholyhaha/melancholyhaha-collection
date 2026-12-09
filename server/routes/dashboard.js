import { Router } from 'express'
import { getDb, todayStr } from '../db/index.js'
import { computeWeekNumber, filterWeekCourses, expandCourse, totalWeeks } from '../services/timetable.js'
import { dueInfo } from '../services/todo.js'
import { budgetLevel, byCategory } from '../services/finance.js'
import { calcGoals } from '../services/diet.js'
import { PART_NAMES } from '../services/fitness.js'
import { resolveNow } from '../services/time.js'
import { toMemberArray } from '../services/mom.js'

const router = Router()

function loadSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all()
  const s = {}
  for (const r of rows) { try { s[r.key] = JSON.parse(r.value) } catch { s[r.key] = r.value } }
  return s
}

const toMin = t => { const [H, M] = String(t).split(':').map(Number); return H * 60 + M }

// 首页一屏聚合（九卡 + 心情）
router.get('/', (req, res) => {
  const db = getDb()
  const s = loadSettings(db)
  const now = resolveNow(req)
  const today = todayStr(now)
  const weekday = now.getDay() === 0 ? 7 : now.getDay()
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const p = n => String(n).padStart(2, '0')

  // 课程
  const week = computeWeekNumber(s.semesterStart, now)
  const weekTotal = totalWeeks(s.semesterStart, s.semesterEnd)
  const allCourses = db.prepare('SELECT * FROM courses ORDER BY weekday, start_time').all()
    .flatMap(expandCourse)
    .map(c => ({ ...c, _key: `${c.id}-${c.sectionIndex}` }))
  const todayCourses = filterWeekCourses(allCourses, week).filter(c => Number(c.weekday) === weekday)
    .sort((a, b) => toMin(a.start_time) - toMin(b.start_time))
  const ongoing = todayCourses.find(c => toMin(c.start_time) <= nowMinutes && toMin(c.end_time) > nowMinutes) || null
  const nextCourse = todayCourses.find(c => toMin(c.start_time) > nowMinutes) || null
  const remainingToday = todayCourses.filter(c => c !== ongoing && toMin(c.end_time) > nowMinutes).length
  // 今天没有剩余课时，给出明天第一节（前端只展示时间与课程名，不显示倒计时）
  let tomorrowCourse = null
  if (!nextCourse) {
    const tDate = new Date(now.getTime() + 86400000)
    const tw = tDate.getDay() === 0 ? 7 : tDate.getDay()
    const tWeek = computeWeekNumber(s.semesterStart, tDate)
    tomorrowCourse = filterWeekCourses(allCourses, tWeek).filter(c => Number(c.weekday) === tw)
      .sort((a, b) => toMin(a.start_time) - toMin(b.start_time))[0] || null
  }

  // 待办（今天到期 + 逾期 + 3 天内）
  const redHours = Number(s.ddlRedHours ?? 24)
  const todos = db.prepare('SELECT * FROM todos WHERE done = 0 ORDER BY due_at IS NULL, due_at').all()
    .map(t => ({ id: t.id, title: t.title, due_at: t.due_at, ...dueInfo(t.due_at, redHours, now) }))
    .filter(t => t.level === 'red' || t.level === 'orange')

  // 钱包
  const month = today.slice(0, 7)
  const budgets = db.prepare('SELECT * FROM budgets').all()
  const expenses = db.prepare('SELECT * FROM expense_records').all().filter(r => r.date.startsWith(month))
  const totalLimit = budgets.reduce((sum, b) => sum + b.monthly_limit, 0)
  const totalSpent = Math.round(expenses.reduce((sum, e) => sum + e.amount, 0) * 100) / 100
  const wallet = { limit: totalLimit, spent: totalSpent, remaining: totalLimit > 0 ? Math.round((totalLimit - totalSpent) * 100) / 100 : 0, level: budgetLevel(totalSpent, totalLimit) }

  // 训练
  const planPart = db.prepare('SELECT part FROM workout_plan WHERE weekday = ?').get(weekday)?.part || 'rest'

  // 饮食
  const goal = db.prepare('SELECT * FROM nutrition_goals WHERE id = 1').get()
  const foodRows = db.prepare('SELECT * FROM food_entries WHERE date = ?').all(today)
  let targetCalories = 0
  let targetProtein = 0
  if (goal) {
    targetCalories = goal.target_calories
    targetProtein = goal.target_protein
  } else {
    const auto = calcGoals(s.dietMode || 'gain', s.weightKg || 60)
    targetCalories = auto.target_calories
    targetProtein = auto.target_protein
  }
  const diet = {
    calories: Math.round(foodRows.reduce((x, r) => x + r.calories, 0) * 10) / 10,
    protein: Math.round(foodRows.reduce((x, r) => x + r.protein, 0) * 10) / 10,
    targetCalories,
    targetProtein
  }

  // 习惯
  const habits = db.prepare('SELECT * FROM habits WHERE archived = 0 ORDER BY id').all().map(h => ({
    id: h.id, name: h.name,
    checked: !!db.prepare('SELECT id FROM habit_checks WHERE habit_id = ? AND date = ?').get(h.id, today)
  }))

  // 家人健康关怀：名单里每个家人都算一遍（空名单兼容旧数据按「妈妈」展示）
  let familyMembers = toMemberArray(s.familyMembers)
  if (!familyMembers.length) familyMembers = ['妈妈']
  const family = familyMembers.map(m => {
    const member = String(m).slice(0, 20)
    const meds = db.prepare('SELECT * FROM medications WHERE member = ? ORDER BY id').all(member).map(r => ({ ...r, times: JSON.parse(r.times) }))
    const todayLogs = db.prepare('SELECT l.* FROM med_logs l JOIN medications med ON l.med_id = med.id WHERE l.date = ? AND med.member = ?').all(today, member)
    let medStatus = 'none'
    if (meds.length) {
      const allSlots = meds.reduce((x, mm) => x + mm.times.length, 0)
      const taken = todayLogs.filter(l => l.status === 'taken').length
      const dueSlots = meds.reduce((x, mm) => x + mm.times.filter(t => toMin(t) <= nowMinutes).length, 0)
      medStatus = taken >= allSlots ? 'done' : (taken > 0 || dueSlots > 0 ? 'partial' : 'none')
    }
    const peaceRow = db.prepare('SELECT * FROM peace_records WHERE member = ? AND date = ?').get(member, today)
    const metricsToday = db.prepare('SELECT COUNT(*) AS c FROM health_metrics WHERE date = ? AND member = ?').get(today, member).c
    const bp = db.prepare("SELECT value FROM health_metrics WHERE member = ? AND kind = 'bp_sys' ORDER BY date DESC, id DESC LIMIT 1").get(member)
    const dia = db.prepare("SELECT value FROM health_metrics WHERE member = ? AND kind = 'bp_dia' ORDER BY date DESC, id DESC LIMIT 1").get(member)
    return { member, medStatus, peace: !!peaceRow, peaceNote: peaceRow?.note || '', metricsRecorded: metricsToday > 0, latestBp: bp && dia ? `${bp.value}/${dia.value}` : null }
  })
  const mom = { ...family[0], family }

  // 番茄钟
  const pomos = db.prepare('SELECT * FROM pomodoros WHERE date = ?').all(today)
  const pomodoro = { count: pomos.length, minutes: pomos.reduce((x, r) => x + r.minutes, 0) }

  // 游戏预算
  const played = db.prepare('SELECT COALESCE(SUM(minutes), 0) AS m FROM game_sessions WHERE date = ?').get(today).m
  const gameBudget = Number(s.gameBudgetMinutes ?? 120)
  const game = { played, budget: gameBudget, over: gameBudget > 0 && played >= gameBudget }

  // 心情
  const diary = db.prepare('SELECT * FROM diaries WHERE date = ?').get(today)

  // 本月分类（钱包卡悬浮提示用）
  const cats = byCategory(expenses).map(c => ({ ...c, category: c.category || '未分类' })).slice(0, 3)

  res.json({
    date: `${today} 星期${'日一二三四五六'[now.getDay()]}`,
    week,
    weekTotal,
    courses: {
      list: todayCourses.filter(c => !ongoing || c._key !== ongoing._key),
      ongoing: ongoing ? { ...ongoing, minutesLeft: toMin(ongoing.end_time) - nowMinutes } : null,
      next: nextCourse ? { ...nextCourse, minutesLeft: toMin(nextCourse.start_time) - nowMinutes } : null,
      tomorrow: tomorrowCourse ? { name: tomorrowCourse.name, start_time: tomorrowCourse.start_time, end_time: tomorrowCourse.end_time, weekday: tomorrowCourse.weekday } : null,
      remainingToday
    },
    todos,
    wallet,
    walletTopCategories: cats,
    training: { part: planPart, partName: PART_NAMES[planPart] || planPart },
    diet,
    habits,
    mom,
    family,
    pomodoro,
    game,
    mood: diary ? { content: diary.content, mood: diary.mood } : null
  })
})

// 心情一句话（写入当天日记，不改已有 mood）
router.post('/mood', (req, res) => {
  const db = getDb()
  const today = todayStr(resolveNow(req))
  const content = String(req.body?.content || '').slice(0, 200)
  const cur = db.prepare('SELECT * FROM diaries WHERE date = ?').get(today)
  const mood = req.body?.mood ?? cur?.mood ?? 4
  db.prepare(`INSERT INTO diaries(date, content, mood, created_at) VALUES(?,?,?,?)
    ON CONFLICT(date) DO UPDATE SET content=excluded.content, mood=excluded.mood`)
    .run(today, content, mood, new Date().toISOString())
  res.json({ ok: true })
})

export default router