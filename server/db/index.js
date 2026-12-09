import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { SCHEMA_SQL, SCHEMA_VERSION } from './schema.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const ROOT = path.resolve(__dirname, '..', '..')
export const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data')
export const DB_PATH = path.join(DATA_DIR, 'app.db')
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads')
export const STICKER_DIR = path.join(UPLOADS_DIR, 'stickers')

let db = null

export function getDb() {
  if (db) return db
  fs.mkdirSync(DATA_DIR, { recursive: true })
  fs.mkdirSync(UPLOADS_DIR, { recursive: true })
  fs.mkdirSync(STICKER_DIR, { recursive: true })
  db = new Database(DB_PATH)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  migrate(db)
  return db
}

// familyMembers 双重编码修正：value 解析一层后若仍是字符串，再解析为单层数组并回写（导出以便测试）
export function fixFamilyMembersDoubleEncoding(db) {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'familyMembers'").get()
  if (!row) return false
  let parsed
  try { parsed = JSON.parse(row.value) } catch { return false }
  if (typeof parsed !== 'string') return false
  try {
    const inner = JSON.parse(parsed)
    if (Array.isArray(inner)) {
      db.prepare("UPDATE settings SET value = ? WHERE key = 'familyMembers'").run(JSON.stringify(inner))
      return true
    }
  } catch { /* 无法解析则不动 */ }
  return false
}

// 历史已完成但缺 done_at 的记录：用 created_at 兜底补一次（v14 迁移使用，导出以便测试）
export function backfillTodoDoneAt(db) {
  return db.prepare(
    "UPDATE todos SET done_at = COALESCE(created_at, strftime('%Y-%m-%dT%H:%M:%fZ','now')) WHERE done = 1 AND done_at IS NULL"
  ).run().changes
}

// 老 AA 账单补写一条社交支出（v15 迁移使用，导出以便测试）；幂等：同 ref_id 已有则不重复
export function backfillAaBills(db) {
  const bills = db.prepare('SELECT * FROM aa_bills').all()
  const has = db.prepare("SELECT id FROM expense_records WHERE source = 'aa' AND ref_id = ?")
  const ins = db.prepare(
    'INSERT INTO expense_records(amount, category, note, date, created_at, source, ref_id) VALUES(?,?,?,?,?,?,?)'
  )
  let n = 0
  for (const b of bills) {
    const share = Number(b.my_share) > 0 ? Number(b.my_share) : Number(b.total) || 0
    if (!share) continue
    if (has.get(b.id)) continue
    ins.run(share, '社交', `AA · ${b.title}`, todayStr(), b.created_at || new Date().toISOString(), 'aa', b.id)
    n++
  }
  return n
}

