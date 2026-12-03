// 一键填充演示数据（答辩展示用）
// 用法：node server/scripts/demo-data.mjs
// 注意：会写入当前数据目录，建议先在"设置 → 一键备份"备份后再运行；演示后可用"设置 → 清空数据"复原。
import { getDb, closeDb, todayStr } from '../db/index.js'

const db = getDb()
const p = n => String(n).padStart(2, '0')
const now = new Date()
const daysAgo = n => {
  const d = new Date(now); d.setDate(d.getDate() - n)
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
const nowTime = () => new Date().toISOString()
const mondayOfWeek = d => {
  const day = d.getDay() === 0 ? 7 : d.getDay()
  const m = new Date(d); m.setDate(d.getDate() - (day - 1))
  return `${m.getFullYear()}-${p(m.getMonth() + 1)}-${p(m.getDate())}`
}

console.log('开始填充演示数据…')

const setKv = db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
setKv.run('semesterStart', JSON.stringify(mondayOfWeek(now)))
setKv.run('userName', JSON.stringify('小明'))
setKv.run('weightKg', JSON.stringify(62))
setKv.run('gpaTarget', JSON.stringify(3.6))
setKv.run('gameBudgetMinutes', JSON.stringify(120))
setKv.run('aiKey', JSON.stringify(''))

// 课表（本学期固定课）
const insCourse = db.prepare('INSERT INTO courses(name, classroom, teacher, weekday, start_time, end_time, week_type, week_start, week_end, color, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
insCourse.run('高等数学', 'A101', '张三老师', 1, '08:00', '09:40', 'all', 1, 16, '#409EFF', nowTime())
insCourse.run('大学英语', 'B203', '李教授', 2, '10:00', '11:40', 'all', 1, 16, '#67C23A', nowTime())
insCourse.run('数据结构', 'C305', '王老师', 3, '14:00', '15:40', 'all', 1, 16, '#E6A23C', nowTime())
insCourse.run('操作系统', 'D201', '赵老师', 4, '08:00', '09:40', 'odd', 1, 16, '#F56C6C', nowTime())
insCourse.run('体育', '操场', '刘老师', 5, '16:00', '17:30', 'all', 1, 16, '#909399', nowTime())

// 待办 + 考试
const insTodo = db.prepare('INSERT INTO todos(title, due_at, done, created_at) VALUES(?,?,0,?)')
insTodo.run('数据结构实验报告', `${daysAgo(0)} 22:00`, nowTime())
insTodo.run('英语单词打卡 100 个', `${daysAgo(1)} 23:59`, nowTime())
insTodo.run('交手机费', `${daysAgo(3)} 18:00`, nowTime())
insTodo.run('看操作系统第三章', `${daysAgo(6)} 21:00`, nowTime())
insTodo.run('给妈妈打电话', null, nowTime())
const insExam = db.prepare('INSERT INTO exams(name, exam_date, created_at) VALUES(?,?,?)')
const examDate = d => { const x = new Date(now); x.setDate(now.getDate() + d); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}` }
insExam.run('大学英语四级', examDate(18), nowTime())
insExam.run('数据结构期末', examDate(32), nowTime())

// 习惯（今天前两个已打卡）
const insHabit = db.prepare('INSERT INTO habits(name, created_at) VALUES(?,?)')
const insCheck = db.prepare('INSERT INTO habit_checks(habit_id, date) VALUES(?,?)')
for (const name of ['早起', '背单词', '不熬夜', '跑步']) insHabit.run(name, nowTime())
insCheck.run(1, todayStr())
insCheck.run(2, todayStr())
insCheck.run(1, daysAgo(1))
insCheck.run(2, daysAgo(1))
insCheck.run(1, daysAgo(2))

// 番茄钟
const insPomo = db.prepare('INSERT INTO pomodoros(date, minutes, started_at, finished_at) VALUES(?,?,?,?)')
insPomo.run(todayStr(), 25, nowTime(), nowTime())
insPomo.run(todayStr(), 25, nowTime(), nowTime())
insPomo.run(daysAgo(1), 25, nowTime(), nowTime())

// 财务
const insExp = db.prepare('INSERT INTO expense_records(amount, category, note, date, created_at) VALUES(?,?,?,?,?)')
insExp.run(18, '吃饭', '食堂午饭', daysAgo(0), nowTime())
insExp.run(6, '交通', '地铁', daysAgo(0), nowTime())
insExp.run(25, '日用', '洗衣液', daysAgo(1), nowTime())
insExp.run(45, '社交', '宿舍聚餐', daysAgo(2), nowTime())
insExp.run(79, '学习', '考研资料', daysAgo(3), nowTime())
insExp.run(98, '游戏', 'Steam 夏促', daysAgo(4), nowTime())
insExp.run(22, '吃饭', '外卖', daysAgo(5), nowTime())
insExp.run(15, '吃饭', '早餐x5', daysAgo(6), nowTime())
const insBudget = db.prepare('INSERT INTO budgets(category, monthly_limit) VALUES(?,?) ON CONFLICT(category) DO UPDATE SET monthly_limit=excluded.monthly_limit')
insBudget.run('吃饭', 900); insBudget.run('交通', 150); insBudget.run('日用', 200)
insBudget.run('社交', 300); insBudget.run('学习', 400); insBudget.run('游戏', 200)
const insInc = db.prepare('INSERT INTO income_records(amount, kind, note, date) VALUES(?,?,?,?)')
insInc.run(800, '兼职', '家教两周', daysAgo(10))
insInc.run(2000, '家里打钱', '本月生活费', daysAgo(12))
insInc.run(500, '奖学金', '三等奖学金', daysAgo(30))
const insSub = db.prepare('INSERT INTO subscriptions(name, monthly_fee, next_charge_date, note) VALUES(?,?,?,?)')
const chargeDate = d => { const x = new Date(now); x.setDate(now.getDate() + d); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}` }
insSub.run('B站大会员', 25, chargeDate(5), '追番用')
insSub.run('iCloud 50G', 6, chargeDate(20), '')
db.prepare('INSERT INTO aa_bills(title, total, paid_by, members, created_at) VALUES(?,?,?,?,?)').run(
  '宿舍聚餐火锅', 288, '张三',
  JSON.stringify([{ name: '张三', paid: 288 }, { name: '李四', paid: 0 }, { name: '王五', paid: 0 }, { name: '我', paid: 0 }]),
  nowTime()
)

// 学业
const insGrade = db.prepare('INSERT INTO grade_records(course, credit, score, category, term, created_at) VALUES(?,?,?,?,?,?)')
insGrade.run('高等数学上', 5, 92, 'required', '2025-2026-1', nowTime())
insGrade.run('大学英语一', 3, 85, 'required', '2025-2026-1', nowTime())
insGrade.run('C语言程序设计', 4, 88, 'required', '2025-2026-1', nowTime())
insGrade.run('思想道德与法治', 2, 79, 'public', '2025-2026-1', nowTime())
insGrade.run('体育一', 1, 90, 'public', '2025-2026-1', nowTime())
insGrade.run('高等数学下', 5, 86, 'required', '2025-2026-2', nowTime())
insGrade.run('线性代数', 3, 82, 'required', '2025-2026-2', nowTime())
insGrade.run('大学英语二', 3, 87, 'required', '2025-2026-2', nowTime())
const insComp = db.prepare('INSERT INTO competitions(name, category, status, target_date, progress, note) VALUES(?,?,?,?,?,?)')
insComp.run('蓝桥杯 C++ 组', '竞赛', '备赛中', examDate(120), 40, '每天刷 2 题')
insComp.run('英语六级', '证书', '进行中', examDate(80), 55, '')
const insMs = db.prepare('INSERT INTO milestones(plan_name, node_name, node_date, done, sort) VALUES(?,?,?,?,?)')
insMs.run('考研', '确定目标院校', daysAgo(30), 1, 1)
insMs.run('考研', '一轮复习完成', examDate(90), 0, 2)
insMs.run('考研', '网上报名', examDate(300), 0, 3)
insMs.run('考研', '初试', examDate(330), 0, 4)
insMs.run('毕设', '开题报告', examDate(60), 0, 1)
insMs.run('毕设', '中期检查', examDate(150), 0, 2)

// 健身（动作库已有，补训练记录/PR/体重/日志）
const exBy = {}
for (const r of db.prepare('SELECT * FROM exercises').all()) exBy[r.name] = r.id
const insSet = db.prepare('INSERT INTO workout_sets(exercise_id, date, sets, reps, weight, created_at) VALUES(?,?,?,?,?,?)')
insSet.run(exBy['卧推'], daysAgo(0), 5, 5, 55, nowTime())
insSet.run(exBy['卧推'], daysAgo(0), 5, 5, 57.5, nowTime())
insSet.run(exBy['深蹲'], daysAgo(0), 5, 5, 90, nowTime())
insSet.run(exBy['引体向上'], daysAgo(2), 4, 8, 0, nowTime())
insSet.run(exBy['杠铃划船'], daysAgo(2), 4, 10, 50, nowTime())
insSet.run(exBy['腿举'], daysAgo(4), 4, 12, 180, nowTime())
db.prepare('INSERT INTO prs(exercise_id, weight, reps, date, updated_at) VALUES(?,?,?,?,?) ON CONFLICT(exercise_id) DO UPDATE SET weight=excluded.weight, reps=excluded.reps, date=excluded.date')
  .run(exBy['卧推'], 57.5, 5, daysAgo(0), nowTime())
db.prepare('INSERT INTO prs(exercise_id, weight, reps, date, updated_at) VALUES(?,?,?,?,?) ON CONFLICT(exercise_id) DO UPDATE SET weight=excluded.weight, reps=excluded.reps, date=excluded.date')
  .run(exBy['深蹲'], 90, 5, daysAgo(0), nowTime())
const insBody = db.prepare('INSERT INTO body_metrics(date, weight, bodyfat, measure) VALUES(?,?,?,?)')
for (const [i, w] of [[6, 63.2], [4, 62.8], [2, 62.4], [0, 62.0]].entries()) insBody.run(daysAgo(6 - i * 2), w[1], 18.5 - i * 0.2, '{}')
db.prepare('INSERT INTO workout_logs(date, feeling, soreness) VALUES(?,?,?) ON CONFLICT(date) DO UPDATE SET feeling=excluded.feeling, soreness=excluded.soreness')
  .run(daysAgo(0), '状态不错，睡眠足', '胸外侧有点酸')

// 饮食
const insFood = db.prepare('INSERT INTO food_entries(meal, name, calories, protein, date, source, created_at) VALUES(?,?,?,?,?,?,?)')
insFood.run('breakfast', '鸡蛋×2 + 全麦面包', 390, 21.9, daysAgo(0), 'manual', nowTime())
insFood.run('lunch', '鸡胸肉饭', 650, 45, daysAgo(0), 'manual', nowTime())
insFood.run('dinner', '虾仁西兰花', 320, 30, daysAgo(0), 'manual', nowTime())
insFood.run('breakfast', '燕麦牛奶', 320, 14, daysAgo(1), 'manual', nowTime())
insFood.run('lunch', '牛肉面', 580, 28, daysAgo(1), 'manual', nowTime())
db.prepare('INSERT INTO shopping_list(name, done, created_at) VALUES(?,0,?)').run('鸡胸肉 1kg', nowTime())
db.prepare('INSERT INTO shopping_list(name, done, created_at) VALUES(?,0,?)').run('燕麦片', nowTime())
db.prepare('INSERT INTO shopping_list(name, done, created_at) VALUES(?,1,?)').run('鸡蛋一板', nowTime())

// 游戏
const insGame = db.prepare('INSERT INTO games(name, status, total_minutes, platform) VALUES(?,?,?,?)')
insGame.run('塞尔达·王国之泪', 'playing', 1420, 'Switch')
insGame.run('黑神话·悟空', 'backlog', 0, 'Steam')
insGame.run('空洞骑士', 'finished', 2560, 'Switch')
insGame.run('原神', 'dropped', 8600, 'PC')
const insSession = db.prepare('INSERT INTO game_sessions(game_id, date, minutes, created_at) VALUES(?,?,?,?)')
insSession.run(1, daysAgo(0), 55, nowTime())
insSession.run(1, daysAgo(1), 80, nowTime())
const insShow = db.prepare('INSERT INTO shows(name, season, episode, note) VALUES(?,?,?,?)')
insShow.run('进击的巨人', 2, 5, '和朋友同步追')
insShow.run('请回答1988', 1, 12, '')
db.prepare('INSERT INTO wishlist(name, note, created_at) VALUES(?,?,?)').run('艾尔登法环 DLC', '等打折', nowTime())

// 妈妈
const insMed = db.prepare('INSERT INTO medications(name, dose, times) VALUES(?,?,?)')
insMed.run('降压药', '5mg', JSON.stringify(['08:00', '20:00']))
insMed.run('钙片', '1片', JSON.stringify(['12:00']))
for (const d of [0, 1, 2, 3]) {
  db.prepare('INSERT INTO med_logs(med_id, date, time_label, status) VALUES(?,?,?,?)').run(1, daysAgo(d), '08:00', 'taken')
  db.prepare('INSERT INTO med_logs(med_id, date, time_label, status) VALUES(?,?,?,?)').run(1, daysAgo(d), '20:00', 'taken')
  db.prepare('INSERT INTO med_logs(med_id, date, time_label, status) VALUES(?,?,?,?)').run(2, daysAgo(d), '12:00', 'taken')
}
const insMetric = db.prepare('INSERT INTO health_metrics(kind, value, date, created_at) VALUES(?,?,?,?)')
for (const [i, v] of [[4, 152], [3, 148], [2, 138], [1, 132], [0, 135]].entries()) insMetric.run('bp_sys', v[1], daysAgo(4 - i * 1), nowTime())
for (const [i, v] of [[4, 96], [3, 94], [2, 90], [1, 86], [0, 84]].entries()) insMetric.run('bp_dia', v[1], daysAgo(4 - i * 1), nowTime())
insMetric.run('sugar', 6.2, daysAgo(2), nowTime())
insMetric.run('heart', 88, daysAgo(1), nowTime())
  db.prepare('INSERT INTO peace_records(member, date, note, created_at) VALUES(?,?,?,?) ON CONFLICT(member, date) DO UPDATE SET note=excluded.note')
    .run('妈妈', todayStr(), '妈今天很好', nowTime())
db.prepare('INSERT INTO emergency_contacts(name, phone) VALUES(?,?)').run('我', '13800000000')
db.prepare('INSERT INTO emergency_contacts(name, phone) VALUES(?,?)').run('舅舅', '13900000000')
db.prepare('INSERT INTO steps_sleep(date, steps, sleep_hours) VALUES(?,?,?) ON CONFLICT(date) DO UPDATE SET steps=excluded.steps').run(daysAgo(0), 5200, 7.5)

// 杂项
const insDoc = db.prepare('INSERT INTO documents(kind, name, expire_date, note) VALUES(?,?,?,?)')
const docExp = d => { const x = new Date(now); x.setDate(now.getDate() + d); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}` }
insDoc.run('身份证', '身份证', docExp(2100), '')
insDoc.run('学生证', '学生证', docExp(120), '注册章盖到 2026-2027')
insDoc.run('驾照', 'C1 驾照', docExp(2000), '')
db.prepare('INSERT INTO items(name, location, warranty_until, note) VALUES(?,?,?,?)').run('Kindle', '宿舍书架', docExp(160), '京东发票已存邮箱')
db.prepare('INSERT INTO campus_card_records(date, amount, kind, balance, note) VALUES(?,?,?,?,?)').run(daysAgo(1), 200, 'recharge', 322.5, '')
db.prepare('INSERT INTO campus_card_records(date, amount, kind, balance, note) VALUES(?,?,?,?,?)').run(daysAgo(0), 18.5, 'consume', 304, '午饭')
db.prepare('INSERT INTO tickets(kind, info, date, created_at) VALUES(?,?,?,?)').run('train', 'G123 北京西→武汉 12-01 08:00 05车12F', daysAgo(1), nowTime())

// 日记
const insDiary = db.prepare('INSERT INTO diaries(date, content, mood, created_at) VALUES(?,?,?,?) ON CONFLICT(date) DO UPDATE SET content=excluded.content, mood=excluded.mood')
insDiary.run(daysAgo(0), '训练破 PR 了，晚上给妈打了个电话', 4, nowTime())
insDiary.run(daysAgo(1), '课有点多，累但充实', 3, nowTime())
insDiary.run(daysAgo(2), '实验报告终于写完了', 4, nowTime())
insDiary.run(daysAgo(3), '下雨天就想躺着', 2, nowTime())
insDiary.run(daysAgo(5), '和室友聚餐，聊到熄灯', 5, nowTime())

closeDb()
console.log('演示数据填充完成！重启应用或刷新页面即可看到效果。')
console.log('演示后如需清空：设置 → 数据 → 清空全部数据。')