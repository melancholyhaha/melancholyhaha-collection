import { Router } from 'express'
import { getDb } from '../db/index.js'
import { computeWeekNumber } from '../services/timetable.js'

const router = Router()
const LIMIT = 10

// 转义 LIKE 通配符，避免用户输入 % _ 影响匹配
function like(q) {
  return `%${q.replace(/[\\%_]/g, m => '\\' + m)}%`
}

router.get('/', (req, res) => {
  const q = String(req.query.q || '').trim()
  if (!q) return res.json([])
  const scope = String(req.query.scope || '').trim()
  const want = s => !scope || scope === 'all' || scope === s
  const db = getDb()
  const w = like(q)
  const out = []

  const ssRow = db.prepare("SELECT value FROM settings WHERE key = 'semesterStart'").get()
  let semesterStart = ''
  try { semesterStart = ssRow ? JSON.parse(ssRow.value) : '' } catch { semesterStart = '' }
  const curWeek = computeWeekNumber(semesterStart, new Date()) || 1
  const today = new Date()
  const pad = n => String(n).padStart(2, '0')
  const todayKey = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`

  // ---------- 课程 ----------
  if (want('course')) {
    const courses = db.prepare(
      `SELECT id, name, classroom, teacher FROM courses
       WHERE name LIKE ? ESCAPE '\\' OR classroom LIKE ? ESCAPE '\\' OR teacher LIKE ? ESCAPE '\\'
       ORDER BY name LIMIT ?`
    ).all(w, w, w, LIMIT)
    for (const c of courses) {
      out.push({
        type: 'course',
        id: c.id,
        title: c.name,
        subtitle: [c.classroom, c.teacher].filter(Boolean).join(' · ') || '课程',
        route: '/timetable',
        query: { courseId: c.id, week: curWeek }
      })
    }
  }

  // ---------- 待办 ----------
  if (want('todo')) {
    const todos = db.prepare(
      `SELECT id, title, due_at, done FROM todos
       WHERE title LIKE ? ESCAPE '\\' ORDER BY done, id DESC LIMIT ?`
    ).all(w, LIMIT)
    for (const t of todos) {
      out.push({
        type: 'todo',
        id: t.id,
        title: t.title,
        subtitle: t.done ? '已完成' : (t.due_at ? `截止 ${t.due_at}` : '待办'),
        route: '/todo',
        query: { id: t.id, done: t.done ? 1 : 0, date: String(t.due_at || '').slice(0, 10) }
      })
    }
  }

  // ---------- 日记 ----------
  if (want('diary')) {
    const diaries = db.prepare(
      `SELECT id, date, content FROM diaries
       WHERE content LIKE ? ESCAPE '\\' OR date LIKE ? ESCAPE '\\'
       ORDER BY date DESC LIMIT ?`
    ).all(w, w, LIMIT)
    for (const d of diaries) {
      out.push({
        type: 'diary',
        id: d.id,
        title: d.date,
        subtitle: String(d.content || '').slice(0, 60),
        route: '/diary',
        query: { date: d.date }
      })
    }
  }

  // ---------- 收藏（含自定义板块条目）----------
  if (want('collection')) {
    const collections = db.prepare(
      `SELECT id, kind, title, subtitle, note FROM collections
       WHERE title LIKE ? ESCAPE '\\' OR subtitle LIKE ? ESCAPE '\\' OR note LIKE ? ESCAPE '\\'
       ORDER BY play_count DESC, id DESC LIMIT ?`
    ).all(w, w, w, LIMIT)
    for (const c of collections) {
      out.push({
        type: 'collection',
        id: c.id,
        title: c.title,
        subtitle: c.subtitle || c.note || '收藏',
        route: '/collections',
        query: { id: c.id }
      })
    }
  }

  // ---------- 财务（交易 / 收入 / AA / 订阅）----------
  if (want('finance')) {
    const exps = db.prepare(
      `SELECT id, note, category, amount, date FROM expense_records
       WHERE note LIKE ? ESCAPE '\\' OR category LIKE ? ESCAPE '\\'
       ORDER BY date DESC LIMIT ?`
    ).all(w, w, LIMIT)
    for (const e of exps) {
      out.push({
        type: 'finance',
        id: e.id,
        title: e.note || e.category || '支出',
        subtitle: `${e.category || '未分类'} · ¥${e.amount}`,
        route: '/finance',
        query: { id: e.id }
      })
    }
    const incs = db.prepare(
      `SELECT id, note, kind, amount, date FROM income_records
       WHERE note LIKE ? ESCAPE '\\' OR kind LIKE ? ESCAPE '\\'
       ORDER BY date DESC LIMIT ?`
    ).all(w, w, LIMIT)
    for (const e of incs) {
      out.push({
        type: 'income',
        id: e.id,
        title: e.note || e.kind || '收入',
        subtitle: `${e.kind || '收入'} · ¥${e.amount}`,
        route: '/finance-income',
        query: { id: e.id }
      })
    }
    const aa = db.prepare(
      `SELECT id, title, total, paid_by, created_at FROM aa_bills
       WHERE title LIKE ? ESCAPE '\\' ORDER BY created_at DESC LIMIT ?`
    ).all(w, LIMIT)
    for (const a of aa) {
      out.push({
        type: 'finance',
        id: a.id,
        title: a.title,
        subtitle: `AA · ¥${a.total}${a.paid_by ? ' · ' + a.paid_by : ''}`,
        route: '/finance-aa',
        query: { id: a.id }
      })
    }
    const subs = db.prepare(
      `SELECT id, name, monthly_fee FROM subscriptions
       WHERE name LIKE ? ESCAPE '\\' OR note LIKE ? ESCAPE '\\' ORDER BY name LIMIT ?`
    ).all(w, w, LIMIT)
    for (const s of subs) {
      out.push({
        type: 'finance',
        id: s.id,
        title: s.name,
        subtitle: `订阅 · ¥${s.monthly_fee || 0}/月`,
        route: '/finance-sub',
        query: { id: s.id }
      })
    }
  }

  // ---------- 饮食 ----------
  if (want('diet')) {
    const foods = db.prepare(
      `SELECT id, name, calories, meal, date, note FROM food_entries
       WHERE name LIKE ? ESCAPE '\\' OR note LIKE ? ESCAPE '\\' OR meal LIKE ? ESCAPE '\\'
       ORDER BY date DESC LIMIT ?`
    ).all(w, w, w, LIMIT)
    for (const f of foods) {
      out.push({
        type: 'diet',
        id: f.id,
        title: f.name,
        subtitle: `${f.meal || ''} · ${f.calories || 0} kcal · ${f.date || ''}`.replace(/^ · /, ''),
        route: '/diet',
        query: { id: f.id }
      })
    }
  }

  // ---------- 习惯 ----------
  if (want('habit')) {
    const habits = db.prepare(
      `SELECT id, name FROM habits WHERE name LIKE ? ESCAPE '\\' ORDER BY id LIMIT ?`
    ).all(w, LIMIT)
    for (const h of habits) {
      out.push({
        type: 'habit',
        id: h.id,
        title: h.name,
        subtitle: '习惯',
        route: '/habits',
        query: { id: h.id }
      })
    }
  }

  // ---------- 学业与成长：成绩 / 竞赛证书 / 升学节点 ----------
  if (want('study')) {
    const grades = db.prepare(
      `SELECT id, course, score, term, category FROM grade_records
       WHERE course LIKE ? ESCAPE '\\' OR term LIKE ? ESCAPE '\\' OR category LIKE ? ESCAPE '\\'
       ORDER BY id DESC LIMIT ?`
    ).all(w, w, w, LIMIT)
    for (const g of grades) {
      out.push({
        type: 'grade',
        id: g.id,
        title: g.course,
        subtitle: [g.term, g.score != null ? `${g.score} 分` : ''].filter(Boolean).join(' · '),
        route: '/study',
        query: { tab: 'gpa', id: g.id }
      })
    }
    const awards = db.prepare(
      `SELECT id, name, category, target_date, status FROM competitions
       WHERE name LIKE ? ESCAPE '\\' OR category LIKE ? ESCAPE '\\' OR note LIKE ? ESCAPE '\\'
       ORDER BY target_date DESC LIMIT ?`
    ).all(w, w, w, LIMIT)
    for (const a of awards) {
      out.push({
        type: 'award',
        id: a.id,
        title: a.name,
        subtitle: [a.category, a.status, a.target_date].filter(Boolean).join(' · '),
        route: '/study',
        query: { tab: 'awards', id: a.id }
      })
    }
    const exams = db.prepare(
      `SELECT id, node_name, plan_name, node_date FROM milestones
       WHERE node_name LIKE ? ESCAPE '\\' OR plan_name LIKE ? ESCAPE '\\'
       ORDER BY node_date LIMIT ?`
    ).all(w, w, LIMIT)
    for (const e of exams) {
      out.push({
        type: 'exam',
        id: e.id,
        title: e.node_name || e.plan_name,
        subtitle: [e.plan_name, e.node_date].filter(Boolean).join(' · '),
        route: '/study',
        query: { tab: 'exams', id: e.id }
      })
    }
  }

  // ---------- 健身：动作 / 训练记录 / 体测 ----------
  if (want('fitness')) {
    const exercises = db.prepare(
      `SELECT id, name, part FROM exercises
       WHERE name LIKE ? ESCAPE '\\' OR part LIKE ? ESCAPE '\\' ORDER BY id DESC LIMIT ?`
    ).all(w, w, LIMIT)
    for (const e of exercises) {
      out.push({
        type: 'exercise',
        id: e.id,
        title: e.name,
        subtitle: e.part || '训练动作',
        route: '/fitness',
        query: { tab: 'workout', id: e.id }
      })
    }
    const sets = db.prepare(
      `SELECT s.id, s.date, s.sets, s.reps, s.weight, e.name FROM workout_sets s
       JOIN exercises e ON e.id = s.exercise_id
       WHERE e.name LIKE ? ESCAPE '\\' OR s.date LIKE ? ESCAPE '\\'
       ORDER BY s.date DESC LIMIT ?`
    ).all(w, w, LIMIT)
    for (const s of sets) {
      out.push({
        type: 'workout',
        id: s.id,
        title: s.name,
        subtitle: `${s.date} · ${s.sets} 组 × ${s.reps}${s.weight ? ' · ' + s.weight + 'kg' : ''}`,
        route: '/fitness',
        query: { tab: 'workout', id: s.id }
      })
    }
    const metrics = db.prepare(
      `SELECT id, date, weight, bodyfat FROM body_metrics
       WHERE date LIKE ? ESCAPE '\\' ORDER BY date DESC LIMIT ?`
    ).all(w, LIMIT)
    for (const m of metrics) {
      out.push({
        type: 'body',
        id: m.id,
        title: `${m.date} 体测`,
        subtitle: [m.weight != null ? `${m.weight}kg` : '', m.bodyfat != null ? `体脂 ${m.bodyfat}%` : ''].filter(Boolean).join(' · '),
        route: '/fitness',
        query: { tab: 'body', id: m.id }
      })
    }
  }

  // ---------- 游戏·娱乐：时长 / 剧集 / 心愿 ----------
  if (want('entertainment')) {
    const games = db.prepare(
      `SELECT id, name, status, total_minutes, platform FROM games
       WHERE name LIKE ? ESCAPE '\\' OR platform LIKE ? ESCAPE '\\' ORDER BY id DESC LIMIT ?`
    ).all(w, w, LIMIT)
    for (const g of games) {
      out.push({
        type: 'game',
        id: g.id,
        title: g.name,
        subtitle: `${g.total_minutes || 0} 分钟${g.platform ? ' · ' + g.platform : ''}`,
        route: '/game',
        query: { tab: 'games', id: g.id }
      })
    }
    const shows = db.prepare(
      `SELECT id, name, season, episode FROM shows
       WHERE name LIKE ? ESCAPE '\\' OR note LIKE ? ESCAPE '\\' ORDER BY name LIMIT ?`
    ).all(w, w, LIMIT)
    for (const s of shows) {
      out.push({
        type: 'show',
        id: s.id,
        title: s.name,
        subtitle: `S${s.season || 1} · 第 ${s.episode || 0} 集`,
        route: '/game',
        query: { tab: 'shows', id: s.id }
      })
    }
    const wishes = db.prepare(
      `SELECT id, name, note FROM wishlist
       WHERE name LIKE ? ESCAPE '\\' OR note LIKE ? ESCAPE '\\' ORDER BY id DESC LIMIT ?`
    ).all(w, w, LIMIT)
    for (const x of wishes) {
      out.push({
        type: 'wishlist',
        id: x.id,
        title: x.name,
        subtitle: x.note || '心愿单',
        route: '/game',
        query: { tab: 'wishes', id: x.id }
      })
    }
  }

  // ---------- 证件 ----------
  if (want('stuff_docs')) {
    const docs = db.prepare(
      `SELECT id, kind, name, expire_date FROM documents
       WHERE name LIKE ? ESCAPE '\\' OR kind LIKE ? ESCAPE '\\' OR note LIKE ? ESCAPE '\\'
       ORDER BY expire_date DESC LIMIT ?`
    ).all(w, w, w, LIMIT)
    for (const d of docs) {
      out.push({
        type: 'doc',
        id: d.id,
        title: d.name,
        subtitle: [d.kind, d.expire_date].filter(Boolean).join(' · ') || '证件',
        route: '/stuff-docs',
        query: { id: d.id }
      })
    }
  }

  // ---------- 物品清单 ----------
  if (want('stuff_items')) {
    const items = db.prepare(
      `SELECT id, name, category, location FROM items
       WHERE name LIKE ? ESCAPE '\\' OR location LIKE ? ESCAPE '\\' OR note LIKE ? ESCAPE '\\'
       ORDER BY id DESC LIMIT ?`
    ).all(w, w, w, LIMIT)
    for (const it of items) {
      out.push({
        type: 'item',
        id: it.id,
        title: it.name,
        subtitle: [it.category, it.location].filter(Boolean).join(' · ') || '物品',
        route: '/stuff-items',
        query: { id: it.id }
      })
    }
  }

  // ---------- 校园卡（含流水）----------
  if (want('stuff_card')) {
    const recs = db.prepare(
      `SELECT id, date, amount, kind, balance, note FROM campus_card_records
       WHERE note LIKE ? ESCAPE '\\' OR kind LIKE ? ESCAPE '\\' OR date LIKE ? ESCAPE '\\'
       ORDER BY date DESC LIMIT ?`
    ).all(w, w, w, LIMIT)
    for (const r of recs) {
      out.push({
        type: 'card',
        id: r.id,
        title: r.note || `${r.kind === 'recharge' ? '充值' : '消费'} ¥${r.amount}`,
        subtitle: `${r.date} · ¥${r.amount}${r.balance != null ? ' · 余额 ' + r.balance : ''}`,
        route: '/stuff-card',
        query: { id: r.id, date: r.date }
      })
    }
  }

  // ---------- 出行清单（模板 / 票据）----------
  if (want('stuff_travel')) {
    const packs = db.prepare(
      `SELECT id, template_name, items FROM travel_packs
       WHERE template_name LIKE ? ESCAPE '\\' ORDER BY created_at DESC LIMIT ?`
    ).all(w, LIMIT)
    for (const p of packs) {
      out.push({
        type: 'travel',
        id: p.id,
        title: p.template_name,
        subtitle: '出行清单',
        route: '/stuff-travel',
        query: { id: p.id }
      })
    }
    const tickets = db.prepare(
      `SELECT id, kind, info, date FROM tickets
       WHERE info LIKE ? ESCAPE '\\' OR kind LIKE ? ESCAPE '\\' ORDER BY date DESC LIMIT ?`
    ).all(w, w, LIMIT)
    for (const t of tickets) {
      out.push({
        type: 'ticket',
        id: t.id,
        title: t.info || t.kind || '票据',
        subtitle: [t.kind, t.date].filter(Boolean).join(' · '),
        route: '/stuff-travel',
        query: { id: t.id }
      })
    }
  }

  // ---------- 家人：成员 / 用药 / 健康 / 联系人 ----------
  if (want('family')) {
    const meds = db.prepare(
      `SELECT id, name, dose, times, member FROM medications
       WHERE name LIKE ? ESCAPE '\\' OR member LIKE ? ESCAPE '\\' ORDER BY id DESC LIMIT ?`
    ).all(w, w, LIMIT)
    for (const m of meds) {
      out.push({
        type: 'med',
        id: m.id,
        title: m.name,
        subtitle: [m.member, m.dose].filter(Boolean).join(' · ') || '用药',
        route: '/family',
        query: { tab: 'meds', id: m.id }
      })
    }
    const metrics = db.prepare(
      `SELECT id, kind, value, date, member FROM health_metrics
       WHERE kind LIKE ? ESCAPE '\\' OR member LIKE ? ESCAPE '\\' ORDER BY date DESC LIMIT ?`
    ).all(w, w, LIMIT)
    for (const h of metrics) {
      out.push({
        type: 'health',
        id: h.id,
        title: `${h.kind}`,
        subtitle: [h.member, h.value, h.date].filter(Boolean).join(' · '),
        route: '/family',
        query: { tab: 'health', id: h.id }
      })
    }
    const contacts = db.prepare(
      `SELECT id, name, phone, member FROM emergency_contacts
       WHERE name LIKE ? ESCAPE '\\' OR phone LIKE ? ESCAPE '\\' OR member LIKE ? ESCAPE '\\'
       ORDER BY id LIMIT ?`
    ).all(w, w, w, LIMIT)
    for (const c of contacts) {
      out.push({
        type: 'contact',
        id: c.id,
        title: c.name,
        subtitle: [c.member, c.phone].filter(Boolean).join(' · ') || '紧急联系人',
        route: '/family',
        query: { tab: 'contacts', id: c.id }
      })
    }
  }

  // ---------- 日程表：课程 + 待办（带定位信息）----------
  if (want('agenda')) {
    const courses = db.prepare(
      `SELECT id, name, classroom, teacher, weekday, start_time FROM courses
       WHERE name LIKE ? ESCAPE '\\' OR classroom LIKE ? ESCAPE '\\' OR teacher LIKE ? ESCAPE '\\'
       ORDER BY weekday, start_time LIMIT ?`
    ).all(w, w, w, LIMIT)
    for (const c of courses) {
      out.push({
        type: 'course',
        id: c.id,
        title: c.name,
        subtitle: [c.classroom, c.teacher, c.start_time].filter(Boolean).join(' · '),
        route: '/agenda',
        query: { week: curWeek, courseId: c.id, weekday: c.weekday }
      })
    }
    const todos = db.prepare(
      `SELECT id, title, due_at, done FROM todos
       WHERE title LIKE ? ESCAPE '\\' ORDER BY done, id DESC LIMIT ?`
    ).all(w, LIMIT)
    for (const t of todos) {
      out.push({
        type: 'todo',
        id: t.id,
        title: t.title,
        subtitle: t.done ? '已完成' : '待办',
        route: '/agenda',
        query: { week: curWeek, todoId: t.id, date: String(t.due_at || todayKey).slice(0, 10) }
      })
    }
  }

  res.json(out)
})

export default router