function migrate(db) {
  const v = db.pragma('user_version', { simple: true })
  if (v < 1) {
    db.exec(SCHEMA_SQL)
    db.pragma('user_version = 1')
  }
  if (v < 2) {
    try { db.exec('ALTER TABLE food_entries ADD COLUMN photo TEXT') } catch { /* 新库已含该列 */ }
    db.pragma('user_version = 2')
  }
  if (v < 3) {
    try { db.exec('ALTER TABLE courses ADD COLUMN sections TEXT') } catch { /* 新库已含该列 */ }
    const p = n => String(n).padStart(2, '0')
    const legacy = db.prepare('SELECT id, weekday, start_time, end_time, week_type, week_start, week_end FROM courses WHERE sections IS NULL').all()
    const upd = db.prepare('UPDATE courses SET sections = ? WHERE id = ?')
    for (const r of legacy) {
      upd.run(JSON.stringify([{
        weekday: r.weekday,
        start_time: r.start_time,
        end_time: r.end_time,
        week_type: r.week_type || 'all',
        week_start: r.week_start ?? 1,
        week_end: r.week_end ?? 20
      }]), r.id)
    }
    void p
    db.pragma('user_version = 3')
  }
  if (v < 4) {
    try { db.exec('ALTER TABLE habits ADD COLUMN schedule TEXT') } catch { /* 新库已含该列 */ }
    db.pragma('user_version = 4')
  }
  if (v < 5) {
    try { db.exec('ALTER TABLE habits ADD COLUMN start_date TEXT') } catch { /* 新库已含该列 */ }
    try { db.exec('ALTER TABLE habits ADD COLUMN end_date TEXT') } catch { /* 新库已含该列 */ }
    db.pragma('user_version = 5')
  }
  if (v < 6) {
    for (const tbl of ['medications', 'health_metrics', 'checkup_photos', 'steps_sleep', 'emergency_contacts']) {
      try { db.exec(`ALTER TABLE ${tbl} ADD COLUMN member TEXT NOT NULL DEFAULT '妈妈'`) } catch { /* 新库已含该列 */ }
    }
    try {
      const hasMember = db.prepare('PRAGMA table_info(peace_records)').all().some(c => c.name === 'member')
      if (!hasMember) {
        db.exec(`CREATE TABLE peace_records_v6 (id INTEGER PRIMARY KEY AUTOINCREMENT, member TEXT NOT NULL DEFAULT '妈妈', date TEXT NOT NULL, note TEXT DEFAULT '', created_at TEXT, UNIQUE(member, date));
        INSERT INTO peace_records_v6(member, date, note, created_at) SELECT '妈妈', date, note, created_at FROM peace_records;
        DROP TABLE peace_records;
        ALTER TABLE peace_records_v6 RENAME TO peace_records;`)
      }
    } catch { /* 已重建 */ }
    db.pragma('user_version = 6')
  }
  if (v < 7) {
    try { db.exec('ALTER TABLE todos ADD COLUMN client_id TEXT') } catch { /* 新库已含该列 */ }
    db.pragma('user_version = 7')
  }
  if (v < 8) {
    try { db.exec('ALTER TABLE campus_card_records ADD COLUMN manual INTEGER NOT NULL DEFAULT 0') } catch { /* 新库已含该列 */ }
    db.pragma('user_version = 8')
  }
  if (v < 9) {
    try { db.exec('ALTER TABLE items ADD COLUMN category TEXT DEFAULT \'\'') } catch { /* 新库已含该列 */ }
    db.pragma('user_version = 9')
  }
  if (v < 10) {
    fixFamilyMembersDoubleEncoding(db)
    db.pragma('user_version = 10')
  }
  if (v < 11) {
    // collections 收藏表：SCHEMA_SQL 幂等建表即可（v11 新增）
    db.exec(SCHEMA_SQL)
    db.pragma('user_version = 11')
  }
  if (v < 12) {
    // stickers 首页装饰贴纸表：SCHEMA_SQL 幂等建表即可（v12 新增）
    db.exec(SCHEMA_SQL)
    db.pragma('user_version = 12')
  }
  if (v < 13) {
    // agenda_order 首页日程手动排序表：SCHEMA_SQL 幂等建表即可（v13 新增）
    db.exec(SCHEMA_SQL)
    db.pragma('user_version = 13')
  }
  if (v < 14) {
    // 完成历史需要 done_at：给旧数据补一次（v14 新增）
    backfillTodoDoneAt(db)
    db.pragma('user_version = 14')
  }
  if (v < 15) {
    // AA 进总账：账单记我的份额，流水补一条社交支出（v15 新增）
    try { db.exec('ALTER TABLE aa_bills ADD COLUMN my_share REAL DEFAULT 0') } catch { /* 新库已含该列 */ }
    try { db.exec("ALTER TABLE expense_records ADD COLUMN source TEXT DEFAULT 'manual'") } catch { /* 新库已含该列 */ }
    try { db.exec('ALTER TABLE expense_records ADD COLUMN ref_id INTEGER') } catch { /* 新库已含该列 */ }
    db.prepare('UPDATE aa_bills SET my_share = total WHERE my_share IS NULL OR my_share = 0').run()
    backfillAaBills(db)
    db.pragma('user_version = 15')
  }
  if (v < 16) {
    // 手动录入需要份量与备注（v16 新增）
    try { db.exec("ALTER TABLE food_entries ADD COLUMN portion TEXT DEFAULT ''") } catch { /* 新库已含该列 */ }
    try { db.exec("ALTER TABLE food_entries ADD COLUMN note TEXT DEFAULT ''") } catch { /* 新库已含该列 */ }
    db.pragma('user_version = 16')
  }
  if (v < 17) {
    // 饮食营养升级：碳水/脂肪 + 身高与目标（v17 新增）
    try { db.exec('ALTER TABLE food_entries ADD COLUMN carbs REAL DEFAULT 0') } catch { /* 新库已含该列 */ }
    try { db.exec('ALTER TABLE food_entries ADD COLUMN fat REAL DEFAULT 0') } catch { /* 新库已含该列 */ }
    try { db.exec('ALTER TABLE nutrition_goals ADD COLUMN height REAL DEFAULT 170') } catch { /* 新库已含该列 */ }
    try { db.exec('ALTER TABLE nutrition_goals ADD COLUMN target_carbs REAL DEFAULT 250') } catch { /* 新库已含该列 */ }
    try { db.exec('ALTER TABLE nutrition_goals ADD COLUMN target_fat REAL DEFAULT 60') } catch { /* 新库已含该列 */ }
    db.pragma('user_version = 17')
  }
  if (v < 18) {
    // 日程表：课程按日覆盖（改教室 / 这次不去），表由 SCHEMA_SQL 建
    db.pragma('user_version = 18')
  }
  if (v < 19) {
    // 日程表网格：待办按日自由拖动的位置（百分比 x/y），表由 SCHEMA_SQL 建
    db.exec(SCHEMA_SQL)
    db.pragma('user_version = 19')
  }
  // 日程排序记录只保留最近 30 天：服务启动时清理一次
  const keepFrom = new Date()
  keepFrom.setDate(keepFrom.getDate() - 30)
  db.prepare('DELETE FROM agenda_order WHERE date < ?').run(todayStr(keepFrom))
  seed(db)
}

// 首次启动种子数据：默认动作库 + 推拉腿计划
const SEED_EXERCISES = [
  ['卧推', 'push'], ['上斜哑铃卧推', 'push'], ['双杠臂屈伸', 'push'], ['蝴蝶机夹胸', 'push'], ['绳索十字夹胸', 'push'],
  ['引体向上', 'pull'], ['高位下拉', 'pull'], ['杠铃划船', 'pull'], ['坐姿划船', 'pull'], ['直臂下压', 'pull'],
  ['深蹲', 'legs'], ['腿举', 'legs'], ['罗马尼亚硬拉', 'legs'], ['腿弯举', 'legs'], ['腿屈伸', 'legs'], ['站姿提踵', 'legs'],
  ['坐姿推举', 'push'], ['哑铃侧平举', 'push'], ['面拉', 'pull'], ['反向飞鸟', 'pull'],
  ['杠铃弯举', 'pull'], ['锤式弯举', 'pull'], ['绳索下压', 'push'], ['仰卧臂屈伸', 'push']
]

function seed(db) {
  const count = db.prepare('SELECT COUNT(*) AS c FROM exercises').get().c
  if (count === 0) {
    const ins = db.prepare('INSERT INTO exercises(name, part, created_at) VALUES(?,?,?)')
    const tx = db.transaction(() => {
      for (const [name, part] of SEED_EXERCISES) ins.run(name, part, new Date().toISOString())
      const plan = db.prepare('INSERT OR IGNORE INTO workout_plan(weekday, part) VALUES(?, ?)')
      plan.run(1, 'push'); plan.run(2, 'rest'); plan.run(3, 'pull'); plan.run(4, 'rest')
      plan.run(5, 'legs'); plan.run(6, 'rest'); plan.run(7, 'rest')
    })
    tx()
  }
  const tplCount = db.prepare('SELECT COUNT(*) AS c FROM travel_templates').get().c
  if (tplCount === 0) {
    const ins = db.prepare('INSERT INTO travel_templates(name, items) VALUES(?,?)')
    const tx = db.transaction(() => {
      ins.run('回家', JSON.stringify(['身份证', '学生证', '手机充电器', '充电宝', '零食和水', '耳塞']))
      ins.run('旅行', JSON.stringify(['换洗衣物', '洗漱包', '身份证', '充电器', '常用药', '防晒霜']))
      ins.run('露营', JSON.stringify(['帐篷', '睡袋', '防潮垫', '头灯', '炉具', '食物和水', '驱蚊液']))
    })
    tx()
  }
}

export function closeDb() {
  if (db) { db.close(); db = null }
}

export function todayStr(now = new Date()) {
  const p = n => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
}