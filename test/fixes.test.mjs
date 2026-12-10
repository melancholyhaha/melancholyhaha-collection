import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-fix-'))
process.env.DATA_DIR = tmp

const { createApp } = await import('../server/index.js')
const { closeDb, UPLOADS_DIR, getDb, backfillTodoDoneAt } = await import('../server/db/index.js')

const server = createApp().listen(0)
const base = `http://127.0.0.1:${server.address().port}`
after(() => { server.close(); closeDb() })

const j = r => r.json()
const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const put = (p, body) => fetch(base + p, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const del = p => fetch(base + p, { method: 'DELETE' })

test('H2: 待办编辑标题与截止时间', async () => {
  const t = await j(await post('/api/todo/todos', { title: '旧标题', due_at: '2027-01-05 10:00' }))
  await put(`/api/todo/todos/${t.id}`, { title: '新标题', due_at: '2027-01-08 18:00' })
  const list = await j(await fetch(`${base}/api/todo/todos?now=2027-01-01T10:00:00`))
  const row = list.find(x => x.id === t.id)
  assert.equal(row.title, '新标题')
  assert.equal(row.due_at, '2027-01-08 18:00')
  await del(`/api/todo/todos/${t.id}`)
})
test('H3: 补录指定日期的时长落在该日', async () => {
  const g = await j(await post('/api/entertainment/games', { name: 'H3测试游戏' }))
  await post('/api/entertainment/sessions', { game_id: g.id, minutes: 33, date: '2027-02-01' })
  const b = await j(await fetch(`${base}/api/entertainment/budget-status?now=2027-02-01T20:00:00`))
  assert.equal(b.played, 33)
  const other = await j(await fetch(`${base}/api/entertainment/budget-status?now=2027-02-02T20:00:00`))
  assert.equal(other.played, 0)
  await del(`/api/entertainment/games/${g.id}`)
})
test('H4: 番茄钟计时刷新恢复（经过时间折算）', async () => {
  const { restorePomodoro } = await import('../web/src/utils/timer-restore.js')
  // 3 分钟前保存，专注剩 20 分钟 → 恢复剩 17 分钟，运行中
  const r1 = restorePomodoro({ mode: 'focus', secondsLeft: 1200, totalSeconds: 1500, running: true, savedAt: Date.now() - 3 * 60000 })
  assert.equal(r1.secondsLeft, 1020)
  assert.equal(r1.mode, 'focus')
  assert.equal(r1.running, true)
  // 剩余时间已耗尽 → 丢弃
  assert.equal(restorePomodoro({ mode: 'focus', secondsLeft: 60, totalSeconds: 1500, running: true, savedAt: Date.now() - 2 * 60000 }), null)
  // 超过 60 分钟间隔 → 丢弃
  assert.equal(restorePomodoro({ mode: 'focus', secondsLeft: 1500, totalSeconds: 1500, running: true, savedAt: Date.now() - 61 * 60000 }), null)
  // 无保存 → null
  assert.equal(restorePomodoro(null), null)
  // 暂停状态恢复：不折算（暂停时不应流逝——但简化实现按墙钟折算，暂停保存的恢复值以保存时为准）：
  // 约定：暂停状态保存的 secondsLeft 就是恢复值（running=false 时前端保存的是暂停时刻剩余，恢复不折算由前端控制——纯函数按墙钟折算，因此暂停恢复需前端保存即暂停时的值并接受折算）。
  // 此处验证休息模式与边界：
  const r2 = restorePomodoro({ mode: 'break', secondsLeft: 300, totalSeconds: 300, running: false, savedAt: Date.now() })
  assert.equal(r2.mode, 'break')
  assert.equal(r2.secondsLeft, 300)
  assert.equal(r2.running, false)
})

test('H4: 游戏计时刷新恢复（开始时间折算时长）', async () => {
  const { restoreGameTimer } = await import('../web/src/utils/timer-restore.js')
  // 10 分钟前开始 → 已计 600 秒
  const r1 = restoreGameTimer({ gameId: 3, name: '测试', startAt: Date.now() - 10 * 60000 })
  assert.equal(r1.gameId, 3)
  assert.equal(r1.elapsedSec, 600)
  // 超过 4 小时 → 丢弃（大概率忘了停止）
  assert.equal(restoreGameTimer({ gameId: 3, startAt: Date.now() - 5 * 3600000 }), null)
  // 未来时间（异常）→ 丢弃
  assert.equal(restoreGameTimer({ gameId: 3, startAt: Date.now() + 60000 }), null)
  // 无保存 → null
  assert.equal(restoreGameTimer(null), null)
})
test('M1: 吃药提醒 pending 附带时间点，横幅可直通已吃', async () => {
  await put('/api/settings', { familyMembers: JSON.stringify(['妈妈']) })
  await post('/api/mom/medications', { name: 'M1药', dose: '1片', times: ['07:30', '21:30'] })
  const p = await j(await fetch(`${base}/api/reminders/pending?now=2027-03-01T07:40:00`))
  const med = p.fresh.find(f => f.type === 'medication')
  assert.ok(med, '应产生吃药提醒')
  assert.equal(med.time_label, '07:30')
  assert.equal(med.date, '2027-03-01')
  // 横幅「已吃」直通：take + ack → med_logs 记录 + 铃铛消失
  await post('/api/mom/med-logs/take', { med_id: med.refId, date: med.date, time_label: med.time_label })
  await post(`/api/reminders/ack/${med.logId}`, {})
  const p2 = await j(await fetch(`${base}/api/reminders/pending?now=2027-03-01T07:41:00`))
  assert.ok(!p2.unacked.some(u => u.logId === med.logId))
  const week = await j(await fetch(`${base}/api/mom/med-logs/week?now=2027-03-01T08:00:00`))
  const m = week.todayMeds.find(x => x.id === med.refId)
  assert.equal(m.slots.find(s => s.time === '07:30').status, 'taken')
})
test('M2: 周次未设置时 parity 为 null，设置后单双周正确', async () => {
  const w1 = await j(await fetch(`${base}/api/timetable/week?date=2027-03-01`))
  assert.equal(w1.week, null)
  assert.equal(w1.parity, null)
  await put('/api/settings', { semesterStart: '2027-02-22' })
  const w2 = await j(await fetch(`${base}/api/timetable/week?date=2027-02-22`))
  assert.equal(w2.week, 1)
  assert.equal(w2.parity, 'odd')
  const w3 = await j(await fetch(`${base}/api/timetable/week?date=2027-03-01`))
  assert.equal(w3.week, 2)
  assert.equal(w3.parity, 'even')
  await put('/api/settings', { semesterStart: '' })
})
test('M3: 周统计改为自然周（周一为起点）', async () => {
  // 2027-03-03 是周三，本周一 = 2027-03-01
  const g = await j(await post('/api/entertainment/games', { name: 'M3测试' }))
  await post('/api/todo/pomodoros', { minutes: 25, date: '2027-03-01' })
  await post('/api/todo/pomodoros', { minutes: 25, date: '2027-02-26' })
  await post('/api/entertainment/sessions', { game_id: g.id, minutes: 40, date: '2027-03-01' })
  await post('/api/entertainment/sessions', { game_id: g.id, minutes: 40, date: '2027-02-25' })
  const week = await j(await fetch(`${base}/api/todo/pomodoros/week?now=2027-03-03T10:00:00`))
  assert.deepEqual(week.map(w => w.date), ['2027-03-01'])
  assert.equal(week[0].minutes, 25)
  const cmp = await j(await fetch(`${base}/api/entertainment/week-compare?now=2027-03-03T10:00:00`))
  assert.equal(cmp.playMinutes, 40)
  assert.equal(cmp.studyMinutes, 25)
  assert.equal(cmp.start, '2027-03-01')
  await del(`/api/entertainment/games/${g.id}`)
})
test('M4: 健康指标数值范围校验', async () => {
  await put('/api/settings', { familyMembers: JSON.stringify(['妈妈']) })
  const bad1 = await post('/api/mom/metrics', { kind: 'bp_sys', value: 9999 })
  assert.equal(bad1.status, 400)
  const bad2 = await post('/api/mom/metrics', { kind: 'heart', value: 500 })
  assert.equal(bad2.status, 400)
  const bad3 = await post('/api/mom/metrics', { kind: 'sugar', value: 50 })
  assert.equal(bad3.status, 400)
  const ok1 = await post('/api/mom/metrics', { kind: 'bp_sys', value: 300 })
  assert.equal(ok1.status, 200)
  const ok2 = await post('/api/mom/metrics', { kind: 'sugar', value: 0.1 })
  assert.equal(ok2.status, 200)
  const ok3 = await post('/api/mom/metrics', { kind: 'heart', value: 250 })
  assert.equal(ok3.status, 200)
})
test('K4: 财务总览纳入本月收入与结余', async () => {
  await post('/api/finance/incomes', { amount: 1500, kind: '家里打钱', date: '2027-04-01' })
  await post('/api/finance/expenses', { amount: 300, category: '吃饭', date: '2027-04-02' })
  await put('/api/finance/budgets', { '吃饭': 1000 })
  const b = await j(await fetch(`${base}/api/finance/budgets?now=2027-04-02T12:00:00`))
  assert.equal(b.total.totalIncome, 1500)
  assert.equal(b.total.spent, 300)
  assert.equal(b.total.balance, 1200)
  assert.equal(b.total.limit, 1000)
})

test('K5: 饮食界面普通/健身版本切换', async () => {
  // settings.dietUiMode 默认 fitness（健身完整版）；plain（普通版）时前端隐藏蛋白/克重细节
  await put('/api/settings', { dietUiMode: 'plain' })
  const s = await j(await fetch(`${base}/api/settings`))
  assert.equal(s.dietUiMode, 'plain')
  await put('/api/settings', { dietUiMode: 'fitness' })
  const s2 = await j(await fetch(`${base}/api/settings`))
  assert.equal(s2.dietUiMode, 'fitness')
})
test('M6: 饮食拍照留档（schema v2 photo 列 + 文件存储）', async () => {
  // 新库 schema v2：food_entries 有 photo 列
  const Database = (await import('better-sqlite3')).default
  const cols = new Database(path.join(tmp, 'app.db'), { readonly: true }).prepare('PRAGMA table_info(food_entries)').all().map(c => c.name)
  assert.ok(cols.includes('photo'), 'food_entries 应含 photo 列')
  // POST 带 photoDataUrl → 文件创建 + photo 路径返回
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  const e1 = await j(await post('/api/diet/entries', { meal: 'lunch', name: '红烧肉', calories: 450, protein: 12, photoDataUrl: png, date: '2027-03-05' }))
  assert.ok(String(e1.photo).startsWith('uploads/food/'), 'photo 应指向 uploads/food')
  assert.ok(fs.existsSync(path.join(UPLOADS_DIR, e1.photo.replace(/^uploads\//, ''))), '照片文件应存在')
  // 后续项引用已有 photoPath → 不重复建文件
  const e2 = await j(await post('/api/diet/entries', { meal: 'lunch', name: '米饭', calories: 230, protein: 5, photoPath: e1.photo, date: '2027-03-05' }))
  assert.equal(e2.photo, e1.photo)
  const files = fs.readdirSync(path.join(UPLOADS_DIR, 'food')).filter(f => f.startsWith('food-'))
  assert.equal(files.length, 1)
  const entries = await j(await fetch(`${base}/api/diet/entries?date=2027-03-05`))
  assert.equal(entries.entries.filter(x => x.photo).length, 2)
})
test('K1: 课表单行内嵌多区间（sections 多节次）', async () => {
  await put('/api/settings', { semesterStart: '2027-03-01' })
  const c = await j(await post('/api/timetable/courses', {
    name: '高等数学', teacher: '张老师', color: '#409EFF',
    sections: [
      { weekday: 1, startTime: '08:00', endTime: '09:40', weekType: 'all', weekStart: 1, weekEnd: 8 },
      { weekday: 1, startTime: '10:00', endTime: '11:40', weekType: 'all', weekStart: 9, weekEnd: 16 }
    ]
  }))
  assert.ok(c.id > 0)
  assert.equal(c.sections.length, 2)
  const list = await j(await fetch(`${base}/api/timetable/courses`))
  const row = list.find(x => x.id === c.id)
  assert.equal(row.sections.length, 2)
  // 第 5 周（03-29 周一）：第一节 08:00
  const w5 = await j(await fetch(`${base}/api/timetable/week?date=2027-03-29`))
  const n5 = w5.courses.filter(x => x.name === '高等数学')
  assert.equal(n5.length, 1)
  assert.equal(n5[0].start_time, '08:00')
  // 第 10 周（05-03 周一）：第二节 10:00
  const w10 = await j(await fetch(`${base}/api/timetable/week?date=2027-05-03`))
  const n10 = w10.courses.filter(x => x.name === '高等数学')
  assert.equal(n10.length, 1)
  assert.equal(n10[0].start_time, '10:00')
  // PUT 更新第二节时间
  await put(`/api/timetable/courses/${c.id}`, {
    sections: [
      { weekday: 1, startTime: '08:00', endTime: '09:40', weekType: 'all', weekStart: 1, weekEnd: 8 },
      { weekday: 1, startTime: '10:20', endTime: '12:00', weekType: 'all', weekStart: 9, weekEnd: 16 }
    ]
  })
  const w10b = await j(await fetch(`${base}/api/timetable/week?date=2027-05-03`))
  assert.equal(w10b.courses.find(x => x.name === '高等数学').start_time, '10:20')
  // 第 17 周（06-21）：结课无课
  const w17 = await j(await fetch(`${base}/api/timetable/week?date=2027-06-21`))
  assert.equal(w17.courses.filter(x => x.name === '高等数学').length, 0)
  // 提醒规则数 = 节次数
  const reminders = await j(await fetch(`${base}/api/reminders`))
  assert.equal(reminders.filter(r => r.type === 'course' && r.ref_id === c.id).length, 2)
  // 冲突：另一课节次撞第 9-16 周的 10:20
  const bad = await post('/api/timetable/courses', { name: '线代', sections: [{ weekday: 1, startTime: '10:30', endTime: '12:00', weekType: 'all', weekStart: 9, weekEnd: 16 }] })
  assert.equal(bad.status, 409)
  await del(`/api/timetable/courses/${c.id}`)
  const remindersAfter = await j(await fetch(`${base}/api/reminders`))
  assert.equal(remindersAfter.filter(r => r.ref_id === c.id && r.type === 'course').length, 0)
})
test('K2: 习惯打卡频率设置与连击适配', async () => {
  const { habitStreakScheduled } = await import('../server/services/todo.js')
  // 纯函数：每周一三五，01/03/05/08 四个计划日都打了 → 连击 4
  const dates = ['2027-03-01', '2027-03-03', '2027-03-05', '2027-03-08']
  assert.equal(habitStreakScheduled(dates, [1, 3, 5], new Date('2027-03-08T00:00:00')), 4)
  // 03-03 缺勤 → 断链：03-08、03-05 连 2
  const d2 = ['2027-03-01', '2027-03-05', '2027-03-08']
  assert.equal(habitStreakScheduled(d2, [1, 3, 5], new Date('2027-03-08T00:00:00')), 2)
  // 每天（无 schedule）：03-07/03-06 没打 → 只连今天 1
  assert.equal(habitStreakScheduled(['2027-03-08'], null, new Date('2027-03-08T00:00:00')), 1)
  // API：创建带频率习惯 → schedule 返回 → PUT 修改
  const h = await j(await post('/api/todo/habits', { name: '跑步', schedule: [1, 3, 5] }))
  const list = await j(await fetch(`${base}/api/todo/habits`))
  const row = list.find(x => x.id === h.id)
  assert.deepEqual(row.schedule, [1, 3, 5])
  await put(`/api/todo/habits/${h.id}`, { schedule: [1, 3, 5, 7] })
  const list2 = await j(await fetch(`${base}/api/todo/habits`))
  assert.deepEqual(list2.find(x => x.id === h.id).schedule, [1, 3, 5, 7])
  // 计划日打卡（2027-03-08 周一）
  await post(`/api/todo/habits/${h.id}/check?now=2027-03-08T09:00:00`, {})
  const list3 = await j(await fetch(`${base}/api/todo/habits`))
  const row3 = list3.find(x => x.id === h.id)
  assert.equal(row3.checkedToday, false)   // 真实今天不是 2027-03-08
  assert.ok(Number.isInteger(row3.streak))
})
test('A1: 作息表默认 11 节 + 自定义后解析适配', async () => {
  // 默认 periods：11 节，settings GET 合并默认值
  const s0 = await j(await fetch(`${base}/api/settings`))
  assert.ok(Array.isArray(s0.periods))
  assert.equal(s0.periods.length, 11)
  assert.deepEqual(s0.periods[0], { start: '08:00', end: '08:45' })
  assert.deepEqual(s0.periods[10], { start: '19:50', end: '20:35' })
  // periods 端点
  const per = await j(await fetch(`${base}/api/timetable/periods`))
  assert.equal(per.periods.length, 11)
  // 默认解析：第1-2节 → 08:00-09:40
  const d1 = await j(await post('/api/timetable/parse-text', { text: '高等数学; 周一; 第1-2节; 1-16周' }))
  assert.equal(d1.items[0].startTime, '08:00')
  assert.equal(d1.items[0].endTime, '09:40')
  // 自定义作息表（第 1 节改 08:30-09:15）→ 解析自动适配
  const custom = s0.periods.map((p, i) => i === 0 ? { start: '08:30', end: '09:15' } : p)
  await put('/api/settings', { periods: custom })
  const d2 = await j(await post('/api/timetable/parse-text', { text: '高等数学; 周一; 第1-2节; 1-16周' }))
  assert.equal(d2.items[0].startTime, '08:30')
  assert.equal(d2.items[0].endTime, '09:40')
  const per2 = await j(await fetch(`${base}/api/timetable/periods`))
  assert.equal(per2.periods[0].start, '08:30')
  await put('/api/settings', { periods: s0.periods })
})
test('A2: 课表网格定位（节次→top/height）', async () => {
  const { gridLayout } = await import('../web/src/utils/grid-layout.js')
  const { PERIODS } = await import('../server/services/timetable.js')
  // 第1-2节（08:00-09:40）：top=0、height=2×64=128
  const r1 = gridLayout([{ weekday: 1, start_time: '08:00', end_time: '09:40' }], PERIODS, 64)[0]
  assert.equal(r1.top, 0)
  assert.equal(r1.height, 128)
  // 第5节（14:00-14:45）：top=4×64=256、height=64
  const r2 = gridLayout([{ weekday: 1, start_time: '14:00', end_time: '14:45' }], PERIODS, 64)[0]
  assert.equal(r2.top, 256)
  assert.equal(r2.height, 64)
  // 起始时间落在节次中间（08:30 起）→ 对齐第 1 节
  const r3 = gridLayout([{ weekday: 1, start_time: '08:30', end_time: '09:40' }], PERIODS, 64)[0]
  assert.equal(r3.top, 0)
  assert.equal(r3.height, 128)
})
test('A3: 课程拖拽换节次（时长保持、目标格对齐）', async () => {
  const { moveSection } = await import('../web/src/utils/grid-layout.js')
  const per = [['08:00', '08:45'], ['08:55', '09:40'], ['10:00', '10:45'], ['14:00', '14:45'], ['14:55', '15:40'], ['18:00', '18:45']]
  const secs = [{ weekday: 1, start_time: '08:00', end_time: '09:40' }]
  // 拖到第 4 节（14:00）→ 14:00-15:40（时长 100 分钟保持）
  const r1 = moveSection(secs, 0, 1, 3, per)
  assert.equal(r1[0].weekday, 1)
  assert.equal(r1[0].start_time, '14:00')
  assert.equal(r1[0].end_time, '15:40')
  // 拖到周六同节次 → weekday 改、时间不变
  const r2 = moveSection(secs, 0, 5, 0, per)
  assert.equal(r2[0].weekday, 5)
  assert.equal(r2[0].start_time, '08:00')
  assert.equal(r2[0].end_time, '09:40')
  // 原数组不可变
  assert.equal(secs[0].start_time, '08:00')
  // 多节次：只动目标节次
  const multi = [{ weekday: 1, start_time: '08:00', end_time: '09:40' }, { weekday: 3, start_time: '10:00', end_time: '10:45' }]
  const r3 = moveSection(multi, 1, 1, 5, per)
  assert.equal(r3[0].start_time, '08:00')
  assert.equal(r3[1].weekday, 1)
  assert.equal(r3[1].start_time, '18:00')
  assert.equal(r3[1].end_time, '18:45')
})
test('C1: 待办/番茄钟/习惯打卡移入工作分组', async () => {
  const { NAV_ITEMS } = await import('../web/src/nav-items.js')
  const work = NAV_ITEMS.filter(i => i.group === '工作').map(i => i.name)
  assert.deepEqual(work, ['日程表', '待办', '番茄钟', '习惯打卡'])
  const study = NAV_ITEMS.filter(i => i.group === '学业').map(i => i.name)
  assert.deepEqual(study, ['课表', '学业与成长'])
  // 路由仍保留页面的路径
  for (const p of ['/todo', '/agenda', '/focus', '/habits']) {
    assert.ok(NAV_ITEMS.some(i => i.path === p), `${p} 应存在于导航`)
  }
})
test('C2: 收入/AA/订阅/月报作为财务的下一级子菜单', async () => {
  const { NAV_ITEMS } = await import('../web/src/nav-items.js')
  const fin = NAV_ITEMS.find(i => i.path === '/finance')
  assert.ok(fin && Array.isArray(fin.children) && fin.children.length === 5)
  assert.deepEqual(fin.children.map(c => c.name), ['财务总账', '收入', 'AA分账', '订阅管理', '月度报表'])
  assert.equal(fin.children[0].path, '/finance')   // 第一项为财务总账
  // 子项不再作为顶层导航（避免重复渲染）
  const topPaths = NAV_ITEMS.filter(i => !i.children).map(i => i.path)
  assert.ok(!topPaths.includes('/finance-income'))
  // 生活组：财务（带 children）+ 健身/饮食/日记/游戏
  const life = NAV_ITEMS.filter(i => i.group === '生活').map(i => i.name)
  assert.deepEqual(life, ['财务', '饮食', '健身', '日记', '游戏·娱乐', '收藏'])
  // 日记已从「其他」移出，「其他」只剩四件套
  const misc = NAV_ITEMS.filter(i => i.group === '其他').map(i => i.name)
  assert.deepEqual(misc, ['证件', '物品清单', '校园卡', '出行清单'])
})
test('D1: 每个导航分组都有独立图标定义', async () => {
  const { NAV_ITEMS, GROUP_ICONS } = await import('../web/src/nav-items.js')
  // 渲染的分组（排除首页所在"今天"组——首页为顶层菜单项）
  const rendered = [...new Set(NAV_ITEMS.filter(i => i.path !== '/').map(i => i.group))]
  for (const g of rendered) {
    assert.ok(GROUP_ICONS[g], `分组 ${g} 缺少图标定义`)
  }
  // 工作分组的图标不与其他分组/首页重复
  const icons = rendered.map(g => GROUP_ICONS[g])
  assert.equal(new Set(icons).size, icons.length, '分组图标应互不相同')
  assert.equal(GROUP_ICONS.工作, 'Briefcase')
  assert.notEqual(GROUP_ICONS.工作, 'HomeFilled')
})
test('D2: 导航层级样式区分（组标题 vs 财务子菜单=菜单项风格）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/components/AppSidebar.vue', 'utf8')
  // 组级与财务子菜单分别标注 class
  assert.ok(src.includes('class="group-sub"'), '组级 sub-menu 应标注 group-sub')
  assert.ok(src.includes('class="sub-fin"'), '财务子菜单应标注 sub-fin')
  // 两层样式分别定义，不再共用一条规则
  assert.ok(src.includes('.group-sub > .el-sub-menu__title'), '组标题应有专属样式')
  assert.ok(src.includes('.sub-fin > .el-sub-menu__title'), '财务子标题应有专属样式')
  // 全局统一的旧规则已移除（不再对所有 sub-menu title 生效）
  assert.ok(!src.includes('.sidebar-menu :deep(.el-sub-menu__title) {'), '不应存在全局 sub-menu title 样式')
})
test('D3: 财务四子页功能完整（文件、关键逻辑与路由接线在位）', async () => {
  const fs = await import('node:fs')
  const checks = [
    ['web/src/views/FinanceIncomePage.vue', ['addIncome', 'incomeKinds', '记一笔收入', '/api/finance/incomes']],
    ['web/src/views/FinanceAaPage.vue', ['calcAA', 'aaResult', '历史分账', '/api/finance/aa']],
    ['web/src/views/FinanceSubPage.vue', ['addSub', 'daysUntilCharge', '添加订阅', '/api/finance/subscriptions']],
    ['web/src/views/FinanceReportPage.vue', ['renderPie', 'report-pills', '月度报表', '/api/finance/report']]
  ]
  for (const [file, keys] of checks) {
    assert.ok(fs.existsSync(file), `${file} 应存在`)
    const src = fs.readFileSync(file, 'utf8')
    for (const k of keys) assert.ok(src.includes(k), `${file} 缺少 ${k}`)
  }
  // 路由与导航接线
  const routerSrc = fs.readFileSync('web/src/router.js', 'utf8')
  for (const p of ['/finance-income', '/finance-aa', '/finance-sub', '/finance-report']) {
    assert.ok(routerSrc.includes(`'${p}':`), `router 应接线 ${p}`)
  }
  const { NAV_ITEMS } = await import('../web/src/nav-items.js')
  const fin = NAV_ITEMS.find(i => i.path === '/finance')
  assert.deepEqual(fin.children.map(c => c.path), ['/finance', '/finance-income', '/finance-aa', '/finance-sub', '/finance-report'])
})
test('E1: 财务子页路由生成（含 children 路径，点击子菜单可导航）', async () => {
  const { collectRoutePaths } = await import('../web/src/nav-items.js')
  const paths = collectRoutePaths()
  for (const p of ['/finance', '/finance-income', '/finance-aa', '/finance-sub', '/finance-report']) {
    assert.ok(paths.includes(p), `路由路径应包含 ${p}`)
  }
  // 父项在前、子项去重
  assert.ok(paths.indexOf('/finance') < paths.indexOf('/finance-income'))
  assert.equal(paths.filter(p => p === '/finance-income').length, 1)
})
test('E2: 财务子菜单标题样式对齐菜单项（健身/饮食风格）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/components/AppSidebar.vue', 'utf8')
  const m = src.match(/\.sub-fin > \.el-sub-menu__title\) \{[\s\S]*?\}/)
  assert.ok(m, 'sub-fin 样式块应在位')
  for (const k of ['height: 40px', 'line-height: 40px', 'font-size: 13px', 'color: var(--text-2)', 'padding: 0 10px']) {
    assert.ok(m[0].includes(k), `sub-fin 样式应含 ${k}`)
  }
})
test('E3: 课表卡片淡色配色（hexToRgba）', async () => {
  const { hexToRgba } = await import('../web/src/utils/grid-layout.js')
  assert.equal(hexToRgba('#409EFF', 0.16), 'rgba(64, 158, 255, 0.16)')
  assert.equal(hexToRgba('#fff', 0.5), 'rgba(255, 255, 255, 0.5)')
  assert.equal(hexToRgba('#abc', 0.2), 'rgba(170, 187, 204, 0.2)')
})
test('F2: 课表重叠并排 + 右键菜单 + 拖拽预览（结构与逻辑）', async () => {
  const { gridLayout } = await import('../web/src/utils/grid-layout.js')
  const per = [['08:00', '08:45'], ['08:55', '09:40'], ['10:00', '10:45']]
  // 单课 → 占满列宽
  const one = gridLayout([{ weekday: 1, start_time: '08:00', end_time: '09:40' }], per, 84)[0]
  assert.equal(one.leftPct, 0)
  assert.equal(one.widthPct, 100)
  assert.equal(one.top, 0)
  assert.equal(one.height, 2 * 84)
  // 两课时间重叠 → 水平并排各占 50%（不再相互覆盖）
  const two = gridLayout([
    { weekday: 1, start_time: '08:00', end_time: '09:40' },
    { weekday: 1, start_time: '08:55', end_time: '10:45' }
  ], per, 84)
  assert.equal(two[0].leftPct, 0)
  assert.equal(two[0].widthPct, 50)
  assert.equal(two[1].leftPct, 50)
  assert.equal(two[1].widthPct, 50)
  // 时间分离的两课 → 各占满列宽
  const sep = gridLayout([
    { weekday: 1, start_time: '08:00', end_time: '08:45' },
    { weekday: 1, start_time: '10:00', end_time: '10:45' }
  ], per, 84)
  assert.equal(sep[0].widthPct, 100)
  assert.equal(sep[1].widthPct, 100)
  // 结构：右键菜单与拖拽落点预览在位（正则容错行尾/空白差异）
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/TimetablePage.vue', 'utf8')
  assert.ok(/@contextmenu\.prevent\s*=\s*"onCardContext/.test(src), '课程卡片应支持右键菜单')
  assert.ok(/class="ctx-menu"/.test(src), '右键菜单浮层应在位')
  assert.ok(/class="drop-hint"/.test(src), '拖拽落点预览应在位')
  assert.ok(/left:\s*c\.leftPct/.test(src), '卡片应按并排比例定位')
})
test('G1: 健身页加载中空值保护（不访问 today.exercises 报错）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/FitnessPage.vue', 'utf8')
  // 提示区三分支：加载中 / 训练日 / 休息日
  assert.ok(/v-if="!today"[^>]*>加载中/.test(src), 'today 为 null 时应显示加载中')
  assert.ok(/v-else-if="today\.part !== 'rest'"/.test(src), '非休息日显示训练提示')
  assert.ok(/v-else[^>]*>今天是休息日/.test(src), '休息日显示休息提示')
  // 动作区仅在 today 存在且非休息日时渲染
  assert.ok(/<template v-if="today && today\.part !== 'rest'">/.test(src), '动作区应加 today 存在判断')
  assert.ok(/v-for="e in today\?\.exercises \|\| \[\]"/.test(src), '选项遍历应有空值兜底')
  // 回归：不应出现裸访问 today.exercises 的 v-for，也不应用可选链做 v-if 主判断
  assert.ok(!/v-for="e in today\.exercises"/.test(src), '不应裸遍历 today.exercises')
  assert.ok(!/v-if="today\?\.part !== 'rest'"/.test(src), '不应以可选链比较结果作渲染判断')
  // 图表：切到身体数据 tab 时重新渲染
  assert.ok(/import \{[^}]*\bwatch\b[^}]*\} from 'vue'/.test(src), '应引入 watch')
  assert.ok(/watch\(tab,[\s\S]*?renderChart\(\)/.test(src), '切到身体数据 tab 应重新渲染图表')
})
test('G2: 首页今日课程展开多节次（不漏课）', async () => {
  const c = await j(await post('/api/timetable/courses', {
    name: 'G2多节次课', color: '#409EFF',
    sections: [
      { weekday: 2, startTime: '08:00', endTime: '09:40', weekType: 'all', weekStart: 1, weekEnd: 20 },
      { weekday: 2, startTime: '10:00', endTime: '11:40', weekType: 'all', weekStart: 1, weekEnd: 20 }
    ]
  }))
  assert.ok(c.id, '课程应创建成功')
  try {
    const d = await j(await fetch(`${base}/api/dashboard?now=2026-12-01T09:30:00`))
    // W3 后：09:30 第一节进行中 → ongoing 展示第一节，list 排除之，仅剩第二节
    assert.equal(d.courses.ongoing?.name, 'G2多节次课', '进行中的第一节应由 ongoing 展示')
    const rows = d.courses.list.filter(x => x.name === 'G2多节次课')
    assert.equal(rows.length, 1, 'list 应排除正在上的那节（只剩第二节）')
    assert.equal(d.courses.remainingToday, 1, '剩余节数不含进行中（只剩第二节）')
    const fs = await import('node:fs')
    const comp = fs.readFileSync('web/src/components/AgendaList.vue', 'utf8')
    assert.ok(/:key="it\.key"/.test(comp), '日程行应使用唯一 key')
    const ag = await j(await fetch(`${base}/api/agenda/today?date=2026-12-01&now=2026-12-01T09:30:00`))
    const keys = ag.items.filter(x => x.title === 'G2多节次课').map(x => x.key)
    assert.deepEqual(keys, [`course:${c.id}:0`, `course:${c.id}:1`], '多节次应拆成两条且 key 唯一')
  } finally {
    await del(`/api/timetable/courses/${c.id}`)
  }
})
test('G3: 空状态提供内置操作按钮（不再指向"右上角"）', async () => {
  const fs = await import('node:fs')
  const cases = [
    ['web/src/views/FinancePage.vue', 'addOpen = true', '记一笔'],
    ['web/src/views/FinanceIncomePage.vue', 'incOpen = true', '记一笔收入'],
    ['web/src/views/FinanceSubPage.vue', 'subOpen = true', '添加订阅'],
    ['web/src/views/StuffCardPage.vue', "openCard('')", '记一笔'],
    ['web/src/views/StuffDocsPage.vue', 'openAdd', '添加证件'],
    ['web/src/views/StuffItemsPage.vue', 'itemOpen = true', '添加物品']
  ]
  for (const [file, openExpr, label] of cases) {
    const src = fs.readFileSync(file, 'utf8')
    assert.ok(!src.includes('点击右上角'), `${file} 不应再提示点击右上角`)
    const m = src.match(/<EmptyState[\s\S]*?<\/EmptyState>/)
    assert.ok(m, `${file} 空状态应含内置操作区`)
    assert.ok(m[0].includes(`@click="${openExpr}"`), `${file} 空状态按钮应打开 ${openExpr}`)
    assert.ok(m[0].includes(label), `${file} 空状态按钮文案应为 ${label}`)
  }
})
test('G4: 未设预算时余额不为负数（显示未设预算）', async () => {
  await put('/api/finance/budgets', { 吃饭: 0, 交通: 0, 日用: 0, 社交: 0, 学习: 0, 游戏: 0 })
  const e = await j(await post('/api/finance/expenses', { amount: 42.5, category: '吃饭', note: 'G4测试', date: '2026-12-15' }))
  assert.ok(e.id, '支出应创建成功')
  try {
    const b = await j(await fetch(`${base}/api/finance/budgets?now=2026-12-15T12:00:00`))
    assert.equal(b.total.limit, 0, '未设预算 limit 应为 0')
    assert.equal(b.total.remaining, 0, '未设预算时剩余不应为负')
    assert.equal(b.total.level, 'none')
    assert.ok(b.total.spent >= 42.5, '已花金额应正常统计')
    const d = await j(await fetch(`${base}/api/dashboard?now=2026-12-15T12:00:00`))
    assert.equal(d.wallet.limit, 0)
    assert.equal(d.wallet.remaining, 0, '首页钱包未设预算时不应为负')
    assert.ok(d.wallet.spent >= 42.5)
    const fs = await import('node:fs')
    assert.ok(fs.readFileSync('web/src/views/HomePage.vue', 'utf8').includes('还没设置本月预算'), '首页应展示未设预算')
    assert.ok(fs.readFileSync('web/src/views/FinancePage.vue', 'utf8').includes('未设预算'), '财务页应展示未设预算')
  } finally {
    await del(`/api/finance/expenses/${e.id}`)
  }
})
test('G5: 记一笔不选分类也能保存（未分类）', async () => {
  const e1 = await j(await post('/api/finance/expenses', { amount: 12.3, note: 'G5无分类' }))
  assert.ok(e1.id, '不选分类应能保存')
  const e2 = await j(await post('/api/finance/expenses', { amount: 3.5, category: '', note: 'G5空分类' }))
  assert.ok(e2.id, '空分类应能保存')
  const bad = await post('/api/finance/expenses', { amount: 5, category: '乱填' })
  assert.equal(bad.status, 400, '非法分类仍应 400')
  try {
    const list = await j(await fetch(`${base}/api/finance/expenses`))
    const rows = list.filter(x => x.note === 'G5无分类' || x.note === 'G5空分类')
    assert.equal(rows.length, 2)
    assert.ok(rows.every(x => !x.category), '两条均应为未分类')
    const b = await j(await fetch(`${base}/api/finance/budgets`))
    assert.ok(b.total.spent >= 15.8, '已花应包含未分类支出')
    const fs = await import('node:fs')
    assert.ok(fs.readFileSync('web/src/views/FinancePage.vue', 'utf8').includes('未分类'), '流水分类列应有未分类兜底')
    assert.ok(fs.readFileSync('server/routes/dashboard.js', 'utf8').includes("'未分类'"), '首页大头应对未分类兜底')
  } finally {
    await del(`/api/finance/expenses/${e1.id}`)
    await del(`/api/finance/expenses/${e2.id}`)
  }
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/FinancePage.vue', 'utf8')
  assert.ok(/>不分类<\/el-button>/.test(src), '分类区应提供不分类按钮')
  assert.ok(/if \(!newExp\.amount\) return ElMessage\.warning\('请填写金额'\)/.test(src), '保存只应强制金额')
  assert.ok(!/!newExp\.amount \|\| !newExp\.category/.test(src), '不应再强制点选分类')
})
test('H1: 设置预算入口与已用/剩余百分比展示', async () => {
  await put('/api/finance/budgets', { 吃饭: 500, 交通: 0, 日用: 0, 社交: 0, 学习: 0, 游戏: 0 })
  const e = await j(await post('/api/finance/expenses', { amount: 387, category: '吃饭', note: 'H1测试' }))
  assert.ok(e.id, '支出应创建成功')
  try {
    const b = await j(await fetch(`${base}/api/finance/budgets`))
    assert.equal(b.total.limit, 500, '预算应保存成功')
    assert.ok(b.total.spent >= 387, '已花应包含 H1 支出')
    assert.equal(b.total.remaining, Math.round((500 - b.total.spent) * 100) / 100, '剩余 = 预算 - 已花')
  } finally {
    await del(`/api/finance/expenses/${e.id}`)
  }
  await put('/api/finance/budgets', { 吃饭: 0 })
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/FinancePage.vue', 'utf8')
  assert.ok(/<el-button :icon="Setting" circle title="设置预算" aria-label="设置预算" @click="openBudget" \/>/.test(src), '应有设置预算按钮入口（图标按钮，与记一笔同排一行）')
  assert.ok(/v-model="budgetOpen"[\s\S]*?title="设置本月预算"/.test(src), '应有设置预算弹窗')
  assert.ok(/await put\('\/api\/finance\/budgets', body\)/.test(src), '保存应调用预算接口')
  assert.ok(/total-used__pct">\{\{ percentUsed \}\}%/.test(src), '总预算卡右上角应显示已用百分比大数字')
  assert.ok(/class="total-pill"/.test(src), '节奏提示应缩成进度条右端小胶囊')
  assert.ok(/class="total-foot"[\s\S]*?收入[\s\S]*?结余/.test(src), '底部只保留收入 / 结余两项')
})
test('I1: 课表日期行 7 列对齐（周一→周日不再错位）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/TimetablePage.vue', 'utf8')
  assert.ok(!/<div class="date-month"/.test(src), '日期行不应有 date-month 占位（7 列 grid 塞 8 元素导致周日掉第二行）')
  assert.ok(!/date-month">&nbsp;/.test(src), '不应残留占位符')
  assert.ok(/v-for="\(wd, di\) in weekDates"/.test(src), '日期行渲染 7 天')
  assert.ok(/\['一','二','三','四','五','六','日'\]\[di\]/.test(src), '日期行按周一→周日从左到右排列')
  assert.ok(/grid-template-columns: repeat\(7, 1fr\)/.test(src), '日期行与课程列同为 7 列')
})
test('I2: 选节次按作息表自动两节连排', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/TimetablePage.vue', 'utf8')
  assert.ok(/const next = periodsList\.value\[idx \+ 1\]/.test(src), '应取下一节次')
  assert.ok(/s\.endTime = next \? next\.end : p\.end/.test(src), '结束时间应为两节连排（含中间休息）')
  assert.ok(/function newSection\([\s\S]*?p0\?\.start \|\| '08:00'/.test(src), '新节次默认开始应取自作息表')
  assert.ok(/\(p1 \|\| p0\)\?\.end \|\| '09:40'/.test(src), '新节次默认结束应为两节连排')
})
test('I3: 同一时间加课返回 409 冲突（前端提示失败、不可强制保存）', async () => {
  const a = await j(await post('/api/timetable/courses', { name: 'I3课程A', sections: [{ weekday: 2, startTime: '08:00', endTime: '09:40', weekType: 'all', weekStart: 1, weekEnd: 20 }] }))
  assert.ok(a.id, '课程A应创建成功')
  try {
    const r = await post('/api/timetable/courses', { name: 'I3课程B', sections: [{ weekday: 2, startTime: '08:00', endTime: '09:40', weekType: 'all', weekStart: 1, weekEnd: 20 }] })
    assert.equal(r.status, 409, '同一时间加课应返回 409')
    const body = await r.json()
    assert.ok(body.conflicts?.length, '应返回冲突详情')
    const same = await put(`/api/timetable/courses/${a.id}`, { name: 'I3课程A改名' })
    assert.equal(same.status, 200, '编辑自身不应误判冲突')
  } finally {
    await del(`/api/timetable/courses/${a.id}`)
  }
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/TimetablePage.vue', 'utf8')
  assert.ok(!src.includes('仍要保存'), '不应再提供强制保存选项')
  assert.ok(/保存失败：该时间段已有课程/.test(src), '409 应提示保存失败')
})
test('I4: 课程时间落在节次间隙按上一节结束归整（左轴/卡片对齐）', async () => {
  const { gridLayout } = await import('../web/src/utils/grid-layout.js')
  const periods = [['08:00', '08:45'], ['08:50', '09:35'], ['10:00', '10:45']]
  const [c] = gridLayout([{ id: 1, weekday: 1, start_time: '08:00', end_time: '09:40' }], periods, 84)
  assert.equal(c.top, 0)
  assert.equal(c.height, 168, '09:40 在 09:35-10:00 间隙应按第 2 节结束（跨 2 节）')
  const [c2] = gridLayout([{ id: 2, weekday: 1, start_time: '08:00', end_time: '09:35' }], periods, 84)
  assert.equal(c2.height, 168, '贴节次边界的两节连排仍跨 2 节')
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/TimetablePage.vue', 'utf8')
  assert.ok(/\.axis-month \{\s*height: 56px/.test(src), 'axis-month 高度 56px（与日期行对齐）')
  assert.ok(/<div class="axis-month">节次<\/div>/.test(src), '左轴应显示「节次」而非月份')
  // R5 后：PUT periods 带杂质 → 400 拒绝（不再静默过滤丢弃）；合法 periods 正常生效
  const badPut = await put('/api/settings', { periods: [{ index: 1, start: '08:10', end: '08:55' }, { start: 'bad', end: 'x' }] })
  assert.equal(badPut.status, 400, '杂质 periods 应被拒绝（不再静默过滤）')
  await put('/api/settings', { periods: [{ start: '08:10', end: '08:55' }] })
  const p = await j(await fetch(`${base}/api/timetable/periods`))
  assert.deepEqual(p.periods, [{ start: '08:10', end: '08:55' }], '合法 periods 应生效')
})
test('J1: 课表左侧栏显示每节起止时间（与作息表一致）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/TimetablePage.vue', 'utf8')
  const m = src.match(/<div v-for="\(p, i\) in periodsList"[\s\S]*?<\/div>/)
  assert.ok(m, '应找到左侧栏节次循环')
  assert.ok(m[0].includes('{{ p.start }}'), '应显示开始时间')
  assert.ok(!m[0].includes('{{ p.end }}'), '不再显示结束时间（下一节开始即上一节结束）')
  assert.ok(/\.period-label__no \{[^}]*font-size: var\(--fs-12\)/.test(src), '节次号 12px 加粗')
  assert.ok(/\.period-label__time \{[^}]*font-size: var\(--fs-11\)/.test(src), '起始时间在节次胶囊内')
  assert.ok(/\.period-label \{[^}]*background: var\(--bg-subtle\)/.test(src), '节次轴浅底胶囊')
})
test('J2: 拖拽课程按节次边界吸附（占节数保持、预览一致）', async () => {
  const { moveSection, periodSpan } = await import('../web/src/utils/grid-layout.js')
  const periods = [['08:00', '08:45'], ['08:50', '09:35'], ['10:00', '10:45'], ['10:50', '11:35']]
  const out = moveSection([{ weekday: 1, start_time: '08:00', end_time: '09:35' }], 0, 2, 2, periods)
  assert.equal(out[0].start_time, '10:00')
  assert.equal(out[0].end_time, '11:35', '两节连排拖到第 3 节 → 贴齐 10:00-11:35')
  const out2 = moveSection([{ weekday: 1, start_time: '08:00', end_time: '09:35' }], 0, 1, 3, periods)
  assert.equal(out2[0].start_time, '10:50')
  assert.equal(out2[0].end_time, '11:35', 'span 超出最后一节 → 收缩贴边')
  const out3 = moveSection([{ weekday: 1, start_time: '08:00', end_time: '08:45' }], 0, 2, 3, periods)
  assert.equal(out3[0].start_time, '10:50')
  assert.equal(out3[0].end_time, '11:35', '单节课程拖动仍单节')
  assert.equal(periodSpan('08:00', '09:40', periods), 2, '间隙时间也归整为 2 节')
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/TimetablePage.vue', 'utf8')
  assert.ok(/height: \(dragging\.span \|\| 1\) \* rowH/.test(src), '拖拽预览应按占节数显示')
  assert.ok(/dragging\.span = Math\.max\(1, Math\.round\(/.test(src), '拖起时应计算占节数')
})
test('K1: 证件页空状态隐藏头部添加按钮（不再同屏两个）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/StuffDocsPage.vue', 'utf8')
  assert.ok(/v-if="docs\.length" type="primary" @click="openAdd">添加证件/.test(src), '头部按钮应随列表为空而隐藏')
  const m = src.match(/<EmptyState[\s\S]*?<\/EmptyState>/)
  assert.ok(m && m[0].includes('添加证件'), '空状态内置按钮应保留')
})
test('K2: 首页卡片等高网格 + 健身卡开关', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/HomePage.vue', 'utf8')
  assert.ok(/class="home-grid"/.test(src), '首页卡片应为等高网格')
  assert.ok(/<HomeCardCell v-if="cardOn\('agenda'\)" card-key="agenda" wide/.test(src), '日程卡整行（wide）')
  assert.ok(/<HomeCardCell v-if="cardOn\('wallet'\)" card-key="wallet"/.test(src), '三列等宽网格（普通卡占一列）')
  assert.ok(/\.home-card \{\s*height: 100%;/.test(src) && !/min-height: 168px/.test(src), '卡片高度 100% 对齐同行最高（改由 Grid 撑满，不再写死 min-height）')
  assert.ok(/<HomeCardCell v-if="cardOn\('fitness'\)" card-key="fitness"/.test(src), '训练卡应受开关控制')
  const r = await j(await fetch(`${base}/api/settings`))
  assert.equal(r.showFitnessCard, true, 'GET /api/settings 应合并默认值 showFitnessCard=true')
})
test('K3: 健身快速记录数字框加标签（组/次/kg）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/FitnessPage.vue', 'utf8')
  const m = src.match(/<div class="quick-log">[\s\S]*?class="q-submit"/)
  assert.ok(m, '应找到快速记录区')
  assert.ok(/<span class="q-label">组<\/span>\s*<el-input-number/.test(m[0]), '组数标签应在输入框上方')
  assert.ok(/<span class="q-label">次<\/span>\s*<el-input-number/.test(m[0]), '次数标签应在输入框上方')
  assert.ok(/<span class="q-label">kg<\/span>\s*<el-input-number/.test(m[0]), '重量标签应在输入框上方')
  assert.ok(!m[0].includes('placeholder="组"'), '不应再依赖占位符提示')
  assert.ok(/\.q-label \{/.test(src), '应有标签样式')
})
test('K4: 游戏页 0 对比显示「今天还没记录」（不再误判学习占上风）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/GamePage.vue', 'utf8')
  assert.ok(/if \(!playMinutes && !studyMinutes\) return '今天还没记录'/.test(src), '0 vs 0 应显示今天还没记录')
  assert.ok(/return studyMinutes >= playMinutes \? '学习占上风' : '娱乐超标了'/.test(src), '有记录时才显示对比结论')
})
test('K5: 学业页无成绩显示「还没有成绩记录」（不再红字报警）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/StudyPage.vue', 'utf8')
  assert.ok(/if \(!gpa\.value\?\.totalCredits\) return '还没有成绩记录'/.test(src), '无成绩应显示还没有成绩记录')
  assert.ok(/const gapClass = computed\(\(\) => \{[\s\S]*?if \(!gpa\.value\?\.totalCredits\) return ''/.test(src), '无成绩状态应为中性样式（不挂彩色 pill）')
  assert.ok(/class="pill gpa-gap" :class="gapClass"/.test(src), '中性样式应绑定到差距胶囊上')
})
test('K6: 导航分组默认收起（当前所在组自动展开）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/components/AppSidebar.vue', 'utf8')
  assert.ok(!src.includes('Object.keys(groups.value)'), '不应再把全部组设为默认展开')
  assert.ok(/const cur = NAV_ITEMS\.find\(/.test(src), '应按当前路由定位所在组')
  assert.ok(/return cur \? \[cur\.group\] : \[\]/.test(src), '当前组展开、其余默认收起')
})
test('L1: 首页板块开关集中到首页（弹窗+自动保存+立即生效）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/HomePage.vue', 'utf8')
  for (const k of ['wallet', 'fitness', 'diet', 'habits', 'mom', 'pomo', 'game']) {
    assert.ok(new RegExp(`<HomeCardCell v-if="cardOn\\('${k}'\\)" card-key="${k}"`).test(src), `卡片 ${k} 应受开关控制`)
  }
  assert.ok(/<HomeCardCell v-if="cardOn\('agenda'\)" card-key="agenda" wide/.test(src), '日程卡应受开关控制且整行')
  assert.ok(/onOverviewCmd/.test(src) && /cardsOpen\.value = true/.test(src) && /command="cards"/.test(src), '首页应有板块设置入口（收进 ⋯ 菜单）')
  assert.ok(/<el-dialog v-model="cardsOpen" title="首页板块"/.test(src), '设置弹窗应明确为首页板块')
  assert.ok(/v-model="cardVisible\[c\.key\]" @change="toggleCard"/.test(src), '开关按下即保存')
  assert.ok(/st\.save\(\{ homeCards: JSON\.stringify\(map\) \}\)/.test(src), '开关状态持久化到 homeCards')
  assert.ok(/loadHomeCards\(\)/.test(src), '进入首页应加载开关状态')
  const set = fs.readFileSync('web/src/views/SettingsPage.vue', 'utf8')
  assert.ok(!set.includes('首页健身卡'), '设置页外观不应再有健身卡开关（已集中到首页）')
})
test('L2: 设置页开关按下自动保存（用药提醒/大字模式）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/SettingsPage.vue', 'utf8')
  assert.ok(/v-model="f\.medReminderOn" @change="saveSwitch\('medReminderOn'\)"/.test(src), '用药提醒开关应按下自动保存')
  assert.ok(/v-model="f\.bigFont" @change="saveSwitch\('bigFont'\)"/.test(src), '大字模式开关应按下自动保存')
  assert.ok(/async function saveSwitch\(key\) \{[\s\S]*?store\.save\(\{ \[key\]: f\[key\] \}\)/.test(src), '开关只保存自身字段')
  assert.ok(/function onTheme\(v\) \{[\s\S]*?store\.save\(\{ theme: v \}\)/.test(src), '主题切换保持自动保存')
})
test('L3: 设置页每个 tab 保存键只保存本页字段', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/SettingsPage.vue', 'utf8')
  assert.ok(/const TAB_FIELDS = \{/.test(src), '应有按 tab 的字段映射')
  assert.ok(/ai: \['aiBaseUrl', 'aiKey', 'aiModel'\]/.test(src), 'AI tab 字段集（语音密钥已下线）')
  assert.ok(/notify: \['leadMinutes', 'ddlRedHours', 'gameBudgetMinutes', 'medReminderOn'\]/.test(src), '提醒 tab 字段集')
  assert.ok(/async function saveTab\(name\) \{[\s\S]*?for \(const k of TAB_FIELDS\[name\] \|\| \[\]\) \{[\s\S]*?payload\[k\] = f\[k\]/.test(src), '保存键只收集本 tab 字段')
  assert.ok(!/@click="save"/.test(src), '不应再有全量保存按钮')
  for (const t of ['ai', 'term', 'notify', 'me', 'periods']) {
    assert.ok(src.includes(`saveTab('${t}')`), `tab ${t} 应挂独立保存`)
  }
})
test('L4: 校园卡/物品清单空状态隐藏头部添加按钮', async () => {
  const fs = await import('node:fs')
  const card = fs.readFileSync('web/src/views/StuffCardPage.vue', 'utf8')
  assert.ok(/v-if="cardRows\.length"[^>]*@click="openCard\(''\)">记一笔/.test(card), '校园卡头部按钮应随列表为空而隐藏')
  const cardEmpty = card.match(/<EmptyState[\s\S]*?<\/EmptyState>/)
  assert.ok(cardEmpty && cardEmpty[0].includes('记一笔'), '校园卡空状态内置按钮保留')
  const items = fs.readFileSync('web/src/views/StuffItemsPage.vue', 'utf8')
  assert.ok(/v-if="items\.length" type="primary" @click="itemOpen = true">添加物品/.test(items), '物品清单头部按钮应随列表为空而隐藏')
  const itemsEmpty = items.match(/<EmptyState[\s\S]*?<\/EmptyState>/)
  assert.ok(itemsEmpty && itemsEmpty[0].includes('添加物品'), '物品清单空状态内置按钮保留')
})
test('L5: 习惯页空状态添加键居中（头部按钮空时隐藏）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/HabitsPage.vue', 'utf8')
  assert.ok(/v-if="habits\.length" type="primary" @click="openAddHabit"/.test(src), '头部按钮应随列表为空而隐藏')
  const m = src.match(/<EmptyState[\s\S]*?<\/EmptyState>/)
  assert.ok(m && m[0].includes('openAddHabit'), '空状态应内置添加按钮（居中展示）')
  assert.ok(m[0].includes('还没有习惯'), '空状态文案')
})
test('M1: 首页课程倒计时小时制 + 明天第一节', async () => {
  await put('/api/settings', { semesterStart: '' })
  const tomorrow = new Date(Date.now() + 86400000)
  const tw = tomorrow.getDay() === 0 ? 7 : tomorrow.getDay()
  const c = await j(await post('/api/timetable/courses', {
    name: 'M1明天课', color: '#409EFF',
    sections: [{ weekday: tw, startTime: '08:00', endTime: '09:40', weekType: 'all', weekStart: 1, weekEnd: 20 }]
  }))
  assert.ok(c.id, '明天课应创建成功')
  try {
    const n = new Date(); const p = x => String(x).padStart(2, '0')
    const localToday = `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}T12:00:00`
    const r = await j(await fetch(`${base}/api/dashboard?now=${localToday}`))
    assert.ok(!r.courses.next, '今天无课 next 应为空')
    assert.equal(r.courses.tomorrow?.name, 'M1明天课', '应给出明天第一节')
    assert.equal(r.courses.tomorrow?.start_time, '08:00')
  } finally {
    await del(`/api/timetable/courses/${c.id}`)
    await put('/api/settings', { semesterStart: '2027-03-01' })
  }
  const fs = await import('node:fs')
  const comp = fs.readFileSync('web/src/components/AgendaList.vue', 'utf8')
  assert.ok(/class="agenda-time"/.test(comp), '日程行应有固定时间列')
  assert.ok(/\{\{ it\.start \|\| '--:--' \}\}/.test(comp), '时间列应显示 HH:mm')
  assert.ok(/\{\{ it\.title \}\}/.test(comp), '日程行应显示课程/待办标题')
  assert.ok(/v-for="it in items"/.test(comp), '日程按接口返回顺序渲染')
})
test('M2: 习惯自选时间段', async () => {
  const h = await j(await post('/api/todo/habits', { name: 'M2习惯', schedule: [1, 2], start_date: '2026-12-01', end_date: '2027-01-31' }))
  assert.ok(h.id, '习惯应创建成功')
  try {
    let list = await j(await fetch(`${base}/api/todo/habits`))
    let row = list.find(x => x.id === h.id)
    assert.equal(row.start_date, '2026-12-01')
    assert.equal(row.end_date, '2027-01-31')
    await put(`/api/todo/habits/${h.id}`, { start_date: '2026-12-05' })
    list = await j(await fetch(`${base}/api/todo/habits`))
    row = list.find(x => x.id === h.id)
    assert.equal(row.start_date, '2026-12-05')
    assert.equal(row.end_date, '2027-01-31', '未传字段保持不变')
  } finally {
    await del(`/api/todo/habits/${h.id}`)
  }
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/HabitsPage.vue', 'utf8')
  assert.ok(/v-model="habitEditForm\.start_date"/.test(src), '添加弹窗应有开始日期')
  assert.ok(/v-model="habitEditForm\.end_date"/.test(src), '添加弹窗应有结束日期')
  assert.ok(/h\.start_date \|\| '…'/.test(src), '列表应展示时间段')
})
test('M3: 家人自定义添加与数据隔离', async () => {
  await put('/api/settings', { familyMembers: JSON.stringify(['妈妈', '爸爸']) })
  const m = await j(await post('/api/mom/medications?member=爸爸', { name: 'M3爸爸的药', dose: '1mg', times: ['08:00'] }))
  assert.ok(m.id, '爸爸的药应创建成功')
  try {
    const momMeds = await j(await fetch(`${base}/api/mom/medications?member=${encodeURIComponent('妈妈')}`))
    assert.ok(!momMeds.some(x => x.name === 'M3爸爸的药'), '妈妈不应看到爸爸的药')
    const dadMeds = await j(await fetch(`${base}/api/mom/medications?member=${encodeURIComponent('爸爸')}`))
    assert.ok(dadMeds.some(x => x.name === 'M3爸爸的药'), '爸爸应看到自己的药')
    await post('/api/mom/peace?now=2027-01-01T09:00:00', { note: '妈妈很好', member: '妈妈' })
    await post('/api/mom/peace?now=2027-01-01T09:05:00', { note: '爸爸很好', member: '爸爸' })
    const momPeace = await j(await fetch(`${base}/api/mom/peace/today?now=2027-01-01T10:00:00&member=${encodeURIComponent('妈妈')}`))
    const dadPeace = await j(await fetch(`${base}/api/mom/peace/today?now=2027-01-01T10:00:00&member=${encodeURIComponent('爸爸')}`))
    assert.equal(momPeace.note, '妈妈很好')
    assert.equal(dadPeace.note, '爸爸很好')
  } finally {
    await del(`/api/mom/medications/${m.id}`)
  }
  const d = await j(await fetch(`${base}/api/dashboard?now=2027-01-01T10:00:00`))
  assert.equal(d.mom?.member, '妈妈', 'dashboard 首页家人卡应取第一个家人')
  const fs = await import('node:fs')
  assert.ok(fs.existsSync('web/src/views/FamilyPage.vue'), '应有 FamilyPage')
  assert.ok(!fs.readFileSync('web/src/nav-items.js', 'utf8').includes("path: '/mom'"), '导航不应再有静态妈妈项')
  assert.ok(fs.readFileSync('web/src/router.js', 'utf8').includes('/family/:member'), '路由应有 /family/:member')
  const sb = fs.readFileSync('web/src/components/AppSidebar.vue', 'utf8')
  assert.ok(sb.includes('familyMembers'), '侧边栏应动态解析家人')
  const set = fs.readFileSync('web/src/views/SettingsPage.vue', 'utf8')
  assert.ok(set.includes('addMember'), '设置页应有添加家人入口')
  assert.ok(!set.includes('label="妈妈信息"'), '设置页不应再有妈妈信息 tab（入口已并入家人页）')
  assert.ok(/大字模式/.test(set), '设置里仍有大字模式（外观 tab）')
})
test('M4: 日记心情七级与语音移除', async () => {
  const saved = await j(await post('/api/diary', { content: 'M4七级测试', mood: 7, date: '2027-02-01' }))
  assert.ok(saved.ok, 'mood=7 应保存成功')
  const list = await j(await fetch(`${base}/api/diary/list`))
  assert.equal(list.find(x => x.date === '2027-02-01').mood, 7, 'mood 7 应落库')
  const clamped = await post('/api/diary', { content: 'M4超界', mood: 99, date: '2027-02-02' })
  assert.equal(clamped.status, 400, 'mood 超界应拒绝而非钳制')
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/DiaryPage.vue', 'utf8')
  assert.ok(!src.includes('VoiceInput'), '日记页不应再引用语音输入')
  assert.ok(!src.includes('点麦克风'), 'placeholder 不应再提示语音')
  assert.ok(/\['😭', '😢', '😕', '😐', '🙂', '😄', '🤩'\]/.test(src), '心情应升级为七级')
  assert.ok(/min: 1,\s*max: 7,\s*interval: 1/.test(src), '情绪曲线 y 轴刻度应为整数 1-7')
})
test('N1: 导航家人栏常驻并可点击直接添加家人', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/components/AppSidebar.vue', 'utf8')
  assert.ok(/path: '__add-family__', name: '＋ 添加家人'/.test(src), '家人组应有固定添加入口（组常驻）')
  assert.ok(/class="family-add-item" @click="onAddFamily"/.test(src), '添加入口应渲染为导航同款条目')
  assert.ok(/async function onAddFamily\(\)/.test(src), '点击应触发添加家人')
  assert.ok(/ElMessageBox\.prompt/.test(src), '应弹出输入称呼对话框')
  assert.ok(/st\.save\(\{ familyMembers: \[\.\.\.list, n\] \}\)/.test(src), '添加应保存到家人名单（数组形式）')
  const set = fs.readFileSync('web/src/views/SettingsPage.vue', 'utf8')
  assert.ok(set.includes('左侧导航「家人」组里添加'), '设置页提示应同步导航添加方式')
})
test('O1: 课程时间格式与先后校验', async () => {
  const r1 = await post('/api/timetable/courses', { name: 'O1a', sections: [{ weekday: 1, startTime: '25:99', endTime: '26:99' }] })
  assert.equal(r1.status, 400)
  const e1 = await r1.json()
  assert.ok(e1.error.includes('上课时间格式应为 HH:mm'), e1.error)
  const r2 = await post('/api/timetable/courses', { name: 'O1b', sections: [{ weekday: 1, startTime: '08:00', endTime: '07:00' }] })
  assert.equal(r2.status, 400)
  const e2 = await r2.json()
  assert.ok(e2.error.includes('结束时间必须晚于开始时间'), e2.error)
  const r3 = await post('/api/timetable/courses', { name: 'O1c', sections: [{ weekday: 1, startTime: '08:00', endTime: '09:35' }] })
  assert.equal(r3.status, 200, '合法时间应保存成功')
  await del(`/api/timetable/courses/${(await r3.json()).id}`)
})
test('O2: 周次范围与先后校验', async () => {
  const r1 = await post('/api/timetable/courses', { name: 'O2a', sections: [{ weekday: 1, weekStart: 16, weekEnd: 2 }] })
  assert.equal(r1.status, 400)
  const e1 = await r1.json()
  assert.ok(e1.error.includes('开始周 16 晚于结束周 2'), e1.error)
  const r2 = await post('/api/timetable/courses', { name: 'O2b', sections: [{ weekday: 1, weekStart: 1, weekEnd: 16 }] })
  assert.equal(r2.status, 200, '合法周次应保存成功')
  await del(`/api/timetable/courses/${(await r2.json()).id}`)
  const r3 = await post('/api/timetable/courses', { name: 'O2c', sections: [{ weekday: 1, weekStart: 0, weekEnd: 16 }] })
  assert.equal(r3.status, 400)
  const e3 = await r3.json()
  assert.ok(e3.error.includes('1-30'), e3.error)
})
test('O3: weekday 越界报错不静默', async () => {
  const r1 = await post('/api/timetable/courses', { name: 'O3a', sections: [{ weekday: 8 }] })
  assert.equal(r1.status, 400)
  const e1 = await r1.json()
  assert.ok(e1.error.includes('星期必须是 1-7'), e1.error)
  const r2 = await post('/api/timetable/courses', { name: 'O3b', sections: [{ weekday: 0 }] })
  assert.equal(r2.status, 400)
  const r3 = await post('/api/timetable/courses', { name: 'O3c', sections: [{ weekday: 3, startTime: '08:00', endTime: '09:40' }] })
  assert.equal(r3.status, 200)
  const id3 = (await r3.json()).id
  const all = await j(await fetch(`${base}/api/timetable/courses`))
  assert.equal(all.find(x => x.id === id3).weekday, 3)
  await del(`/api/timetable/courses/${id3}`)
  const r4 = await post('/api/timetable/courses', { name: 'O3d', sections: [{}] })
  assert.equal(r4.status, 200, '不传 weekday 应默认保存成功')
  const r4body = await r4.json()
  assert.equal(r4body.sections[0].weekday, 1, '不传 weekday 默认 1')
  await del(`/api/timetable/courses/${r4body.id}`)
})
test('O4: 粘贴解析置信度与警告', async () => {
  const r = await j(await post('/api/timetable/parse-text', {
    text: '体育 周二 下午 操场\n随便写的 没有时间\n高等数学(C) 周三 10:00-11:35 A302 孙老师 1-16周'
  }))
  const items = r.items
  assert.equal(items.length, 3, '三行都应返回（不丢行）')
  const a = items[0]
  assert.equal(a.confidence, 'low')
  assert.ok(a.warnings.some(w => w.includes('未识别到具体时间')), JSON.stringify(a.warnings))
  assert.equal(a.startTime, '14:00', '下午应兜底 14:00')
  assert.equal(a.classroom, '操场', '操场应归教室而非老师')
  assert.equal(a.teacher, '')
  const b = items[1]
  assert.equal(b.raw, '随便写的 没有时间')
  assert.ok(b.warnings.includes('无法解析'))
  const c = items[2]
  assert.equal(c.confidence, 'high')
  assert.equal(c.warnings.length, 0)
  assert.equal(c.weekday, 3)
  assert.equal(c.startTime, '10:00')
  assert.equal(c.endTime, '11:35')
  assert.equal(c.classroom, 'A302')
  assert.equal(c.teacher, '孙老师')
  assert.equal(c.weekStart, 1)
  assert.equal(c.weekEnd, 16)
  assert.equal(r.summary.total, 3)
  assert.equal(r.summary.parsed, 2, '解析出课程草稿的行数（raw 行不计）')
  assert.equal(r.summary.lowConfidence, 2)
})

test('P7: ?now= 时间旅行开关（ALLOW_TIME_TRAVEL）', async () => {
  const { resolveNow } = await import('../server/services/time.js')
  const fake = { query: { now: '2030-01-01T10:00:00' } }
  const saved = process.env.ALLOW_TIME_TRAVEL
  // 未开启 → 忽略伪造时间，用真实时间
  process.env.ALLOW_TIME_TRAVEL = ''
  const real = resolveNow(fake)
  assert.equal(real.getFullYear(), new Date().getFullYear(), '未开启时应使用真实时间')
  // 开启 → 生效
  process.env.ALLOW_TIME_TRAVEL = '1'
  const travel = resolveNow(fake)
  assert.equal(travel.toISOString().slice(0, 4), '2030', '开启后应使用伪造时间')
  process.env.ALLOW_TIME_TRAVEL = saved ?? '1'
  // 服务级：测试环境已开启 → dashboard 接受伪造时间
  const r = await j(await fetch(`${base}/api/dashboard?now=2030-01-01T10:00:00`))
  assert.ok(r.date.startsWith('2030-01-01'), '测试环境下 ?now= 应生效')
  // package.json test script 应注入环境变量
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'))
  assert.ok(pkg.scripts.test.includes('ALLOW_TIME_TRAVEL=1'), 'npm test 应注入 ALLOW_TIME_TRAVEL')
})
test('P5: 习惯打卡补打卡与日期校验', async () => {
  const h = await j(await post('/api/todo/habits', { name: 'P5习惯', schedule: [] }))
  try {
    const p = x => String(x).padStart(2, '0')
    const fmt = d => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
    // 默认打卡今天 → checked true + 实际日期
    const r1 = await j(await post(`/api/todo/habits/${h.id}/check`, {}))
    assert.equal(r1.checked, true)
    assert.equal(r1.date, fmt(new Date()), '默认操作今天')
    // 连按两次同一天 → true 然后 false
    const r2 = await j(await post(`/api/todo/habits/${h.id}/check`, {}))
    assert.equal(r2.checked, false)
    assert.equal(r2.date, fmt(new Date()))
    // 补打卡昨天
    const yd = fmt(new Date(Date.now() - 86400000))
    const r3 = await j(await post(`/api/todo/habits/${h.id}/check`, { date: yd }))
    assert.equal(r3.checked, true)
    assert.equal(r3.date, yd)
    // 格式错误
    const r4 = await post(`/api/todo/habits/${h.id}/check`, { date: '2026/12/01' })
    assert.equal(r4.status, 400)
    const e4 = await r4.json()
    assert.ok(e4.error.includes('日期应为真实存在的日期'), e4.error)
    // 未来日期
    const r5 = await post(`/api/todo/habits/${h.id}/check`, { date: '2030-06-01' })
    assert.equal(r5.status, 400)
    const e5 = await r5.json()
    assert.ok(e5.error.includes('不能给未来日期打卡'), e5.error)
    // 90 天外
    const od = fmt(new Date(Date.now() - 91 * 86400000))
    const r6 = await post(`/api/todo/habits/${h.id}/check`, { date: od })
    assert.equal(r6.status, 400)
    const e6 = await r6.json()
    assert.ok(e6.error.includes('只能补 90 天内的打卡'), e6.error)
    // 边界：正好 90 天前 → 允许
    const ed = fmt(new Date(Date.now() - 90 * 86400000))
    const r7 = await j(await post(`/api/todo/habits/${h.id}/check`, { date: ed }))
    assert.equal(r7.checked, true)
    assert.equal(r7.date, ed)
  } finally {
    await del(`/api/todo/habits/${h.id}`)
  }
})
test('P6: 习惯时间段格式与先后校验', async () => {
  // 先后颠倒 → 400
  const r1 = await post('/api/todo/habits', { name: 'P6a', start_date: '2026-12-31', end_date: '2026-12-01' })
  assert.equal(r1.status, 400)
  const e1 = await r1.json()
  assert.ok(e1.error.includes('开始日期不能晚于结束日期'), e1.error)
  // 合法区间 → 200
  const r2 = await post('/api/todo/habits', { name: 'P6b', start_date: '2026-12-01', end_date: '2026-12-31' })
  assert.equal(r2.status, 200, '合法区间应保存成功')
  const b2 = await r2.json()
  // 都为空 → 长期习惯 → 200
  const r3 = await post('/api/todo/habits', { name: 'P6c', start_date: '', end_date: '' })
  assert.equal(r3.status, 200, '都为空应保存成功（长期习惯）')
  const b3 = await r3.json()
  // PUT 更新为颠倒区间 → 400
  const r4 = await put(`/api/todo/habits/${b3.id}`, { start_date: '2026-12-31', end_date: '2026-12-01' })
  assert.equal(r4.status, 400)
  // PUT 其他字段（时间段为空）→ 200
  const r5 = await put(`/api/todo/habits/${b3.id}`, { name: 'P6c改名' })
  assert.equal(r5.status, 200, '时间段为空时更新其他字段不受影响')
  // 格式错误 → 400
  const r6 = await post('/api/todo/habits', { name: 'P6d', start_date: '2026/12/01' })
  assert.equal(r6.status, 400)
  const e6 = await r6.json()
  assert.ok(e6.error.includes('开始日期应为真实存在的日期'), e6.error)
  await del(`/api/todo/habits/${b2.id}`)
  await del(`/api/todo/habits/${b3.id}`)
})
test('Q2: memberOf 默认取名单首位，空名单报错', async () => {
  await put('/api/settings', { familyMembers: JSON.stringify(['爸爸']) })
  const r1 = await j(await post('/api/mom/peace?now=2027-03-01T09:00:00', { note: '爸爸很好' }))
  assert.equal(r1.date, '2027-03-01')
  const today = await j(await fetch(`${base}/api/mom/peace/today?member=${encodeURIComponent('爸爸')}&now=2027-03-01T09:00:00`))
  assert.equal(today.note, '爸爸很好', '漏传 member 应记到名单首位')
  await put('/api/settings', { familyMembers: '[]' })
  const r2 = await post('/api/mom/peace?now=2027-03-01T09:00:00', { note: '没人' })
  assert.equal(r2.status, 400)
  const e2 = await r2.json()
  assert.ok(e2.error.includes('请先在设置里添加家人'), e2.error)
})

test('Q1: 删除家人（事务清数据+移除名单）与孤儿数据管理', async () => {
  await put('/api/settings', { familyMembers: JSON.stringify(['奶奶', '爷爷']) })
  await post('/api/mom/peace?now=2027-03-01T09:00:00', { note: '奶奶很好', member: '奶奶' })
  await post('/api/mom/metrics', { kind: 'bp_sys', value: 150, member: '奶奶' })
  const med = await j(await post('/api/mom/medications?member=奶奶', { name: '奶奶的药', dose: '1片', times: ['08:00'] }))
  await post('/api/mom/med-logs/take', { med_id: med.id, date: '2027-03-01', time_label: '08:00' })
  // 删除「奶奶」并清数据
  const r = await del('/api/mom/member/' + encodeURIComponent('奶奶'))
  assert.equal(r.status, 200)
  const peace = await j(await fetch(`${base}/api/mom/peace/today?member=${encodeURIComponent('奶奶')}&now=2027-03-01T09:00:00`))
  assert.equal(peace.peace, false, '奶奶的报平安数据应已删除')
  const metrics = await j(await fetch(`${base}/api/mom/metrics?member=${encodeURIComponent('奶奶')}`))
  assert.equal(metrics.length, 0, '奶奶的指标应已删除')
  const meds = await j(await fetch(`${base}/api/mom/medications?member=${encodeURIComponent('奶奶')}`))
  assert.equal(meds.length, 0, '奶奶的药物应已删除')
  // 名单已被接口同步移除
  const s = await j(await fetch(`${base}/api/settings`))
  assert.ok(!s.familyMembers.includes('奶奶'), '名单应不含奶奶')
  assert.ok(s.familyMembers.includes('爷爷'), '爷爷应保留')
  // 方案 B 兜底：爷爷数据保留 → 名单移除 → 孤儿列表可见并可清理
  await post('/api/mom/peace?now=2027-03-01T09:00:00', { note: '爷爷很好', member: '爷爷' })
  await put('/api/settings', { familyMembers: '[]' })
  const orphans = await j(await fetch(`${base}/api/mom/orphan-members`))
  const gp = orphans.find(x => x.member === '爷爷')
  assert.ok(gp && gp.peace >= 1, '孤儿家人应可见（爷爷报平安数据保留）')
  await del('/api/mom/member/' + encodeURIComponent('爷爷'))
  const orphans2 = await j(await fetch(`${base}/api/mom/orphan-members`))
  assert.ok(!orphans2.some(x => x.member === '爷爷'), '孤儿数据删除后不再显示')
  // 前端结构断言
  const fs2 = await import('node:fs')
  const set = fs2.readFileSync('web/src/views/SettingsPage.vue', 'utf8')
  assert.ok(set.includes('delMemberOpen'), '删除家人应有选项弹窗')
  assert.ok(set.includes('/api/mom/member/'), '应调用删除家人接口')
  assert.ok(set.includes('orphan-members'), '设置页应展示孤儿家人')
})
test('Q3: 报平安 triggerKey 含家人名（多人不互相覆盖）', async () => {
  await put('/api/settings', { familyMembers: JSON.stringify(['爸爸', '奶奶']) })
  await post('/api/mom/peace?now=2027-03-01T09:00:00', { note: '爸爸很好', member: '爸爸' })
  await post('/api/mom/peace?now=2027-03-01T09:05:00', { note: '奶奶很好', member: '奶奶' })
  const p = await j(await fetch(`${base}/api/reminders/pending?now=2027-03-01T09:10:00`))
  const peaceRows = p.unacked.filter(u => u.type === 'peace')
  const titles = peaceRows.map(u => u.title)
  assert.ok(titles.some(t => t.includes('爸爸已报平安')), JSON.stringify(titles))
  assert.ok(titles.some(t => t.includes('奶奶已报平安')), JSON.stringify(titles))
  const keys = peaceRows.map(u => u.triggerKey)
  assert.equal(new Set(keys).size, keys.length, 'triggerKey 应每人独立（不互相覆盖）')
})

test('S3: dashboard ongoing/next/remainingToday', async () => {
  await post('/api/timetable/courses', { name: 'S3第一节', color: '#409EFF', sections: [{ weekday: 1, startTime: '08:00', endTime: '09:40', weekType: 'all', weekStart: 1, weekEnd: 20 }] })
  await post('/api/timetable/courses', { name: 'S3第二节', color: '#67C23A', sections: [{ weekday: 1, startTime: '10:00', endTime: '11:40', weekType: 'all', weekStart: 1, weekEnd: 20 }] })
  // 上课中（09:00 在第一节内）→ ongoing=第一节、next=第二节、remainingToday 不含 ongoing
  const d1 = await j(await fetch(`${base}/api/dashboard?now=2027-03-01T09:00:00`))
  assert.equal(d1.courses.ongoing?.name, 'S3第一节')
  assert.equal(d1.courses.ongoing?.minutesLeft, 40, '还剩 40 分钟到结束')
  assert.equal(d1.courses.next?.name, 'S3第二节', '上课中 next 指向后一节')
  assert.equal(d1.courses.remainingToday, 1, 'remainingToday 不含正在上的')
  // 两节课之间（09:50）→ ongoing null、next=第二节
  const d2 = await j(await fetch(`${base}/api/dashboard?now=2027-03-01T09:50:00`))
  assert.equal(d2.courses.ongoing, null)
  assert.equal(d2.courses.next?.name, 'S3第二节')
  assert.equal(d2.courses.remainingToday, 1, '第一节已结束，只剩第二节')
  // 清理
  const all = await j(await fetch(`${base}/api/timetable/courses`))
  for (const c of all.filter(x => x.name.startsWith('S3'))) await del(`/api/timetable/courses/${c.id}`)
})
test('Q5: 无药物时依从率返回 null（不再显示 100%）', async () => {
  const { medCompliance } = await import('../server/services/mom.js')
  const empty = medCompliance([], [], ['2027-03-01'], '2027-03-01')
  assert.equal(empty.total, 0)
  assert.equal(empty.rate, null, '无药物时 rate 应为 null')
  const per = [{ id: 1, times: ['08:00', '12:00', '20:00'] }]
  const logs = [{ med_id: 1, date: '2027-03-01', time_label: '08:00', status: 'taken' }, { med_id: 1, date: '2027-03-01', time_label: '12:00', status: 'taken' }]
  const r = medCompliance(per, logs, ['2027-03-01'], '2027-03-01')
  assert.equal(r.total, 3)
  assert.equal(r.taken, 2)
  assert.equal(r.rate, 67, '2/3 应约 67%')
  await put('/api/settings', { familyMembers: JSON.stringify(['爸爸', '妈妈']) })
  const w = await j(await fetch(`${base}/api/mom/med-logs/week?member=${encodeURIComponent('爸爸')}&now=2027-03-01T10:00:00`))
  assert.equal(w.compliance.rate, null, '接口无药物时 rate 应为 null')
  assert.equal(w.compliance.total, 0)
})
test('Q6: 报平安覆盖后通知标题显示最新备注', async () => {
  await put('/api/settings', { familyMembers: JSON.stringify(['爸爸']) })
  await post('/api/mom/peace?now=2027-03-01T09:00:00', { note: '测试1', member: '爸爸' })
  await post('/api/mom/peace?now=2027-03-01T09:10:00', { note: '测试2', member: '爸爸' })
  const p = await j(await fetch(`${base}/api/reminders/pending?now=2027-03-01T09:20:00`))
  // unacked 是全局累计列表，按本测试的 triggerKey 精确过滤（同一人同一天一条）
  const mine = p.unacked.filter(u => u.triggerKey === 'peace-爸爸-2027-03-01')
  assert.equal(mine.length, 1, '同一人同一天应只有一条通知')
  assert.ok(mine[0].title.includes('测试2'), `标题应显示最新备注：${mine[0].title}`)
})
test('Q4: dashboard family 数组（每家人一条）', async () => {
  // 用独立日期 2027-03-05，避免其他测试在同日留下的报平安记录造成数据污染
  await put('/api/settings', { familyMembers: JSON.stringify(['爸爸', '奶奶']) })
  await post('/api/mom/peace?now=2027-03-05T09:00:00', { note: '爸爸很好', member: '爸爸' })
  await post('/api/mom/metrics', { kind: 'bp_sys', value: 135, member: '奶奶', date: '2027-03-05' })
  await post('/api/mom/metrics', { kind: 'bp_dia', value: 85, member: '奶奶', date: '2027-03-05' })
  const d = await j(await fetch(`${base}/api/dashboard?now=2027-03-05T10:00:00`))
  assert.equal(d.mom.family.length, 2, '每个家人一条')
  const dad = d.mom.family.find(x => x.member === '爸爸')
  const nai = d.mom.family.find(x => x.member === '奶奶')
  assert.equal(dad.peace, true)
  assert.equal(nai.peace, false)
  assert.equal(nai.metricsRecorded, true)
  assert.equal(nai.latestBp, '135/85', '应带最新血压')
  assert.equal(d.mom.member, '爸爸', 'mom 字段兼容 = family[0]')
  const fs2 = await import('node:fs')
  const src = fs2.readFileSync('web/src/views/HomePage.vue', 'utf8')
  assert.ok(/v-if="\(d\.mom\?\.family\?\.length \|\| 0\) > 1"[\s\S]*?v-for="f in d\.mom\.family"[\s\S]*?family-line/.test(src), '首页家人卡应支持多家人分块')
})
test('R1: 番茄钟时长校验 1-180（不传默认 25）', async () => {
  const r1 = await post('/api/todo/pomodoros', { minutes: -30 })
  assert.equal(r1.status, 400)
  const e1 = await r1.json()
  assert.ok(e1.error.includes('番茄钟时长应在 1-180 分钟之间'), e1.error)
  const r2 = await post('/api/todo/pomodoros', { minutes: 9999 })
  assert.equal(r2.status, 400)
  const r3 = await post('/api/todo/pomodoros', { minutes: 0 })
  assert.equal(r3.status, 400)
  const r4 = await post('/api/todo/pomodoros', { minutes: 25 })
  assert.equal(r4.status, 200, '合法时长应保存成功')
  // 不传 → 默认 25
  const r5 = await j(await post('/api/todo/pomodoros', {}))
  assert.ok(r5.ok)
  const t = await j(await fetch(`${base}/api/todo/pomodoros/today`))
  assert.equal(t.records[0].minutes, 25, '不传时应默认 25')
})
test('R2: 成绩分数与学分范围校验', async () => {
  const r1 = await post('/api/study/grades', { course: 'R2高数', credit: 4, score: 120 })
  assert.equal(r1.status, 400)
  const e1 = await r1.json()
  assert.ok(e1.error.includes('分数应在 0-100 之间'), e1.error)
  const r2 = await post('/api/study/grades', { course: 'R2高数', credit: 4, score: -1 })
  assert.equal(r2.status, 400)
  const r3 = await post('/api/study/grades', { course: 'R2体育', credit: 1, score: 0 })
  assert.equal(r3.status, 200, '0 分（挂科）也应保存成功')
  const b3 = await r3.json()
  const r4 = await post('/api/study/grades', { course: 'R2英语', credit: 2, score: 95.5 })
  assert.equal(r4.status, 200, '小数分数应保存成功')
  const b4 = await r4.json()
  const r5 = await post('/api/study/grades', { course: 'R2超标', credit: 25, score: 90 })
  assert.equal(r5.status, 400)
  const e5 = await r5.json()
  assert.ok(e5.error.includes('学分应在 0-20 之间'), e5.error)
  await del(`/api/study/grades/${b3.id}`)
  await del(`/api/study/grades/${b4.id}`)
})
test('R3: 饮食热量与蛋白质范围校验', async () => {
  const r1 = await post('/api/diet/entries', { meal: 'breakfast', name: 'R3油条', calories: -800 })
  assert.equal(r1.status, 400)
  const e1 = await r1.json()
  assert.ok(e1.error.includes('热量应在 0-5000 kcal 之间'), e1.error)
  const r2 = await post('/api/diet/entries', { meal: 'breakfast', name: 'R3大餐', calories: 12000 })
  assert.equal(r2.status, 400)
  const r3 = await post('/api/diet/entries', { meal: 'breakfast', name: 'R3鸡蛋', calories: 350, protein: 12.5 })
  assert.equal(r3.status, 200, '合法值（含小数）应保存成功')
  const b3 = await r3.json()
  const r4 = await post('/api/diet/entries', { meal: 'breakfast', name: 'R3蛋白粉', calories: 100, protein: 999 })
  assert.equal(r4.status, 400)
  const e4 = await r4.json()
  assert.ok(e4.error.includes('蛋白质应在 0-500 g 之间'), e4.error)
  await del(`/api/diet/entries/${b3.id}`)
})
test('R4: 日记心情拒绝式校验与内容长度上限', async () => {
  const r1 = await post('/api/diary', { content: 'R4测试', mood: 9, date: '2027-03-10' })
  assert.equal(r1.status, 400)
  const e1 = await r1.json()
  assert.ok(e1.error.includes('心情只能是 1-7'), e1.error)
  const r2 = await post('/api/diary', { content: 'R4测试', mood: 0, date: '2027-03-10' })
  assert.equal(r2.status, 400)
  const r3 = await post('/api/diary', { content: 'R4七级', mood: 7, date: '2027-03-10' })
  assert.equal(r3.status, 200, 'mood 7 应保存成功')
  const r4 = await post('/api/diary', { content: '', mood: 4, date: '2027-03-11' })
  assert.equal(r4.status, 200, '空日记允许保存')
  const long = 'x'.repeat(5001)
  const r5 = await post('/api/diary', { content: long, mood: 4, date: '2027-03-12' })
  assert.equal(r5.status, 400)
  const e5 = await r5.json()
  assert.ok(e5.error.includes('5000 字'), e5.error)
  const r6 = await j(await post('/api/diary', { content: 'R4默认心情', date: '2027-03-13' }))
  assert.equal(r6.ok, true)
  const list = await j(await fetch(`${base}/api/diary/list`))
  assert.equal(list.find(x => x.date === '2027-03-13').mood, 4, '不传 mood 默认 4')
})

test('R6: 待办防重复提交（client_id 幂等）', async () => {
  const cid = 'r6-uuid-123'
  const r1 = await j(await post('/api/todo/todos', { title: 'R6待办', client_id: cid }))
  assert.ok(r1.id > 0)
  assert.equal(r1.duplicated, undefined)
  const r2 = await j(await post('/api/todo/todos', { title: 'R6待办', client_id: cid }))
  assert.equal(r2.duplicated, true)
  assert.equal(r2.id, r1.id, '第二次返回同一条记录')
  const list = await j(await fetch(`${base}/api/todo/todos`))
  assert.equal(list.filter(x => x.title === 'R6待办').length, 1, '只产生一条记录')
  // 无 client_id → 正常新增
  const r3 = await j(await post('/api/todo/todos', { title: 'R6无幂等' }))
  assert.equal(r3.duplicated, undefined)
  await del(`/api/todo/todos/${r1.id}`)
  await del(`/api/todo/todos/${r3.id}`)
  // 前端结构断言：语音仅原生，不再有服务端录音回落
  const fs2 = await import('node:fs')
  const src = fs2.readFileSync('web/src/components/VoiceInput.vue', 'utf8')
  assert.ok(!src.includes('MediaRecorder'), '不应再有服务端录音')
  assert.ok(!src.includes('/api/ai/asr'), '不应再调用 ASR 接口')
  assert.ok(src.includes('SpeechRecognition'), '应只保留浏览器原生识别')
})

test('S4: 校园卡余额链式计算与手动修正', async () => {
  await j(await post('/api/stuff/card', { amount: 100, kind: 'recharge', balance: 100, date: '2027-03-01', note: '初始' }))
  await post('/api/stuff/card', { amount: 50, kind: 'recharge', date: '2027-03-02' })
  await post('/api/stuff/card', { amount: 20, kind: 'consume', date: '2027-03-03' })
  const rows = await j(await fetch(`${base}/api/stuff/card`))
  const sorted = rows.slice().sort((a, b) => a.date.localeCompare(b.date))
  assert.equal(sorted[0].balance, 100, '首笔手填初始 100')
  assert.equal(sorted[1].balance, 150, '充值 50 → 150')
  assert.equal(sorted[2].balance, 130, '消费 20 → 130')
  // 手动修正：最新一笔手填 200 → 以手填为准并带标记
  await post('/api/stuff/card', { amount: 5, kind: 'consume', balance: 200, date: '2027-03-04' })
  const rows2 = await j(await fetch(`${base}/api/stuff/card`))
  const last = rows2.find(x => x.date === '2027-03-04')
  assert.equal(last.balance, 200, '手填以手填为准')
  assert.equal(last.manual, 1, '带手动修正标记')
  await del(`/api/stuff/card/${last.id}`)
})
test('R5: settings 白名单与关键字段校验', async () => {
  const r1 = await put('/api/settings', { gpaScale: '9.9' })
  assert.equal(r1.status, 400)
  const e1 = await r1.json()
  assert.ok(e1.error.includes('gpaScale') && e1.error.includes('4.0 或 5.0'), e1.error)
  const r2 = await put('/api/settings', { ddlRedHours: -5 })
  assert.equal(r2.status, 400)
  const e2 = await r2.json()
  assert.ok(e2.error.includes('ddlRedHours') && e2.error.includes('1-168'), e2.error)
  const r3 = await put('/api/settings', { heightCm: 99999 })
  assert.equal(r3.status, 400)
  const r4 = await put('/api/settings', { theme: 'light' })
  assert.equal(r4.status, 200)
  const r5 = await put('/api/settings', { 未知字段: 'x' })
  assert.equal(r5.status, 200)
  const s = await j(await fetch(`${base}/api/settings`))
  assert.ok(!('未知字段' in s), '白名单外字段不应写入')
  const r6 = await put('/api/settings', { familyMembers: '不是JSON' })
  assert.equal(r6.status, 400)
  const r7 = await put('/api/settings', { periods: '不是JSON' })
  assert.equal(r7.status, 400)
  // 恢复默认（避免污染后续测试）
  await put('/api/settings', { theme: 'dark', gpaScale: '4.0', ddlRedHours: 24, heightCm: 170 })
})

test('V3: familyMembers 双重编码迁移修正', async () => {
  const { fixFamilyMembersDoubleEncoding } = await import('../server/db/index.js')
  const Database = (await import('better-sqlite3')).default
  const mem = new Database(':memory:')
  mem.exec('CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT)')
  mem.prepare("INSERT INTO settings(key, value) VALUES('familyMembers', ?)").run('"[\\"爸爸\\"]"')
  const before = mem.prepare("SELECT value FROM settings WHERE key = 'familyMembers'").get()
  assert.equal(JSON.parse(before.value), '["爸爸"]', '构造双重编码老数据')
  fixFamilyMembersDoubleEncoding(mem)
  const after = mem.prepare("SELECT value FROM settings WHERE key = 'familyMembers'").get()
  assert.deepEqual(JSON.parse(after.value), ['爸爸'], '双重编码应修正为单层数组')
  mem.close()
})
test('S1: 语音转写密钥与 ASR 接口已下线', async () => {
  const fs2 = await import('node:fs')
  const ai = fs2.readFileSync('server/routes/ai.js', 'utf8')
  assert.ok(!/router\.post\('\/asr'/.test(ai), '后端不应再有 /api/ai/asr 路由')
  assert.ok(!/asrKey/.test(ai), '后端不应再引用 asrKey')
  const set = fs2.readFileSync('server/routes/settings.js', 'utf8')
  assert.ok(!/asrKey/.test(set), '设置白名单不应再有 asrKey')
  const vi = fs2.readFileSync('web/src/components/VoiceInput.vue', 'utf8')
  assert.ok(vi.includes('SpeechRecognition'), '前端只保留原生识别')
  assert.ok(!vi.includes('asrKey'), '前端不应再读 asrKey')
})
test('S2: 情绪曲线 y 轴标签渲染配置', async () => {
  const fs2 = await import('node:fs')
  const src = fs2.readFileSync('web/src/views/DiaryPage.vue', 'utf8')
  assert.ok(/axisLabel: \{ fontSize: 16, width: 42, overflow: 'truncate', margin: 8, formatter: v => moods\[Math\.round\(v\) - 1\]/.test(src), 'y 轴标签应加大字号与宽度防裁剪（刻度四舍五入）')
  assert.ok(/grid: \{ left: 64/.test(src), 'grid 左侧应预留标签空间')
  assert.ok(/formatter: v => moods\[Math\.round\(v\) - 1\] \|\| ''/.test(src), 'emoji 标签映射保留（非整数刻度也能命中）')
  assert.ok(/min: 1, max: 7, interval: 1/.test(src), '刻度应落在整数 1-7（根因修复：0.5 起步刻度导致 moods[v-1] 全 undefined）')
})

test('U2: 物品清单前端分类（表格列+表单输入）', async () => {
  const fs2 = await import('node:fs')
  const src = fs2.readFileSync('web/src/views/StuffItemsPage.vue', 'utf8')
  assert.ok(src.includes('label="分类"'), '表格应有分类列')
  assert.ok(src.includes("row.category || '—'"), '空分类应显示 —')
  assert.ok(src.includes('allow-create'), '分类应支持自定义输入')
  assert.ok(src.includes('itemForm.category'), '表单应绑定分类')
  assert.ok(src.includes("'日用品'"), '应含预设分类选项')
  // 端到端：分类空字符串保存不报错
  const r = await j(await post('/api/stuff/items', { name: 'U2无分类物品', category: '' }))
  assert.ok(r.id > 0, '空分类应保存成功（存空字符串）')
  const list = await j(await fetch(`${base}/api/stuff/items`))
  const item = list.find(x => x.id === r.id)
  assert.equal(item.category, '', '空分类应存空字符串')
  await del(`/api/stuff/items/${r.id}`)
})
test('S5: 物品清单 category 字段落库', async () => {
  const r = await j(await post('/api/stuff/items', { name: 'S5雨伞', category: '日用品', location: '宿舍' }))
  assert.ok(r.id > 0)
  const list = await j(await fetch(`${base}/api/stuff/items`))
  const item = list.find(x => x.id === r.id)
  assert.equal(item.category, '日用品', 'category 应保存并可读回')
  await del(`/api/stuff/items/${r.id}`)
})
test('T1: 健康指标上下限告警（4 指标各 3 样本）', async () => {
  const { isAbnormal } = await import('../server/services/mom.js')
  const cases = [
    ['bp_sys', 80, true], ['bp_sys', 120, false], ['bp_sys', 150, true],
    ['bp_dia', 50, true], ['bp_dia', 75, false], ['bp_dia', 100, true],
    ['sugar', 3.0, true], ['sugar', 6.8, false], ['sugar', 9.5, true],
    ['heart', 55, true], ['heart', 75, false], ['heart', 110, true]
  ]
  for (const [kind, value, expected] of cases) {
    assert.equal(isAbnormal(kind, value), expected, `${kind}=${value} 应为 ${expected}`)
  }
})
test('V3: 家人名单双格式读写与验收链路', async () => {
  // 1. 双格式都能读
  await put('/api/settings', { familyMembers: ['爸爸', '奶奶'] })
  let d = await j(await fetch(`${base}/api/dashboard?now=2027-03-01T09:00:00`))
  assert.deepEqual(d.mom.family.map(x => x.member), ['爸爸', '奶奶'], '数组格式写入应可读')
  await put('/api/settings', { familyMembers: '["爸爸","奶奶"]' })
  d = await j(await fetch(`${base}/api/dashboard?now=2027-03-01T09:00:00`))
  assert.deepEqual(d.mom.family.map(x => x.member), ['爸爸', '奶奶'], '字符串格式写入应可读')
  // 2. 写操作默认取首位
  const pr = await j(await post('/api/mom/peace?now=2027-03-01T09:00:00', { note: 'x' }))
  assert.equal(pr.date, '2027-03-01')
  const pt = await j(await fetch(`${base}/api/mom/peace/today?now=2027-03-01T09:10:00`))
  assert.equal(pt.peace, true, '名单首位的报平安应可读回')
  // 3. 删一个不误伤
  const dr = await del('/api/mom/member/' + encodeURIComponent('奶奶'))
  assert.equal(dr.status, 200)
  const s = await j(await fetch(`${base}/api/settings`))
  assert.deepEqual(s.familyMembers, ['爸爸'], '删一个不误伤（剩爸爸）')
  // 4. 空名单才拦
  await put('/api/settings', { familyMembers: [] })
  const pr2 = await post('/api/mom/peace?now=2027-03-01T09:00:00', { note: 'x' })
  assert.equal(pr2.status, 400)
  const e = await pr2.json()
  assert.ok(e.error.includes('请先在设置里添加家人'), e.error)
})
test('W1: 证件卡片三分支展示（无 null 字样）', async () => {
  const p = n => String(n).padStart(2, '0')
  const fmt = d => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  const future = fmt(new Date(Date.now() + 30 * 86400000))
  const past = fmt(new Date(Date.now() - 3 * 86400000))
  const r1 = await j(await post('/api/stuff/documents', { kind: 'cert', name: 'W1CET4' }))
  const r2 = await j(await post('/api/stuff/documents', { kind: 'id', name: 'W1学生证', expire_date: future }))
  const r3 = await j(await post('/api/stuff/documents', { kind: 'id', name: 'W1旧证', expire_date: past }))
  const rows = await j(await fetch(`${base}/api/stuff/documents`))
  const c1 = rows.find(x => x.id === r1.id)
  const c2 = rows.find(x => x.id === r2.id)
  const c3 = rows.find(x => x.id === r3.id)
  assert.equal(c1.daysUntil, null, '无有效期 daysUntil 应为 null')
  assert.equal(c1.expired, false)
  assert.ok(c2.daysUntil > 0 && c2.daysUntil <= 31, '未过期剩余天数为正')
  assert.equal(c2.expired, false)
  assert.equal(c3.expired, true, '已过期标记')
  assert.ok(c3.daysUntil < 0, '过期天数为负')
  // 前端三分支结构断言
  const fs2 = await import('node:fs')
  const src = fs2.readFileSync('web/src/views/StuffDocsPage.vue', 'utf8')
  const docDays = src.match(/<div class="stat-num doc-days"[\s\S]*?<\/div>/)
  assert.ok(docDays, '证件卡应有剩余天数区域')
  assert.ok(/d\.expire_date \? Math\.abs\(d\.daysUntil\) : '∞'/.test(docDays[0]), '无有效期分支显示 ∞')
  assert.ok(/d\.expired \? '天前已过期' : '天后到期'/.test(docDays[0]), '已过期分支（abs 正数）与未过期分支')
  assert.ok(/长期有效/.test(docDays[0]), '无有效期分支文案')
  assert.ok(!/null/.test(docDays[0]), '不应出现 null 拼接')
  await del(`/api/stuff/documents/${r1.id}`)
  await del(`/api/stuff/documents/${r2.id}`)
  await del(`/api/stuff/documents/${r3.id}`)
})
test('W2: 待办右侧人话时间（今天/明天/MM-DD + 悬停完整）', async () => {
  const fs2 = await import('node:fs')
  const src = fs2.readFileSync('web/src/views/TodosPage.vue', 'utf8')
  assert.ok(src.includes(':title="t.due_at"'), '悬停应显示完整时间')
  assert.ok(src.includes('humanDue(t.due_at)'), '右侧应显示人话格式')
  assert.ok(/今天 \$\{t \|\| ''\}`\.trim\(\)/.test(src), '今天分支')
  assert.ok(/明天 \$\{t \|\| ''\}`\.trim\(\)/.test(src), '明天分支')
  assert.ok(src.includes('d.slice(5)'), '远期显示 MM-DD')
  assert.ok(src.includes('dt.getFullYear()'), '应使用本地时区（避免 toISOString UTC 错位）')
})

test('X1: 番茄钟 clockMode 三态与恢复暂停', async () => {
  const fs2 = await import('node:fs')
  const src = fs2.readFileSync('web/src/views/FocusPage.vue', 'utf8')
  assert.ok(/已暂停' : `准备/.test(src), '未开始/暂停态文案')
  assert.ok(/`准备\$\{mode\.value === 'focus' \? '专注' : '休息'\}`/.test(src), '准备态含 mode')
  assert.ok(src.includes("return mode.value === 'focus' ? '专注中' : '休息中'"), '进行中态文案')
  assert.ok(/\{\{ clockMode \}\}/.test(src), '圆环应引用 clockMode')
  assert.ok(!/\{\{ mode === 'focus' \? '专注中' : '休息中' \}\}/.test(src), '不应保留旧的内联三元')
  assert.ok(/running\.value = false\s*\n\s*ElMessage\.info/.test(src), '恢复后应为已暂停（不自动续跑）')
})


test('X2: 开发备注不外漏（二期提供已删）', async () => {
  const fs2 = await import('node:fs')
  const src = fs2.readFileSync('web/src/views/FamilyPage.vue', 'utf8')
  assert.ok(src.includes('拍照存档，随时翻看'), '应为已实现功能描述')
  assert.ok(!src.includes('二期'), '不应出现二期备注')
  // 全项目 web/src 模板中不出现「二期」（排除 // 注释行）
  const path = await import('node:path')
  const root = path.resolve('web/src')
  const walk = dir => fs2.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const full = path.join(dir, e.name)
    return e.isDirectory() ? walk(full) : /\.(vue|js)$/.test(e.name) ? [full] : []
  })
  const offenders = walk(root).flatMap(f => {
    const lines = fs2.readFileSync(f, 'utf8').split(/\r?\n/)
    return lines.map((line, i) => ({ f, i: i + 1, line })).filter(x => /二期/.test(x.line) && !/\/\//.test(x.line))
  })
  assert.equal(offenders.length, 0, 'web/src 模板不应残留二期备注：' + JSON.stringify(offenders.slice(0, 3)))
})

test('X3: 语音只走浏览器原生（不支持则隐藏按钮）', async () => {
  const fs2 = await import('node:fs')
  const fam = fs2.readFileSync('web/src/views/FamilyPage.vue', 'utf8')
  assert.ok(!fam.includes('asrConfigured'), '家人页不应再按密钥配置条件渲染')
  assert.ok((fam.match(/<VoiceInput/g) || []).length >= 3, '三个麦克风仍挂载')
  const set = fs2.readFileSync('web/src/views/SettingsPage.vue', 'utf8')
  assert.ok(!set.includes('语音转写 Key'), '设置页不应再有语音转写 Key 输入项')
  const vi = fs2.readFileSync('web/src/components/VoiceInput.vue', 'utf8')
  assert.ok(/v-if="supported"/.test(vi), '不支持的浏览器应隐藏按钮')
  assert.ok(!vi.includes('MediaRecorder'), '不应再有录音回落')
})
test('W3: dashboard list 排除正在上的课', async () => {
  const p = n => String(n).padStart(2, '0')
  const d = new Date()
  const today = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  const weekday = d.getDay() === 0 ? 7 : d.getDay()
  await put('/api/settings', { semesterStart: '' })
  await post('/api/timetable/courses', { name: 'W3高数', color: '#409EFF', sections: [{ weekday, startTime: '15:15', endTime: '16:00', weekType: 'all', weekStart: 1, weekEnd: 20 }] })
  // 上课中（15:30 在 15:15-16:00 内）→ ongoing 有值，list 不含该节
  const mid = await j(await fetch(`${base}/api/dashboard?now=${today}T15:30:00`))
  assert.equal(mid.courses.ongoing?.name, 'W3高数', '上课中 ongoing 有值')
  const key = mid.courses.ongoing?._key
  assert.ok(key, 'ongoing 应带 _key')
  assert.ok(!mid.courses.list.some(c => c._key === key), 'list 应排除正在上的那节')
  assert.equal(mid.courses.remainingToday, 0, 'remainingToday 不含正在上的')
  // 课已结束（20:00）→ ongoing 为 null，list 保留当天全部课程
  const late = await j(await fetch(`${base}/api/dashboard?now=${today}T20:00:00`))
  assert.equal(late.courses.ongoing, null, '课已结束 ongoing 为 null')
  assert.equal(late.courses.list.length, 1, '无课时段 list 保留当天全部课程')
  const all = await j(await fetch(`${base}/api/timetable/courses`))
  for (const c of all.filter(x => x.name === 'W3高数')) await del(`/api/timetable/courses/${c.id}`)
})
test('Y1: settings 密钥脱敏与掩码防护', async () => {
  const realKey = 'sk-ws-H.XDDXRLH.fAu7.MEYCIQDkzGq-lj7ydYfkVSTKpt-UQsAE5nKbWIxmSbIquiCjSwIhAI2nR9ZcLkj6sWhJuGUc7RJEYa9qfeO-yxy36-La7Or5'
  const expectAi = realKey.slice(0, 6) + '****' + realKey.slice(-4)
  await put('/api/settings', { aiKey: realKey })
  // GET 脱敏
  const s = await j(await fetch(`${base}/api/settings`))
  assert.equal(s.aiKey, expectAi, 'aiKey 应显示前6后4掩码')
  assert.ok(!JSON.stringify(s).includes(realKey), 'GET 不应含完整 key')
  // PUT 掩码 → 库不变
  await put('/api/settings', { aiKey: expectAi })
  const s2 = await j(await fetch(`${base}/api/settings`))
  assert.equal(s2.aiKey, expectAi, 'PUT 掩码后库仍显示掩码（说明库值未变）')
  // ai/test 用库真 key（mock 上游验证 Authorization）
  const http = (await import('node:http')).default
  let lastAuth = ''
  const mock = http.createServer((req, res) => {
    let b = ''
    req.on('data', c => b += c)
    req.on('end', () => { lastAuth = req.headers.authorization || ''; res.end(JSON.stringify({ choices: [{ message: { content: '成功' } }] })) })
  })
  await new Promise(resolve => mock.listen(0, resolve))
  const mockUrl = `http://127.0.0.1:${mock.address().port}`
  await put('/api/settings', { aiBaseUrl: mockUrl })
  const t = await post('/api/ai/test', { aiBaseUrl: mockUrl })
  assert.equal(t.status, 200)
  const tb = await t.json()
  assert.equal(tb.ok, true, '测试连接应成功（mock）')
  assert.ok(lastAuth === `Bearer ${realKey}`, 'AI 调用应使用库中真 key（非掩码）')
  mock.close()
  // 清理
  await put('/api/settings', { aiBaseUrl: 'https://open.bigmodel.cn/api/paas/v4', aiKey: '', asrKey: '' })
})
test('Y2: 移动端响应式（抽屉侧栏/单列九宫格/表格横滚/日期完整）', async () => {
  const fs = await import('node:fs')
  const app = fs.readFileSync('web/src/App.vue', 'utf8')
  assert.ok(/@media \(max-width: 767px\)/.test(app), 'App.vue 应有手机断点')
  assert.ok(/drawerOpen/.test(app), '应有抽屉开合状态')
  assert.ok(/side-mask/.test(app), '应有抽屉遮罩')
  assert.ok(/hamburger/.test(app), '应有汉堡按钮')
  assert.ok(/translateX\(-100%\)/.test(app), '侧栏默认应移出屏幕')
  assert.ok(/drawerOpen\.value = false/.test(app), '路由跳转应自动收起抽屉')
  const list = fs.readFileSync('web/src/components/DataList.vue', 'utf8')
  assert.ok(/<el-table v-if="!isMobile"/.test(list), '桌面端才渲染表格')
  assert.ok(/v-else class="card-list"/.test(list), '手机端应改为卡片流')
  assert.ok(/<slot name="card"/.test(list), '卡片流应提供 #card 插槽')
  const stuff = fs.readFileSync('web/src/views/StuffItemsPage.vue', 'utf8')
  assert.ok(/<template #card/.test(stuff), '列表页应提供手机端卡片内容（不再横向滚动表格）')
  assert.ok(!/el-table__inner-wrapper/.test(app), 'App.vue 不应再有表格横向滚动 hack')
  const home = fs.readFileSync('web/src/views/HomePage.vue', 'utf8')
  const media = home.match(/@media \(max-width: 767px\) \{[\s\S]*\}/)
  assert.ok(media, 'HomePage 应有手机断点')
  assert.ok(/\.overview__icon \{ width: 44px/.test(media[0]) && /\.overview__date \{ font-size: var\(--fs-16\)/.test(media[0]), '顶部压成两行：日期收紧、工具按钮触控 44')
  assert.ok(/@media \(max-width: 767px\) \{[\s\S]*?\.home-grid \{ grid-template-columns: 1fr; gap: var\(--s-3\); \}/.test(home), '手机端九宫格应单列（767 断点，768 归平板两列）')
  assert.ok(!/style="width: 260px"/.test(home), '心情输入不应固定 260px（防溢出）')

})
test('Z2: 财务页分类卡响应式栅格 + 按钮移入总览卡', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/FinancePage.vue', 'utf8')
  assert.ok(/<el-row class="cat-row" :gutter="12">/.test(src), '分类卡应独立成 el-row')
  assert.ok(/:xs="12" :sm="8" :md="4"/.test(src), '分类卡应为响应式栅格（2/3/6 列）')
  assert.ok(/<el-col v-for="c in budget\?\.categories[\s\S]*?class="cat-card"/.test(src), 'cat-card 应在 el-col 内')
  const header = src.match(/<PageHeader[\s\S]*?<\/PageHeader>/)
  assert.ok(header && header[0].includes('记一笔') && header[0].includes('设置预算'), '两个按钮应收入 PageHeader 操作区')
  assert.ok(!/add-btn/.test(src), '旧混排按钮类 add-btn 应删除')
})
test('Z3: 习惯页 7 点图例（星期缩写/今天描边/title 提示）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/HabitsPage.vue', 'utf8')
  assert.ok(/class="day__label">\{\{ c\.label \}\}<\/span>/.test(src), '每个点应有星期缩写标签')
  assert.ok(/:class="\{ 'is-on': c\.checked, 'is-today': c\.today \}"/.test(src), '点应支持今天描边状态类')
  assert.ok(/:aria-label="`\$\{c\.label\} \$\{c\.checked \? '已打卡' : '未打卡'\}`"/.test(src), '点应有「X 已/未打卡」无障碍提示')
  assert.ok(/:title="c\.today \? '点击切换今日打卡' : '只能打卡今天'"/.test(src), '点应有可点/只读提示')
  assert.ok(/\.day__label \{ font-size: var\(--fs-11\); color: var\(--text-3\)/.test(src), '标签应 11px 灰色')
  assert.ok(/\.day__dot\.is-today \{ box-shadow: 0 0 0 2px/.test(src), '今天的点应有描边样式')
  assert.ok(/today: i === 0/.test(src), 'last7 应标记末项（今天）')
  assert.ok(!/out\.push\(dates\.has\(/.test(src), 'last7 不应再返回裸布尔数组')
})
test('Z4: 学业页目标 GPA 标签在输入框左侧（tooltip + aria-label）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/StudyPage.vue', 'utf8')
  const ctrl = src.match(/<div class="gpa-ctrl">[\s\S]*?<\/div>\s*<\/div>/)
  assert.ok(ctrl, 'gpa-ctrl 区域应存在')
  assert.ok(ctrl && ctrl[0].includes('gpa-ctrl-label'), '应有目标 GPA 标签')
  assert.ok(ctrl && /gpa-ctrl-label[\s\S]*el-input-number/.test(ctrl[0]), '标签应位于输入框左侧（先标签后输入）')
  assert.ok(ctrl && ctrl[0].includes('el-tooltip') && ctrl[0].includes('你希望达到的 GPA，用于计算差距'), '应有悬停提示')
  assert.ok(ctrl && ctrl[0].includes('aria-label="目标 GPA"'), '输入框应有无障碍标签')
  assert.ok(!/<span class="tip">目标线<\/span>/.test(src), '右侧孤立「目标线」应删除')

})
test('V4: 日期字段全线校验（真实性+格式，中间件统一收口）', async () => {
  const v = await import('../server/services/validate.js')
  assert.equal(v.isRealDate('2026-11-31'), false, '2026-11-31 会静默进位，必须拒绝')
  assert.equal(v.isRealDate('2024-02-29'), true, '闰年 2-29 通过')
  assert.equal(v.isRealDate('2026-02-29'), false, '2026 非闰年应拒绝')
  assert.equal(v.isRealDate('2026-12-05'), true)
  assert.equal(v.isRealDate('abc'), false)
  assert.equal(v.isRealDateTime('2026-02-30 25:99'), false)
  assert.equal(v.isRealDateTime('2026-12-05 20:00'), true)
  // 端到端：坏日期 400 且带字段中文名
  const r1 = await post('/api/diary', { date: 'abc', mood: 3, content: 'x' })
  assert.equal(r1.status, 400)
  const b1 = await r1.json()
  assert.ok(b1.error.includes('日期应为真实存在的日期'), b1.error)
  const r2 = await post('/api/diary', { date: '2026-13-45', mood: 3 })
  assert.equal(r2.status, 400)
  const r3 = await post('/api/diary', { date: '2026-11-31', mood: 3 })
  assert.equal(r3.status, 400, '2026-11-31 静默进位必须拒绝')
  const r4 = await post('/api/todo/todos', { title: 'V4坏日期', due_at: '2026-02-30 25:99' })
  assert.equal(r4.status, 400)
  const b4 = await r4.json()
  assert.ok(b4.error.includes('截止时间'), b4.error)
  const r5 = await post('/api/finance/expenses', { amount: 10, category: '吃饭', date: '2026-77-88' })
  assert.equal(r5.status, 400)
  // 好日期 → 200（需清理），不传日期 → 200（空值跳过校验）
  const okTodo = await j(await post('/api/todo/todos', { title: 'V4好日期', due_at: '2027-01-05 10:00' }))
  assert.ok(okTodo.id > 0)
  const okExp = await j(await post('/api/finance/expenses', { amount: 10, category: '吃饭', date: '2027-04-02' }))
  assert.ok(okExp.id > 0)
  const noDate = await j(await post('/api/finance/expenses', { amount: 3, note: 'V4无日期' }))
  assert.ok(noDate.id > 0, '不传 date 应跳过校验正常保存')
  await del(`/api/todo/todos/${okTodo.id}`)
  await del(`/api/finance/expenses/${okExp.id}`)
  await del(`/api/finance/expenses/${noDate.id}`)
})
test('W4: 健康图拆两张（血压固定量程+正常区间 / 血糖心率双轴+空态）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/FamilyPage.vue', 'utf8')
  assert.ok(/ref="bpChartRef"[\s\S]*?ref="shChartRef"/.test(src), '应有两个图表容器')
  assert.ok(/function renderBpChart\(rows\)/.test(src) && /function renderSugarHeartChart\(rows\)/.test(src), '应拆成两个渲染函数')
  assert.ok(/min: 50, max: 200, interval: 30/.test(src), '血压图应固定量程 50-200')
  assert.ok(/yAxis: 90[\s\S]{0,80}?yAxis: 140/.test(src), '血压图应有 90-140 正常区间 markArea')
  assert.ok(/isSugar \? 'mmol\/L' : 'bpm'/.test(src) && /min: isSugar \? 0 : 40/.test(src) && /max: isSugar \? 15 : 140/.test(src), '血糖/心率切换后各自固定量程（单轴，不再双 y 轴混排）')
  assert.ok(/shMode/.test(src) && /el-radio-button value="sugar"/.test(src) && /el-radio-button value="heart"/.test(src), '血糖/心率应可顶部切换')
  assert.ok(/本周还没有血压记录/.test(src) && /本周还没有\$\{isSugar \? '血糖' : '心率'\}记录/.test(src), '两图应有空态提示')
  assert.ok(/legend: \{ data: \['收缩压', '舒张压'\], top: 0/.test(src), '图例应 top:0 防压 x 轴')
  assert.ok(/bpChart\?\.resize\(\); shChart\?\.resize\(\)/.test(src), 'resize 应处理两个实例')
  assert.ok(/bpChart\?\.dispose\(\); shChart\?\.dispose\(\)/.test(src), 'dispose 应处理两个实例')
  assert.ok(!/metricChartRef/.test(src) && !/renderChart\(/.test(src), '旧单图实现应彻底移除')
  assert.ok(!/scale: true/.test(src), '不应再用 scale 自适应（稀疏数据轴退化）')
})
test('Y3: 手机端三处（设置 tab 横滑/习惯行纵排/三餐卡单列+选择器独占行）', async () => {
  const fs = await import('node:fs')
  const settings = fs.readFileSync('web/src/views/SettingsPage.vue', 'utf8')
  assert.ok(/<div v-if="isMobile" class="settings-mobile-nav">/.test(settings), '设置页手机端应有分组选择器（9 个分组全部可达）')
  assert.ok(/<el-select v-model="tab"[\s\S]*?<el-option v-for="t in tabs"/.test(settings), '手机端应用下拉切换分组')
  assert.ok(/:tab-position="isMobile \? 'top' : 'left'"/.test(settings), '桌面左栏 / 手机顶部')
  assert.ok(/\.set-tabs--mobile :deep\(\.el-tabs__header\) \{ display: none; \}/.test(settings), '手机端应隐藏横向 tab 头')
  assert.ok(/labelPosition: 'top', labelWidth: 'auto'/.test(settings), '设置表单 label 应上置（接口地址值不被裁）')
  const habits = fs.readFileSync('web/src/views/HabitsPage.vue', 'utf8')
  assert.ok(/class="habit-actions"/.test(habits), '习惯行按钮应有独立操作区容器')
  assert.ok(/<el-col[^>]*:xs="24"[^>]*class="habit-col"/.test(habits), '习惯卡窄屏应单列')
  assert.ok(/\.habit-foot \{ flex-wrap: wrap; \}/.test(habits), '习惯卡底部操作应换行不挤压')
  assert.ok(/\.habit-name \{[^}]*word-break: break-word/.test(habits), '习惯名应允许换行（不竖排单字）')
  const diet = fs.readFileSync('web/src/views/DietPage.vue', 'utf8')
  assert.ok(/:xs="24" :sm="12" :md="6"/.test(diet), '餐卡四列（含加餐），手机单列')
  assert.ok(/\.meal-actions \{ flex-wrap: wrap; \}/.test(diet), '三餐行应允许换行')
  assert.ok(/\.meal-select \{ flex: 1 1 100%; \}/.test(diet), '食物选择器应独占一行（+ 按钮不超出屏幕）')
})
test('X4: 「支持语音」文案已下线（麦克风自带说明）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/FamilyPage.vue', 'utf8')
  assert.ok(!/支持语音/.test(src), '不应再按密钥条件显示支持语音文案')
  assert.ok(!/asrConfigured/.test(src), '不应再有 asrKey 配置判断')
})
test('Z6: 番茄钟未开始时不显示「放弃」按钮', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/FocusPage.vue', 'utf8')
  assert.ok(/<el-button v-if="running \|\| secondsLeft < totalSeconds"[^>]*@click="giveUp">放弃<\/el-button>/.test(src), '放弃按钮应只在运行或暂停中出现')
  assert.ok(!/<el-button size="large" round @click="giveUp">/.test(src), '不应再有无条件的放弃按钮')
})
test('Z7: 饮食页环形进度入卡片容器（与目标卡等高对齐）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/DietPage.vue', 'utf8')
  assert.ok(/<div class="card today-card">[\s\S]*?<div class="today-ring">[\s\S]*?<el-progress type="dashboard"/.test(src), '环形进度应在 today-card 卡片容器内')
  assert.ok(/\.today-ring \{[^}]*display: flex; align-items: center; justify-content: center/.test(src), '环形进度应在卡片内居中（不悬空）')
  assert.ok(/\.today-card \{[^}]*display: flex; align-items: stretch/.test(src), '今日目标与环形进度应 stretch 等高（底部对齐）')
})
test('A23: 删除日记（删除后列表不再出现 / 重复删除 404 / 非法 id 400）', async () => {
  const created = await j(await post('/api/diary', { content: 'A23 待删除', mood: 4, date: '2027-03-01' }))
  assert.equal(created.ok, true)
  const before = await j(await fetch(`${base}/api/diary/list`))
  const row = before.find(x => x.date === '2027-03-01')
  assert.ok(row && row.id > 0, '新建日记应出现在列表并带 id')
  const r1 = await del(`/api/diary/${row.id}`)
  assert.equal(r1.status, 200, '删除已存在日记应 200')
  const after = await j(await fetch(`${base}/api/diary/list`))
  assert.ok(!after.some(x => x.id === row.id), '删除后列表不应再出现该日记')
  const r2 = await del(`/api/diary/${row.id}`)
  assert.equal(r2.status, 404, '重复删除应 404')
  assert.equal((await del('/api/diary/abc')).status, 400, '非法 id 应 400')
  assert.equal((await del('/api/diary/0')).status, 400, 'id=0 应 400')
});
test('I3: 课表日期表达（无副标题 + 列头月/日 + 日历跳转）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/TimetablePage.vue', 'utf8')
  assert.ok(!/<PageHeader[^>]*subtitle=/.test(src), '第十六轮：课表页不再有副标题')
  assert.ok(/date-num__sep/.test(src), '列头月份/日之间应有分隔符')
  assert.ok(/date-num__day/.test(src), '列头日期数字应有独立节点')
  assert.ok(/<el-date-picker[\s\S]*?type="date"[\s\S]*?@change="jumpTo"/.test(src), '工具栏应有日历跳转选择器')
  assert.ok(/function jumpTo\(d\)[\s\S]*?offsetDays\.value = Math\.round\(/.test(src), 'jumpTo 应按目标日期换算周偏移')
  assert.ok(/\.date-num__sep \{/.test(src), '应补 date-num__sep 样式')
  assert.ok(/\.date-num__day \{/.test(src), '应补 date-num__day 样式')
})
test('I4: 课表不再叠加待办（week 不返回 todos + 前端无待办开关）', async () => {
  const t = await j(await post('/api/todo/todos', { title: 'I4 本周待办', due_at: '2027-03-10 14:30' }))
  const week = await j(await fetch(`${base}/api/timetable/week?date=2027-03-10`))
  assert.equal(week.todos, undefined, 'week 不应再返回 todos')
  await del(`/api/todo/todos/${t.id}`)

  const src = fs.readFileSync('web/src/views/TimetablePage.vue', 'utf8')
  assert.ok(!/showTodos/.test(src), '不应再有显示待办开关')
  assert.ok(!/todoPins|todo-pin/.test(src), '不应再渲染待办胶囊')
  assert.ok(!/openTodoPop|completeTodo/.test(src), '不应再有待办详情弹窗')
  assert.ok(/onCardContext/.test(src) && /修改课程/.test(src), '课程右键菜单保留')
  assert.ok(/mobileItems/.test(src), '手机端时间轴仅课程')
})
test('I5: 待办历史（已完成补算 deltaHours + 历史 tab 结构）', async () => {
  const t = await j(await post('/api/todo/todos', { title: 'I5 历史待办', due_at: '2027-03-10 14:00' }))
  let list = await j(await fetch(`${base}/api/todo/todos`))
  let row = list.find(x => x.id === t.id)
  assert.equal(row.deltaHours, undefined, '未完成不应有 deltaHours')
  await put(`/api/todo/todos/${t.id}`, { done: true })
  list = await j(await fetch(`${base}/api/todo/todos`))
  row = list.find(x => x.id === t.id)
  assert.equal(typeof row.deltaHours, 'number', '已完成应补算 deltaHours')
  assert.ok(!Number.isNaN(row.deltaHours), 'deltaHours 不应是 NaN')
  await put(`/api/todo/todos/${t.id}`, { done: false })
  list = await j(await fetch(`${base}/api/todo/todos`))
  assert.equal(list.find(x => x.id === t.id).done, 0, '撤销后应回到未完成')
  await del(`/api/todo/todos/${t.id}`)

  const src = fs.readFileSync('web/src/views/TodosPage.vue', 'utf8')
  assert.ok(/activeTab/.test(src), '应有进行中/已完成 tab 状态')
  assert.ok(/doneStats/.test(src), '应有历史统计条')
  assert.ok(/function undoTodo\(t\)/.test(src), '应有撤销恢复')
  assert.ok(/history-item/.test(src), '应渲染历史条目')
  assert.ok(/<el-calendar v-model="historyDate">/.test(src), '已完成应改为日历视图')
  assert.ok(/\/api\/todo\/history\/days/.test(src), '日历打点应调用区间接口')
  assert.ok(/\/api\/todo\/history\?date=/.test(src), '右栏应调用当天明细接口')
  assert.ok(/deltaHours/.test(src), '应使用后端补算的 deltaHours 计算提前/逾期')
})
test('I6: 首页心情贴纸（PATCH 只改心情不清正文 + 结构）', async () => {
  const r1 = await j(await fetch(`${base}/api/diary/mood`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mood: 6, date: '2027-04-01' }) }))
  assert.equal(r1.ok, true)
  assert.equal(r1.mood, 6)
  let today = await j(await fetch(`${base}/api/diary/today?now=2027-04-01T10:00:00`))
  assert.equal(today.diary.mood, 6)
  assert.equal(today.diary.content, '', '无正文时新建记录正文为空')

  await post('/api/diary', { content: 'I6 正文应保留', date: '2027-04-02' })
  await fetch(`${base}/api/diary/mood`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mood: 2, date: '2027-04-02' }) })
  today = await j(await fetch(`${base}/api/diary/today?now=2027-04-02T10:00:00`))
  assert.equal(today.diary.content, 'I6 正文应保留', '改心情不应清空正文')
  assert.equal(today.diary.mood, 2)

  const bad = await fetch(`${base}/api/diary/mood`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mood: 9 }) })
  assert.equal(bad.status, 400, '非法心情应 400')

  const src = fs.readFileSync('web/src/views/HomePage.vue', 'utf8')
  assert.ok(/weekMood/.test(src), '首页应渲染本周心情条')
  assert.ok(/class="mood-pick"/.test(src), '应有七键心情选择器')
  assert.ok(/function pickMood\(m\)/.test(src), '选择后应保存')
  assert.ok(/\/api\/diary\/mood/.test(src), '应调用心情接口')
  const apiSrc = fs.readFileSync('web/src/api/index.js', 'utf8')
  assert.ok(/export const patch/.test(apiSrc), 'api 应提供 patch 方法')
})
test('I7: 收藏模块（CRUD + 记一次 + 今日推荐当天稳定 + 前端结构）', async () => {
  const a = await j(await post('/api/collections', { kind: 'music', title: 'I7 晴天', subtitle: '周杰伦', url: 'https://music.163.com/song/1' }))
  assert.ok(a.id, '新增应返回 id')
  const b = await j(await post('/api/collections', { kind: 'book', title: 'I7 活着', subtitle: '余华' }))
  assert.ok(b.id)

  let music = await j(await fetch(`${base}/api/collections?kind=music`))
  assert.ok(music.some(x => x.id === a.id), '按 kind 过滤应返回音乐')
  assert.ok(!music.some(x => x.id === b.id), '书不应出现在音乐列表')

  await put(`/api/collections/${a.id}`, { note: '单曲循环' })
  music = await j(await fetch(`${base}/api/collections?kind=music`))
  assert.equal(music.find(x => x.id === a.id).note, '单曲循环', '编辑短评应生效')

  const p = await j(await post(`/api/collections/${a.id}/play`, {}))
  assert.equal(p.play_count, 1, '记一次后播放数 +1')
  music = await j(await fetch(`${base}/api/collections?kind=music`))
  const played = music.find(x => x.id === a.id)
  assert.equal(played.play_count, 1)
  assert.ok(played.last_active, '记一次应写 last_active')

  const d1 = await j(await fetch(`${base}/api/collections/daily?kind=music`))
  const d2 = await j(await fetch(`${base}/api/collections/daily?kind=music`))
  assert.equal(d1.id, d2.id, '同一天推荐应稳定')

  const bad = await post('/api/collections', { title: '   ' })
  assert.equal(bad.status, 400, '空标题应 400')

  await del(`/api/collections/${a.id}`)
  await del(`/api/collections/${b.id}`)
  music = await j(await fetch(`${base}/api/collections?kind=music`))
  assert.ok(!music.some(x => x.id === a.id), '删除后不应再返回')

  const fs = await import('node:fs')
  const nav = await import('../web/src/nav-items.js')
  assert.ok(nav.NAV_ITEMS.some(i => i.path === '/collections' && i.group === '生活'), '收藏应进生活分组')
  const routerSrc = fs.readFileSync('web/src/router.js', 'utf8')
  assert.ok(routerSrc.includes("'/collections': CollectionsPage"), '路由应接线收藏页')
  const page = fs.readFileSync('web/src/views/CollectionsPage.vue', 'utf8')
  assert.ok(/class="col-tab"/.test(page), '应渲染类型 tab')
  assert.ok(/记一次/.test(page), '应有记一次入口')
  assert.ok(/window\.open\(item\.url/.test(page), '点卡片应跳外链')
  const home = fs.readFileSync('web/src/views/HomePage.vue', 'utf8')
  assert.ok(/cardOn\('playlist'\)/.test(home), '首页应有今日单曲卡并受开关控制')
  assert.ok(/\/api\/collections\/daily/.test(home), '首页应取今日推荐')
  assert.ok(/\{ key: 'playlist', name: '今日单曲' \}/.test(home), '板块设置应含今日单曲')
})
test('I8: 周复盘已下线（接口 404 + 页面/路由/首页入口清理）', async () => {
  const r = await fetch(`${base}/api/review/week`)
  assert.equal(r.status, 404, '复盘接口应已下线')

  const fs = await import('node:fs')
  assert.ok(!fs.existsSync('web/src/views/ReviewPage.vue'), '复盘页应已删除')
  const rs = fs.readFileSync('web/src/router.js', 'utf8')
  assert.ok(!/\/review/.test(rs) && !/ReviewPage/.test(rs), '路由不应再接线复盘页')
  const home = fs.readFileSync('web/src/views/HomePage.vue', 'utf8')
  assert.ok(!/review-banner/.test(home), '首页不应再有复盘横幅')
  assert.ok(!/\/api\/review/.test(home), '首页不应再加载复盘摘要')
  assert.ok(!/loadReview/.test(home), '不应残留 loadReview')
});
test('I9: 数据导出（全量 JSON + 记账/待办 CSV + 设置页入口）', async () => {
  const db = getDb()
  db.prepare('INSERT INTO expense_records(amount, category, note, date, created_at) VALUES(?,?,?,?,?)').run(12.5, '导出测试', 'i9', '2027-06-01', new Date().toISOString())
  const t = await j(await post('/api/todo/todos', { title: 'I9 导出待办' }))

  const jr = await fetch(`${base}/api/settings/export/json`)
  assert.equal(jr.status, 200)
  assert.match(jr.headers.get('content-disposition') || '', /attachment/)
  const data = await jr.json()
  assert.ok(data.tables && data.tables.todos, 'JSON 应含 todos 表')
  assert.ok(Array.isArray(data.tables.collections), 'JSON 应含 collections 表')
  assert.ok(data.tables.todos.some(x => x.id === t.id), 'JSON 应包含刚建的待办')

  const er = await fetch(`${base}/api/settings/export/expenses.csv`)
  assert.equal(er.status, 200)
  assert.match(er.headers.get('content-type') || '', /text\/csv/)
  const ebuf = new Uint8Array(await er.arrayBuffer())
  assert.deepEqual([...ebuf.slice(0, 3)], [0xEF, 0xBB, 0xBF], 'CSV 应带 UTF-8 BOM 便于 Excel 识别中文')
  const ecsv = new TextDecoder().decode(ebuf)
  assert.ok(ecsv.includes('category'), 'CSV 应有表头')
  assert.ok(ecsv.includes('导出测试'), 'CSV 应包含记账记录')

  const tr = await fetch(`${base}/api/settings/export/todos.csv`)
  const tcsv = await tr.text()
  assert.ok(tcsv.includes('I9 导出待办'), '待办 CSV 应包含刚建的待办')

  await del(`/api/todo/todos/${t.id}`)
  db.prepare("DELETE FROM expense_records WHERE note = 'i9'").run()

  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/SettingsPage.vue', 'utf8')
  assert.ok(/\/api\/settings\/export\/json/.test(src), '设置页应提供全量 JSON 导出')
  assert.ok(/\/api\/settings\/export\/expenses\.csv/.test(src), '设置页应提供记账 CSV 导出')
  assert.ok(/\/api\/settings\/export\/todos\.csv/.test(src), '设置页应提供待办 CSV 导出')
  assert.ok(/function download\(url\)/.test(src), '应有下载函数')
});
test('I10: 全局搜索（课程/待办/日记/收藏聚合 + Ctrl+K 面板结构）', async () => {
  const c = await j(await post('/api/timetable/courses', { name: '全局搜索课程', sections: [{ weekday: 1, startTime: '08:00', endTime: '09:40', weekType: 'all', weekStart: 1, weekEnd: 20 }] }))
  const t = await j(await post('/api/todo/todos', { title: '全局搜索待办' }))
  const col = await j(await post('/api/collections', { kind: 'music', title: '全局搜索收藏', subtitle: '歌手' }))
  await post('/api/diary', { content: '今天写了全局搜索日记内容', date: '2027-07-01' })

  const r = await j(await fetch(`${base}/api/search?q=${encodeURIComponent('全局搜索')}`))
  assert.ok(r.some(x => x.type === 'course' && x.title === '全局搜索课程'), '应搜到课程')
  assert.ok(r.some(x => x.type === 'todo' && x.title === '全局搜索待办'), '应搜到待办')
  assert.ok(r.some(x => x.type === 'diary' && /全局搜索日记内容/.test(x.subtitle)), '应搜到日记')
  assert.ok(r.some(x => x.type === 'collection' && x.title === '全局搜索收藏'), '应搜到收藏')
  for (const x of r) assert.ok(typeof x.route === 'string' && x.route.startsWith('/'), '结果应带跳转路由')

  assert.deepEqual(await j(await fetch(`${base}/api/search?q=`)), [], '空关键词返回空数组')
  assert.deepEqual(await j(await fetch(`${base}/api/search?q=${encodeURIComponent('不存在的关键词zzz')}`)), [], '无匹配返回空数组')

  await del(`/api/timetable/courses/${c.id}`)
  await del(`/api/todo/todos/${t.id}`)
  await del(`/api/collections/${col.id}`)

  const fs = await import('node:fs')
  assert.ok(fs.existsSync('web/src/components/SearchPalette.vue'), '应有搜索弹窗组件')
  const sp = fs.readFileSync('web/src/components/SearchPalette.vue', 'utf8')
  assert.ok(/function segments\(text\)/.test(sp), '应有高亮切分函数')
  assert.ok(/\/api\/search/.test(sp), '弹窗应调用搜索接口')
  assert.ok(!fs.existsSync('web/src/components/GlobalSearchBar.vue'), '第十六轮回滚：不应再有常驻全局搜索条')
  const app = fs.readFileSync('web/src/App.vue', 'utf8')
  assert.ok(/<SearchPalette/.test(app), '应用外壳应挂载搜索弹窗')
  assert.ok(!/<GlobalSearchBar/.test(app), '第十六轮回滚：应用外壳不应挂载常驻搜索条')
  const home = fs.readFileSync('web/src/views/HomePage.vue', 'utf8')
  assert.ok(/class="home-search"/.test(home), '首页应插回搜索框')
})
test('I11: 首页装饰贴纸（建表 + 增删改查 + 坐标钳制 + 20 上限）', async () => {
  const fs = await import('node:fs')
  const path = await import('node:path')
  const { UPLOADS_DIR, getDb } = await import('../server/db/index.js')

  const initial = await j(await fetch(`${base}/api/stickers`))
  assert.ok(Array.isArray(initial), '列表应返回数组')

  const e = await j(await post('/api/stickers', { kind: 'emoji', emoji: '🌟', x: 30, y: 40 }))
  assert.ok(e.id > 0, 'emoji 贴纸应创建成功')
  assert.equal(e.src, '🌟')

  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  const img = await j(await post('/api/stickers', { kind: 'image', dataUrl: `data:image/png;base64,${png}`, x: 50, y: 60, w: 120, rotate: 15 }))
  assert.ok(img.id > 0, '图片贴纸应创建成功')
  assert.ok(/^uploads\/stickers\//.test(img.src), '图片应存到 uploads/stickers')
  const abs = path.join(UPLOADS_DIR, img.src.replace(/^uploads\//, ''))
  assert.ok(fs.existsSync(abs), '图片文件应落盘')

  const list = await j(await fetch(`${base}/api/stickers`))
  assert.equal(list.length, initial.length + 2, '列表应包含新增贴纸')

  await put(`/api/stickers/${e.id}`, { x: 80, y: 85, rotate: 30, w: 150 })
  const after = (await j(await fetch(`${base}/api/stickers`))).find(s => s.id === e.id)
  assert.equal(Math.round(after.x), 80)
  assert.equal(Math.round(after.rotate), 30)
  assert.equal(Math.round(after.w), 150)

  await put(`/api/stickers/${e.id}`, { x: 999, y: -5 })
  const clamped = (await j(await fetch(`${base}/api/stickers`))).find(s => s.id === e.id)
  assert.equal(Math.round(clamped.x), 98, 'x 应钳制到 98')
  assert.equal(Math.round(clamped.y), 2, 'y 应钳制到 2')

  const bad = await post('/api/stickers', { kind: 'image', dataUrl: 'data:image/gif;base64,AAAA' })
  assert.equal(bad.status, 400, '不支持的图片格式应 400')

  await del(`/api/stickers/${e.id}`)
  await del(`/api/stickers/${img.id}`)
  assert.ok(!fs.existsSync(abs), '删除贴纸应同时删除图片文件')
  assert.equal((await put(`/api/stickers/${e.id}`, { x: 10 })).status, 404, '不存在的贴纸更新应 404')

  const ids = []
  for (let i = 0; i < 20; i++) {
    const r = await j(await post('/api/stickers', { kind: 'emoji', emoji: '⭐' }))
    ids.push(r.id)
  }
  const over = await post('/api/stickers', { kind: 'emoji', emoji: '⭐' })
  assert.equal(over.status, 400, '超过 20 个应拒绝')
  const oe = await j(over)
  assert.ok(oe.error.includes('20'), `上限提示应说明 20：${oe.error}`)
  for (const id of ids) await del(`/api/stickers/${id}`)

  const db = getDb()
  const cols = db.prepare('PRAGMA table_info(stickers)').all().map(c => c.name)
  for (const c of ['kind', 'src', 'x', 'y', 'w', 'rotate', 'z']) assert.ok(cols.includes(c), `缺少列 ${c}`)
  assert.equal(db.pragma('user_version', { simple: true }), 19, 'schema 版本应为 19')
})
test('I12: 首页装饰贴纸图层与编辑态开关', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/HomePage.vue', 'utf8')
  assert.ok(/class="sticker-layer"/.test(src), '应有贴纸图层容器')
  assert.ok(/v-for="s in stickers"/.test(src), '应遍历贴纸渲染')
  assert.ok(src.includes('/api/stickers'), '应加载贴纸接口')
  assert.ok(/function stickerStyle\(s\)/.test(src), '应有定位样式函数')
  assert.ok(src.includes('left: `${s.x}%`') && src.includes('top: `${s.y}%`'), '坐标应为百分比')
  assert.ok(src.includes('rotate(${s.rotate}deg)'), '应按 rotate 旋转')
  assert.ok(/\.sticker-layer \{[^}]*pointer-events: none/.test(src.replace(/\n/g, ' ').replace(/\s+/g, ' ')), '浏览态应点击穿透')
  assert.ok(/\.sticker-layer\.editing \{[^}]*pointer-events: none/.test(src.replace(/\n/g, ' ').replace(/\s+/g, ' ')), '编辑态层本身穿透（只有贴纸可点）')
  assert.ok(src.includes('command="decor"'), '装饰入口收进 ⋯ 菜单')
  assert.ok(src.includes('is-editing'), '编辑态应给首页加类')
  assert.ok(/el-dropdown-item command="decor">\{\{ editing \? '完成装饰' : '装饰贴纸' \}\}/.test(src), '编辑态菜单项应变为完成装饰')
})
test('I13: 贴纸上传（白底去除算法 + 前端压缩 + 面板结构）', async () => {
  const { clearWhitePixels } = await import('../web/src/utils/sticker-image.js')
  const px = new Uint8ClampedArray([
    255, 255, 255, 255,
    240, 240, 240, 255,
    200, 200, 200, 255,
    255, 255, 255, 0,
    255, 0, 0, 255
  ])
  const cleared = clearWhitePixels(px, 235)
  assert.equal(cleared, 2, '纯白与近白应被清除')
  assert.equal(px[3], 0)
  assert.equal(px[7], 0)
  assert.equal(px[11], 255, '灰色应保留')
  assert.equal(px[19], 255, '红色应保留')

  const px2 = new Uint8ClampedArray([240, 240, 240, 255])
  assert.equal(clearWhitePixels(px2, 250), 0, '低于阈值不应清除')

  const fs = await import('node:fs')
  const util = fs.readFileSync('web/src/utils/sticker-image.js', 'utf8')
  assert.ok(/export async function compressSticker/.test(util), '应有压缩函数')
  assert.ok(/maxSize = 256/.test(util), '默认压缩到 256px')
  assert.ok(/image\/webp/.test(util), '应输出 WebP')
  assert.ok(/createImageBitmap/.test(util) && /OffscreenCanvas/.test(util), '应按方案使用 createImageBitmap + OffscreenCanvas')

  const src = fs.readFileSync('web/src/views/HomePage.vue', 'utf8')
  assert.ok(/<DropUpload accept="image\/\*" @file="onPickFile"/.test(src), '应挂载拖拽上传组件')
  assert.ok(/import DropUpload from '\.\.\/components\/DropUpload.vue'/.test(src), '应导入 DropUpload')
  assert.ok(/removeBg/.test(src) && /bgThreshold/.test(src), '应提供白底开关与阈值')
  assert.ok(/:min="220" :max="250"/.test(src), '阈值范围应为 220-250')
  assert.ok(/<img :src="pendingDataUrl"/.test(src), '应有处理结果预览')
  assert.ok(/kind: 'image', dataUrl: pendingDataUrl/.test(src), '确认后应提交图片 dataUrl')
})
test('I14: 贴纸拖拽（Pointer Events + 百分比坐标 + 松手落库）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/HomePage.vue', 'utf8')
  assert.ok(/@pointerdown="startDrag\(\$event, s\)"/.test(src), '贴纸应绑定 pointerdown')
  assert.ok(/@pointermove="onDragMove"/.test(src), '图层应监听 pointermove')
  assert.ok(/@pointerup="endDrag"/.test(src), '图层应监听 pointerup')
  assert.ok(/@pointercancel="endDrag"/.test(src), '应处理 pointercancel')
  assert.ok(/setPointerCapture/.test(src), '应捕获指针保证拖出边界仍跟随')
  assert.ok(/pointerId/.test(src), '应按 pointerId 过滤事件')
  assert.ok(/e\.button > 0/.test(src), '只响应左键/主指针')
  assert.ok(/Math\.min\(98, Math\.max\(2/.test(src), '坐标应钳制在 2-98')
  assert.ok(/const rect = e\.currentTarget\.parentElement\?\.getBoundingClientRect\(\)/.test(src), '应按容器尺寸换算百分比')
  assert.ok(/Math\.round\(v \* 10\) \/ 10/.test(src), '坐标保留一位小数')
  assert.ok(/put\(`\/api\/stickers\/\$\{s\.id\}`, \{ x: s\.x, y: s\.y \}\)/.test(src), '松手应保存位置')
  assert.ok(!/onDragMove[\s\S]{0,400}?put\(/.test(src), 'pointermove 中不应发请求（只在 pointerup 落库）')
})
test('I15: 贴纸选中工具条（缩放 40-200 / 旋转 ±15° / 删除）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/HomePage.vue', 'utf8')
  assert.ok(/const selectedId = ref\(null\)/.test(src), '应有选中态')
  assert.ok(/@pointerdown\.self="selectedId = null"/.test(src), '点空白应取消选中')
  assert.ok(/selectedId\.value = s\.id/.test(src), '按下贴纸应选中')
  assert.ok(/class="sticker-tools"/.test(src), '应有工具条')
  assert.ok(/const MIN_W = 40/.test(src) && /const MAX_W = 200/.test(src), '宽度范围应为 40-200')
  assert.ok(/function grow\(s\)/.test(src) && /function shrink\(s\)/.test(src), '应有放大/缩小')
  assert.ok(/Math\.min\(MAX_W, Math\.round\(s\.w \+ 10\)\)/.test(src), '放大步进 10px')
  assert.ok(/function rotateBy\(s, deg\)/.test(src), '应有旋转函数')
  assert.ok(/@click\.stop="rotateBy\(s, -15\)"/.test(src) && /@click\.stop="rotateBy\(s, 15\)"/.test(src), '旋转每档 15°')
  assert.ok(/if \(r > 180\) r -= 360/.test(src) && /if \(r < -180\) r \+= 360/.test(src), '旋转应回到 -180~180')
  assert.ok(/async function removeSticker\(s\)/.test(src), '应有删除函数')
  assert.ok(/del\(`\/api\/stickers\/\$\{s\.id\}`\)/.test(src), '删除应调用接口')
  assert.ok(/\.sticker__body \{ width: 100%; transform-origin: center; \}/.test(src), '旋转应在内层，避免工具条跟着转')
  assert.ok(/transform: translate\(-50%, -50%\)/.test(src), '外层只做居中定位')
})
test('I16: emoji 预设面板（20 个预设 + 点击添加 + 上限拦截）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/HomePage.vue', 'utf8')
  const m = src.match(/const EMOJI_PRESET = \[([^\]]+)\]/)
  assert.ok(m, '应有 emoji 预设数组')
  const items = m[1].split(',').map(x => x.trim()).filter(Boolean)
  assert.ok(items.length >= 12, `预设表情应足够多：${items.length}`)
  assert.ok(/const emojiOpen = ref\(false\)/.test(src), '应有面板开关')
  assert.ok(/<el-popover :visible="emojiOpen"/.test(src), '表情面板用 popover（受控开关）')
  assert.ok(/v-for="e in EMOJI_PRESET"/.test(src), '应遍历预设表情')
  assert.ok(/async function addEmoji\(emoji\)/.test(src), '应有添加表情函数')
  assert.ok(/kind: 'emoji', emoji, x, y, w: 72/.test(src), '应以 emoji 类型提交')
  assert.ok(/stickers\.value\.length >= 20/.test(src), '前端也应拦截 20 个上限')
  assert.ok(/emojiOpen\.value = false/.test(src), '添加后面板应关闭')
})
test('I17: 贴纸移动端适配（缩放 .7 / 工具条紧凑 / 弹窗自适应 / 禁滚动）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/HomePage.vue', 'utf8')
  const mobile = src.slice(src.indexOf('@media (max-width: 767px)'))
  assert.ok(/\.sticker \{ transform: translate\(-50%, -50%\) scale\(\.7\); \}/.test(mobile), '手机端贴纸应缩放到 0.7')
  assert.ok(/\.sticker-tools \{ top: calc\(100% \+ 6px\)/.test(mobile), '手机端工具条应更靠拢')
  assert.ok(/\.sticker-tools button \{ width: 24px; height: 24px/.test(mobile), '手机端工具条按钮应更小')
  assert.ok(/\.sticker-tip \{ flex-direction: column/.test(mobile), '手机端提示条应纵排')
  assert.ok(/touch-action: none/.test(src), '编辑态应禁止页面滚动干扰拖拽')
  assert.ok(/width="min\(420px, 92vw\)"/.test(src), '添加弹窗宽度应自适应屏幕')
})
test('I18: 贴纸链路验收（默认值 / z 排序 / 边界钳制 / 删除幂等）', async () => {
  const fs = await import('node:fs')
  const path = await import('node:path')
  const { UPLOADS_DIR } = await import('../server/db/index.js')

  const a = await j(await post('/api/stickers', { kind: 'emoji', emoji: '🌙' }))
  const b = await j(await post('/api/stickers', { kind: 'emoji', emoji: '🌞' }))
  assert.ok(a.id > 0 && b.id > 0)

  let list = await j(await fetch(`${base}/api/stickers`))
  const sa = list.find(s => s.id === a.id)
  const sb = list.find(s => s.id === b.id)
  assert.equal(Math.round(sa.x), 50, '默认 x=50')
  assert.equal(Math.round(sa.y), 50, '默认 y=50')
  assert.equal(Math.round(sa.w), 80, '默认 w=80')
  assert.equal(Math.round(sa.rotate), 0, '默认 rotate=0')
  assert.ok(sb.z > sa.z, '后添加的层级更高')
  assert.ok(list.findIndex(s => s.id === a.id) < list.findIndex(s => s.id === b.id), '列表按 z 升序')

  await put(`/api/stickers/${a.id}`, { w: 200, rotate: -180 })
  const after = (await j(await fetch(`${base}/api/stickers`))).find(s => s.id === a.id)
  assert.equal(Math.round(after.w), 200)
  assert.equal(Math.round(after.rotate), -180)

  await put(`/api/stickers/${a.id}`, { w: 999, rotate: 999 })
  const clamped = (await j(await fetch(`${base}/api/stickers`))).find(s => s.id === a.id)
  assert.equal(Math.round(clamped.w), 200, 'w 上限 200')
  assert.equal(Math.round(clamped.rotate), 180, 'rotate 上限 180')

  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  const img = await j(await post('/api/stickers', { kind: 'image', dataUrl: `data:image/png;base64,${png}` }))
  const abs = path.join(UPLOADS_DIR, img.src.replace(/^uploads\//, ''))
  assert.ok(fs.existsSync(abs), '图片应落盘')
  await del(`/api/stickers/${img.id}`)
  assert.ok(!fs.existsSync(abs), '删除应清理图片')

  assert.equal((await del(`/api/stickers/${a.id}`)).status, 200)
  assert.equal((await del(`/api/stickers/${a.id}`)).status, 200, '重复删除应幂等')
  await del(`/api/stickers/${b.id}`)
  list = await j(await fetch(`${base}/api/stickers`))
  assert.ok(!list.some(s => s.id === a.id || s.id === b.id))
})
test('I19: 编辑态工具条位于贴纸层之上（按钮可点击）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/HomePage.vue', 'utf8')
  const tip = src.match(/\.sticker-tip \{([^}]*)\}/)
  assert.ok(tip, '应有 .sticker-tip 样式')
  assert.ok(/position: relative/.test(tip[1]), 'sticker-tip 应为定位元素')
  assert.ok(/z-index: 70/.test(tip[1]), 'sticker-tip 层级应高于贴纸层与 emoji 面板')
  const layer = src.match(/\.sticker-layer\.editing \{([^}]*)\}/)
  assert.ok(layer, '应有编辑态贴纸层样式')
  assert.ok(/z-index: 62/.test(layer[1]), '贴纸层需高于日期条 z-index 60')
  assert.ok(/pointer-events: none/.test(layer[1]), '贴纸层本身穿透，避免挡住右上角菜单')
  assert.ok(/\.sticker-layer\.editing \.sticker \{ pointer-events: auto/.test(src), '只有贴纸本体接收点击')
  assert.ok(/@click="openAdd"/.test(src), '添加入口仍绑定 openAdd')
  assert.ok(/:visible="emojiOpen"/.test(src) && /@click\.stop="emojiOpen = !emojiOpen"/.test(src), '表情面板由 reference 手动开关')
})
test('I20: 首页初始化互不影响（allSettled + 三个模块兜底）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/HomePage.vue', 'utf8')
  assert.ok(/await Promise\.allSettled\(\[loadMood\(\), loadPlaylist\(\), loadStickers\(\)\]\)/.test(src), '三个加载应并行且互不影响')
  assert.ok(!/await loadMood\(\)\s*\n\s*await loadPlaylist\(\)/.test(src), '不应再串行 await')

  const block = name => {
    const m = src.match(new RegExp(`async function ${name}\\(\\) \\{([\\s\\S]*?)\\n\\}`))
    assert.ok(m, `${name} 应存在`)
    return m[1]
  }
  const playlist = block('loadPlaylist')
  assert.ok(/try \{/.test(playlist) && /catch \{/.test(playlist), 'loadPlaylist 应捕获失败')
  assert.ok(/playlist\.value = null/.test(playlist), '失败时应置空')


  const stickers = block('loadStickers')
  assert.ok(/try \{/.test(stickers) && /catch \{/.test(stickers), 'loadStickers 应捕获失败')
  assert.ok(/stickers\.value = \[\]/.test(stickers), '失败时应置空数组')
})
test('I21: 心情弹窗七键不溢出（网格等分 + 可收缩 + 弹窗自适应）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/HomePage.vue', 'utf8')
  const picker = src.match(/\.mood-picker \{([^}]*)\}/)
  assert.ok(picker, '应有 .mood-picker 样式')
  assert.ok(/display: grid/.test(picker[1]), '七键应使用网格布局')
  assert.ok(/repeat\(7, minmax\(0, 1fr\)\)/.test(picker[1]), '七列应等分且允许收缩')

  const pick = src.match(/\.mood-pick \{([^}]*)\}/)
  assert.ok(pick, '应有 .mood-pick 样式')
  assert.ok(/min-width: 0/.test(pick[1]), '按钮应允许收缩到列宽以下')
  assert.ok(!/flex: 1;/.test(pick[1]), '不再以 flex:1 撑宽')

  const emoji = src.match(/\.mood-pick__emoji \{[^}]*font-size: (\d+)px/)
  assert.ok(emoji, '应有心情 emoji 字号')
  assert.ok(Number(emoji[1]) <= 34, `emoji 字号应不大于 34px（当前 ${emoji[1]}px）`)

  assert.ok(/@click="pickMood\(i \+ 1\)"/.test(src), '七键点击逻辑不变')
  const dlg = src.match(/<el-dialog[^>]*v-model="moodPickerOpen"[^>]*>/)
  assert.ok(dlg, '应存在心情弹窗')
  assert.ok(/width="min\(440px, 92vw\)"/.test(dlg[0]), '弹窗宽度应随视口收缩')
})
test('I22: 今日日程（课程与待办混排 + 手动排序 + 参数校验）', async () => {
  const db = getDb()
  const prev = db.prepare("SELECT value FROM settings WHERE key = 'semesterStart'").get()
  db.prepare("INSERT OR REPLACE INTO settings(key, value) VALUES('semesterStart', ?)").run(JSON.stringify('2027-03-01'))

  const c = await j(await post('/api/timetable/courses', { name: '日程测试课', weekday: 3, start_time: '08:00', end_time: '09:40', force: true }))
  assert.equal(c.ok, true, '测试课程应创建成功')
  const t = await j(await post('/api/todo/todos', { title: '日程测试待办', due_at: '2027-03-03 18:00' }))

  const r = await j(await fetch(`${base}/api/agenda/today?date=2027-03-03&now=2027-03-03T10:00:00`))
  assert.equal(r.date, '2027-03-03')
  assert.equal(r.manual, false, '没有顺序记录时 manual=false')
  const course = r.items.find(x => x.type === 'course' && x.id === c.id)
  const todo = r.items.find(x => x.type === 'todo' && x.id === t.id)
  assert.ok(course && todo, '课程与待办应同时出现在日程里')
  assert.equal(course.key, `course:${c.id}:0`)
  assert.equal(todo.key, `todo:${t.id}`)
  assert.ok(r.items.indexOf(course) < r.items.indexOf(todo), '默认按时间升序（08:00 在 18:00 前）')
  assert.equal(course.start, '08:00')
  assert.equal(todo.start, '18:00')
  assert.ok(!r.items.some(x => String(x.key).startsWith('habit:')), '习惯不进日程接口')
  assert.ok(r.items.every((x, i, a) => i === 0 || a[i - 1].minutes <= x.minutes), '默认顺序按分钟升序')

  assert.equal((await fetch(`${base}/api/agenda/today?date=2026-13-40`)).status, 400, '非法日期应 400')

  const ok = await put('/api/agenda/order', { date: '2027-03-03', items: [`todo:${t.id}`, course.key] })
  assert.equal(ok.status, 200)
  const r2 = await j(await fetch(`${base}/api/agenda/today?date=2027-03-03&now=2027-03-03T10:00:00`))
  assert.equal(r2.manual, true, '保存顺序后 manual=true')
  assert.equal(r2.items[0].key, `todo:${t.id}`, '手动顺序应生效')

  assert.equal((await put('/api/agenda/order', { date: '2026-13-40', items: ['todo:1'] })).status, 400, '非法日期应 400')
  assert.equal((await put('/api/agenda/order', { date: '2027-03-03', items: [] })).status, 400, '空数组应 400')
  assert.equal((await put('/api/agenda/order', { date: '2027-03-03', items: ['habit:5'] })).status, 400, '习惯项应 400')
  assert.equal((await put('/api/agenda/order', { date: '2027-03-03', items: ['todo:1', 'todo:1'] })).status, 400, '重复项应 400')

  assert.equal((await del('/api/agenda/order?date=2027-03-03')).status, 200)
  const r3 = await j(await fetch(`${base}/api/agenda/today?date=2027-03-03&now=2027-03-03T10:00:00`))
  assert.equal(r3.manual, false, '删除记录后回到时间顺序')

  const home = fs.readFileSync('web/src/views/HomePage.vue', 'utf8')
  assert.ok(/\{ key: 'agenda', name: '今日日程' \}/.test(home), 'cardList 应注册 agenda')
  assert.ok(!/\{ key: 'courses'/.test(home) && !/\{ key: 'todos'/.test(home), '课程/待办旧卡应移除')
  assert.ok(/\{ key: 'habits', name: '今日习惯' \}/.test(home), '习惯卡必须保留')
  assert.ok(/<AgendaList \/>/.test(home), '首页应渲染 AgendaList')

  const comp = fs.readFileSync('web/src/components/AgendaList.vue', 'utf8')
  assert.ok(/draggable="true"/.test(comp), '日程行可拖动')
  assert.ok(/\/api\/agenda\/order/.test(comp), '拖动后应保存顺序')
  assert.ok(/恢复时间顺序/.test(comp), '应提供恢复时间顺序')
  assert.ok(/ctx-menu/.test(comp) && /在这里添加待办/.test(comp), '应有右键菜单与添加待办')
  assert.ok(/function timeFromY/.test(comp) && /8 \* 60/.test(comp) && /22|14 \* 60/.test(comp), '空白处右键按位置映射时间')
  assert.ok(/api\/todo\/todos/.test(comp), '右键操作应走待办接口')
  assert.ok(/ElMessage\.error\('顺序没保存成功'\)/.test(comp), '保存失败应提示')
  assert.ok(/effectAllowed = 'move'/.test(comp), 'dragstart 应设 move')

  await del(`/api/timetable/courses/${c.id}`)
  await del(`/api/todo/todos/${t.id}`)
  if (prev) db.prepare("UPDATE settings SET value = ? WHERE key = 'semesterStart'").run(prev.value)
  else db.prepare("DELETE FROM settings WHERE key = 'semesterStart'").run()
})

test('I23: agenda_order 表与 30 天清理', async () => {
  const db = getDb()
  const cols = db.prepare('PRAGMA table_info(agenda_order)').all().map(c => c.name)
  for (const c of ['date', 'item_key', 'seq', 'updated_at']) assert.ok(cols.includes(c), `缺少列 ${c}`)
  const idx = db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_agenda_date'").get()
  assert.ok(idx, '应有 idx_agenda_date 索引')
})
test('I24: 首页模块拖动换位（顺序持久化 + 网格渲染）', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('web/src/views/HomePage.vue', 'utf8')
  assert.ok(/grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/.test(src), '首页应为三列网格')
  assert.ok(/@media \(max-width: 767px\) \{[\s\S]*?\.home-grid \{ grid-template-columns: 1fr; gap: var\(--s-3\); \}/.test(src), '窄屏应单列（767 断点）')
  assert.ok(/function spanOf\(key\)/.test(src) && /arr\.length % 3 === 2/.test(src), '末行缺一格时最后一张卡片跨两列')
  assert.ok(/homeCardOrder/.test(src), '顺序应存到 homeCardOrder')
  assert.ok(/function orderOf\(key\)/.test(src), '卡片应按顺序数组排布')
  assert.ok(/\[next\[i\], next\[j\]\] = \[next\[j\], next\[i\]\]/.test(src), 'drop 应交换两卡位置')
  assert.ok(/st\.save\(\{ homeCardOrder: JSON\.stringify\(next\) \}\)/.test(src), '交换后立即持久化')
  assert.ok(/ElMessage\.error\('顺序没保存成功'\)/.test(src), '保存失败应提示并回滚')
  assert.ok(/if \(keys\.includes\(k\) && !kept\.includes\(k\)\) kept\.push\(k\)/.test(src), '读取时应过滤失效 key')
  assert.ok(/for \(const k of keys\) if \(!kept\.includes\(k\)\) kept\.push\(k\)/.test(src), '缺失 key 应补到末尾')

  const cell = fs.readFileSync('web/src/components/HomeCardCell.vue', 'utf8')
  assert.ok(/draggable="true"/.test(cell), '手柄应可拖动')
  assert.ok(/class="drag-handle"/.test(cell), '应有拖动手柄')
  assert.ok(/⠿/.test(cell), '手柄图标应为 ⠿')
  assert.ok(/is-drop-target/.test(cell), '拖到目标应有高亮态')
  assert.ok(/\.grid-cell\.is-drag-source \{ opacity: \.4; \}/.test(cell), '拖动源应半透明')
  assert.ok(/data-wide/.test(cell) && /grid-column: 1 \/ -1/.test(cell), '宽卡应占满整行')

  const body = o => ({ method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) })
  const ok = await fetch(`${base}/api/settings`, body({ homeCardOrder: JSON.stringify(['playlist', 'agenda']) }))
  assert.equal(ok.status, 200, '合法顺序应保存成功')
  const r = await j(await fetch(`${base}/api/settings`))
  const got = typeof r.homeCardOrder === 'string' ? JSON.parse(r.homeCardOrder) : r.homeCardOrder
  assert.deepEqual(got, ['playlist', 'agenda'], '顺序应持久化')

  for (const bad of [{ homeCardOrder: '"not-array"' }, { homeCardOrder: JSON.stringify(['a', 'a']) }, { homeCardOrder: JSON.stringify(['1bad']) }]) {
    const res = await fetch(`${base}/api/settings`, body(bad))
    assert.equal(res.status, 400, `非法顺序应 400：${bad.homeCardOrder}`)
  }

  const reset = await fetch(`${base}/api/settings`, body({ homeCardOrder: '[]' }))
  assert.equal(reset.status, 200, '测试后应能恢复默认顺序')
})
test('I25: 待办完成历史（日历打点 + 当天明细 + 旧数据补写 + 参数校验）', async () => {
  const db = getDb()
  const p = n => String(n).padStart(2, '0')
  const key = d => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  const now = new Date()
  const today = key(now)
  const yesterday = key(new Date(now.getTime() - 86400000))
  const twoAgo = key(new Date(now.getTime() - 2 * 86400000))

  const ins = db.prepare('INSERT INTO todos(title, due_at, done, done_at, created_at) VALUES(?,?,?,?,?)')
  const iso = new Date().toISOString()
  const ids = []
  ids.push(ins.run('I25 今天完成', null, 1, iso, iso).lastInsertRowid)
  ids.push(ins.run('I25 昨天完成', null, 1, new Date(now.getTime() - 86400000).toISOString(), iso).lastInsertRowid)
  const lateDone = new Date(now)
  lateDone.setHours(12, 0, 0, 0)
  ids.push(ins.run('I25 逾期完成', `${today} 08:00`, 1, lateDone.toISOString(), iso).lastInsertRowid)

  const days = await j(await fetch(`${base}/api/todo/history/days?from=${twoAgo}&to=${today}`))
  const dayMap = Object.fromEntries(days.map(d => [d.date, d.count]))
  assert.ok(dayMap[today] >= 2, '今天应至少有 2 条完成')
  assert.ok(dayMap[yesterday] >= 1, '昨天应有完成记录')

  const items = await j(await fetch(`${base}/api/todo/history?date=${today}`))
  const late = items.find(x => x.id === ids[2])
  assert.ok(late, '今天明细应包含逾期完成那条')
  assert.equal(late.late, true, '完成晚于截止应标记逾期')
  assert.ok(items.every((x, i) => i === 0 || new Date(items[i - 1].done_at) <= new Date(x.done_at)), '明细应按完成时间升序')

  for (const u of [
    '/api/todo/history?date=2026-13-40',
    '/api/todo/history/days?from=2026-12-10&to=2026-12-01',
    '/api/todo/history/days?from=2025-01-01&to=2026-12-31'
  ]) {
    const r = await fetch(`${base}${u}`)
    assert.equal(r.status, 400, `非法参数应 400：${u}`)
  }

  const dirty1 = ins.run('I25 旧数据 A', null, 1, null, '2026-11-11T10:00:00.000Z').lastInsertRowid
  const dirty2 = ins.run('I25 旧数据 B', null, 1, null, null).lastInsertRowid
  backfillTodoDoneAt(db)
  const a = db.prepare('SELECT done_at FROM todos WHERE id = ?').get(dirty1)
  const b = db.prepare('SELECT done_at FROM todos WHERE id = ?').get(dirty2)
  assert.equal(a.done_at, '2026-11-11T10:00:00.000Z', '旧数据应用 created_at 补齐')
  assert.ok(b.done_at && !Number.isNaN(new Date(b.done_at).getTime()), '无 created_at 时补当前时间')

  for (const id of [...ids, dirty1, dirty2]) db.prepare('DELETE FROM todos WHERE id = ?').run(id)

  const src = fs.readFileSync('web/src/views/TodosPage.vue', 'utf8')
  assert.ok(/activeTab === 'done'/.test(src), '应有已完成 tab')
  assert.ok(/<el-calendar v-model="historyDate">/.test(src), '应渲染日历')
  assert.ok(/#date-cell/.test(src), '应用 date-cell 插槽画打点')
  assert.ok(/historyCounts\[data\.day\]/.test(src), '打点应读取当天完成数')
  assert.ok(/is-many/.test(src) && /dotClass/.test(src), '4+ 应用深色数字点')
  assert.ok(/type="month"/.test(src), '应有月份切换')
  assert.ok(/逾期完成/.test(src), '逾期记录应显示逾期完成')
  assert.ok(/这天没有完成待办/.test(src), '无记录应有空状态')
})
test('T1: 主题系统（skin 双轴 / 玻璃覆盖 / 壁纸接口与面板）', async () => {
  const fs = await import('node:fs')
  const body = o => ({ method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) })

  const s = await j(await fetch(`${base}/api/settings`))
  assert.equal(s.skin, 'glass', '默认风格应为 glass（第十六轮：默认玻璃）')
  assert.equal(s.wallpaperId, 'preset-1', '默认背景为蓝绸')
  assert.equal(s.wallpaperBlur, 5, '默认模糊 5')
  assert.equal(s.wallpaperDim, 0, '默认淡化 0')

  assert.equal((await fetch(`${base}/api/settings`, body({ skin: 'glass' }))).status, 200, 'glass 应可保存')
  const sg = await j(await fetch(`${base}/api/settings`))
  assert.equal(sg.skin, 'glass', '风格应持久化')
  assert.equal((await fetch(`${base}/api/settings`, body({ skin: 'neon' }))).status, 400, '非法风格应 400')
  assert.equal((await fetch(`${base}/api/settings`, body({ wallpaperBlur: 61 }))).status, 400, '模糊超范围应 400')
  assert.equal((await fetch(`${base}/api/settings`, body({ wallpaperDim: 81 }))).status, 400, '淡化超范围应 400')
  assert.equal((await fetch(`${base}/api/settings`, body({ wallpaperId: '../x' }))).status, 400, '非法背景标识应 400')
  assert.equal((await fetch(`${base}/api/settings`, body({ wallpaperDark: 'yes' }))).status, 400, '非布尔应 400')
  await fetch(`${base}/api/settings`, body({ skin: 'classic' }))

  const path = await import('node:path')
  const info = await j(await fetch(`${base}/api/settings/info`))

  const fd = new FormData()
  fd.append('file', new Blob([fs.readFileSync('web/public/wallpapers/preset-3-green.webp')], { type: 'image/webp' }), 'w.webp')
  const up = await fetch(`${base}/api/wallpaper`, { method: 'POST', body: fd })
  assert.equal(up.status, 200, 'webp 应上传成功')
  const uj = await up.json()
  assert.ok(/^custom-\d+\.webp$/.test(uj.file || ''), '应返回时间戳文件名')
  const wpFile = path.join(info.uploadsDir, 'wallpaper', uj.file)
  assert.ok(fs.existsSync(wpFile), '文件应落盘')
  assert.equal((await fetch(`${base}/uploads/wallpaper/${uj.file}`)).status, 200, '背景应可静态访问')

  const list = await j(await fetch(`${base}/api/wallpaper/list`))
  assert.ok(list.some(x => x.file === uj.file), '图库应列出上传图')

  const bad = new FormData()
  bad.append('file', new Blob(['x'], { type: 'text/plain' }), 'a.txt')
  assert.equal((await fetch(`${base}/api/wallpaper`, { method: 'POST', body: bad })).status, 400, '非图片应 400')

  assert.equal((await fetch(`${base}/api/wallpaper/${uj.file}`, { method: 'DELETE' })).status, 200, '删除应成功')
  assert.ok(!fs.existsSync(wpFile), '删除后文件应不存在')

  const html = fs.readFileSync('web/index.html', 'utf8')
  assert.ok(/data-skin="glass" data-mode="light"/.test(html), 'html 应有默认双轴属性')
  assert.ok(/localStorage\.getItem\('lm-skin'\)/.test(html), '首帧应预置 skin（防闪）')
  assert.ok(/backdrop-filter: blur\(var\(--glass-blur/.test(html), '必须有内联标准属性兜底（构建压缩会丢无前缀版本）')

  const glass = fs.readFileSync('web/src/styles/glass.css', 'utf8')
  assert.ok(/html\[data-skin="glass"\] \.sidebar::before/.test(glass), '侧栏玻璃选择器要压过组件 scoped')
  assert.ok(glass.includes('[data-skin="glass"]'), '玻璃规则必须带 skin 前缀')
  assert.ok(/@media print/.test(glass), '应有打印降级')
  assert.ok(/max-width: 767px/.test(glass), '应有手机降级')

  const app = fs.readFileSync('web/src/App.vue', 'utf8')
  assert.ok(/class="wallpaper-layer"/.test(app), '背景层应常驻 DOM（不用 v-if）')
  assert.ok(/id="lg-refract"/.test(app), '应有折射滤镜定义')

  const store = fs.readFileSync('web/src/stores/settings.js', 'utf8')
  assert.ok(/root\.dataset\.skin = this\.skin/.test(store), '切风格只改 html 属性')
  assert.ok(/applyWallpaper\(this\.s\)/.test(store), '设置应用时同步背景变量')

  const setPage = fs.readFileSync('web/src/views/SettingsPage.vue', 'utf8')
  assert.ok(/value="glass">玻璃/.test(setPage), '设置页应有玻璃选项')
  assert.ok(/WALLPAPER_PRESETS/.test(setPage) && /wp-thumb/.test(setPage), '应有背景图面板')
  assert.ok(/@change="onSkin"/.test(setPage), '切风格应即时保存')

  const { readdirSync, statSync } = fs
  const walk = d => readdirSync(d).flatMap(n => {
    const p = `${d}/${n}`
    return statSync(p).isDirectory() ? walk(p) : (/\.(vue|css)$/.test(n) ? [p] : [])
  })
  const offenders = walk('web/src').filter(p => /transition:\s*all/.test(fs.readFileSync(p, 'utf8')))
  assert.deepEqual(offenders, [], '全站禁止 transition: all（玻璃切换会卡成幻灯片）')
})
test('T2: AA 进总账（我的份额写入社交支出 + 删除级联）', async () => {
  const before = await j(await fetch(`${base}/api/finance/budgets`))
  const beforeSpent = before.total.spent
  const beforeSocial = before.categories.find(c => c.category === '社交').spent

  const bill = await j(await post('/api/finance/aa', {
    title: 'T2聚餐', total: 300, paid_by: '我',
    members: [{ name: '我' }, { name: 'A' }, { name: 'B' }]
  }))
  assert.equal(bill.my_share, 100, '我的份额应为总额/人数')

  const after = await j(await fetch(`${base}/api/finance/budgets`))
  assert.equal(Math.round((after.total.spent - beforeSpent) * 100) / 100, 100, '总账只增加我的份额 100')
  const social = after.categories.find(c => c.category === '社交').spent
  assert.equal(Math.round((social - beforeSocial) * 100) / 100, 100, '社交分类同步增加 100')

  const rows = await j(await fetch(`${base}/api/finance/expenses`))
  const row = rows.find(r => r.source === 'aa' && r.ref_id === bill.id)
  assert.ok(row, '流水应有 AA 来源记录')
  assert.equal(row.note, 'AA · T2聚餐', '流水备注应标 AA')

  await del(`/api/finance/aa/${bill.id}`)
  const after2 = await j(await fetch(`${base}/api/finance/budgets`))
  assert.equal(Math.round((after2.total.spent - beforeSpent) * 100) / 100, 0, '删除后总账应回落')
  const rows2 = await j(await fetch(`${base}/api/finance/expenses`))
  assert.ok(!rows2.some(r => r.source === 'aa' && r.ref_id === bill.id), '删除后流水应一起消失')

  // 老账单迁移：my_share=0 时按全额补写，且重复调用幂等
  const { getDb, backfillAaBills } = await import('../server/db/index.js')
  const db = getDb()
  const info = db.prepare('INSERT INTO aa_bills(title, total, paid_by, members, my_share, created_at) VALUES(?,?,?,?,?,?)')
    .run('T2老账单', 200, '我', JSON.stringify([{ name: '我' }, { name: 'A' }]), 0, new Date().toISOString())
  const oldId = info.lastInsertRowid
  const n1 = backfillAaBills(db)
  const n2 = backfillAaBills(db)
  assert.ok(n1 >= 1, '老账单应补写支出')
  assert.equal(n2, 0, '重复迁移应幂等')
  const legacy = db.prepare("SELECT * FROM expense_records WHERE source = 'aa' AND ref_id = ?").get(oldId)
  assert.ok(legacy && legacy.amount === 200, '老账单无份额时按全额补写')
  db.prepare('DELETE FROM aa_bills WHERE id = ?').run(oldId)
  db.prepare("DELETE FROM expense_records WHERE source = 'aa' AND ref_id = ?").run(oldId)
})
test('T3: 饮食手动录入（份量/备注落库 + 范围校验 + 餐次自洽）', async () => {
  const fs = await import('node:fs')
  const { MEALS, MEAL_NAMES } = await import('../server/services/diet.js')
  assert.equal(MEAL_NAMES[MEALS[0]], '早餐', '餐次键与名称应自洽')
  assert.ok(MEALS.includes('snack'), '应支持加餐')

  const meal = MEALS[0]
  const r = await post('/api/diet/entries', {
    meal, name: 'T3手动菜', calories: 320, protein: 18.5,
    portion: '1 碗 250g', note: 'T3备注', source: 'manual'
  })
  assert.equal(r.status, 200, '手动录入应成功')
  const body = await r.json()
  const id = body.id
  const day = await j(await fetch(`${base}/api/diet/entries`))
  const row = day.entries.find(e => e.id === id)
  assert.ok(row, '应能读回')
  assert.equal(row.portion, '1 碗 250g', '份量应落库')
  assert.equal(row.note, 'T3备注', '备注应落库')
  assert.equal(row.source, 'manual', '来源应为手动')
  assert.equal(row.calories, 320, '热量应落库')

  const r2 = await post('/api/diet/entries', { meal, name: 'T3超量', calories: 6000 })
  assert.equal(r2.status, 400, '热量 6000 应拒绝')
  const r3 = await post('/api/diet/entries', { meal, name: 'T3只名字' })
  assert.equal(r3.status, 200, '只填名字应可存')
  const b3 = await r3.json()
  const day2 = await j(await fetch(`${base}/api/diet/entries`))
  const row3 = day2.entries.find(e => e.id === b3.id)
  assert.equal(row3.calories, 0, '未填热量应为 0')

  await del(`/api/diet/entries/${id}`)
  await del(`/api/diet/entries/${b3.id}`)

  const src = fs.readFileSync('web/src/views/DietPage.vue', 'utf8')
  assert.ok(/手动录入/.test(src) && /saveManual/.test(src), '应有手动录入入口与保存')
  assert.ok(/portion: manual\.portion/.test(src) && /note: manual\.note/.test(src), '份量备注应提交')
})

test('T5: 搜索定位（query 参数 + 页面接收 + 板块内搜索框）', async () => {
  const fs = await import('node:fs')
  await post('/api/timetable/courses', { name: 'T5搜索课', sections: [{ weekday: 1, startTime: '08:00', endTime: '08:45', weekType: 'all', weekStart: 1, weekEnd: 20 }] })
  await post('/api/todo/todos', { title: 'T5搜索待办', due_at: '2027-03-10 14:00' })
  await post('/api/diary', { content: 'T5搜索日记', mood: 4, date: '2027-03-11' })
  const res = await j(await fetch(`${base}/api/search?q=${encodeURIComponent('T5')}`))
  const course = res.find(r => r.type === 'course')
  const todo = res.find(r => r.type === 'todo')
  const diary = res.find(r => r.type === 'diary')
  assert.ok(course && course.query?.courseId, '课程结果应带 courseId')
  assert.ok(course.query.week >= 1, '课程结果应带周次')
  assert.ok(todo && todo.query?.id, '待办结果应带 id')
  assert.equal(todo.query.done, 0, '未完成待办应为 0')
  assert.ok(todo.query.date, '待办应带日期')
  assert.ok(diary && diary.query?.date === '2027-03-11', '日记结果应带日期')

  const pal = fs.readFileSync('web/src/components/SearchPalette.vue', 'utf8')
  assert.ok(/path: r\.route, query: r\.query/.test(pal), '跳转应携带 query')
  for (const p of ['TodosPage', 'DiaryPage', 'TimetablePage', 'FinancePage', 'DietPage']) {
    const s = fs.readFileSync(`web/src/views/${p}.vue`, 'utf8')
    assert.ok(s.includes('SearchInput') || s.includes('RemoteSearch') || s.includes('FinanceSearchBox'), `${p} 应接入板块内搜索框`)
  }
  const input = fs.readFileSync('web/src/components/SearchInput.vue', 'utf8')
  assert.ok(/setTimeout\([\s\S]{0,600}?250\)/.test(input), '搜索框应 250ms 防抖')

  for (const r of res) {
    if (r.type === 'course') await del(`/api/timetable/courses/${r.id}`)
    if (r.type === 'todo') await del(`/api/todo/todos/${r.id}`)
    if (r.type === 'diary') await del(`/api/diary/${r.id}`)
  }
})
test('T6: 饮食营养升级（四项落库 + 目标含身高 + 两套口径结构）', async () => {
  const fs = await import('node:fs')
  const { MEALS } = await import('../server/services/diet.js')
  const r = await post('/api/diet/entries', {
    meal: MEALS[0], name: 'T6营养餐', calories: 500, protein: 30, carbs: 60, fat: 15
  })
  assert.equal(r.status, 200, '四项录入应成功')
  const b = await r.json()
  const day = await j(await fetch(`${base}/api/diet/entries`))
  const row = day.entries.find(e => e.id === b.id)
  assert.equal(row.carbs, 60, '碳水应落库')
  assert.equal(row.fat, 15, '脂肪应落库')
  assert.ok(day.totals.carbs >= 60 && day.totals.fat >= 15, '汇总应含碳水脂肪')

  const g = await j(await fetch(`${base}/api/diet/goals`))
  assert.ok(g.height > 0, '目标应返回身高')
  assert.ok(g.target_carbs >= 0 && g.target_fat > 0, '目标应含碳水脂肪')
  assert.equal((await post('/api/diet/entries', { meal: MEALS[0], name: 'T6超脂', fat: 600 })).status, 400, '脂肪超范围应 400')
  assert.equal((await post('/api/diet/entries', { meal: MEALS[0], name: 'T6超碳', carbs: 1001 })).status, 400, '碳水超范围应 400')

  await del(`/api/diet/entries/${b.id}`)

  const src = fs.readFileSync('web/src/views/DietPage.vue', 'utf8')
  assert.ok(/C \{\{ e\.carbs/.test(src) && /F \{\{ e\.fat/.test(src), '健身版应显示 P/C/F')
  assert.ok(/manual\.carbs/.test(src) && /manual\.fat/.test(src), '手动录入应有碳水脂肪')
  const diet = fs.readFileSync('server/routes/diet.js', 'utf8')
  assert.ok(/mode === 'fitness'/.test(diet), 'AI 识别应按版本返回字段')
})
test('T7: 财务/杂项/家人接入搜索（15 页覆盖 + 跨页财务）', async () => {
  const fs = await import('node:fs')
  const pages = ['StudyPage', 'HabitsPage', 'FitnessPage', 'GamePage', 'CollectionsPage',
    'FinancePage', 'FinanceIncomePage', 'FinanceAaPage', 'FinanceSubPage', 'FinanceReportPage',
    'StuffDocsPage', 'StuffItemsPage', 'StuffCardPage', 'StuffTravelPage', 'FamilyPage']
  for (const p of pages) {
    const s = fs.readFileSync(`web/src/views/${p}.vue`, 'utf8')
    assert.ok(/RemoteSearch|FinanceSearchBox/.test(s), `${p} 应接入搜索`)
  }
  const fin = fs.readFileSync('web/src/composables/useFinanceSearch.js', 'utf8')
  assert.ok(/finance\/expenses/.test(fin) && /finance\/income/.test(fin) && /finance\/aa/.test(fin) && /finance\/subscriptions/.test(fin), '财务搜索应覆盖四类数据')
  const box = fs.readFileSync('web/src/components/FinanceSearchBox.vue', 'utf8')
  assert.ok(/scope="finance"/.test(box), '财务搜索框应限定 finance scope')
  const filter = fs.readFileSync('web/src/utils/filter.js', 'utf8')
  assert.ok(/export function matchKeyword/.test(filter), '应有共享多字段过滤工具')
})
test('T8: 搜索统一（scope 过滤 + remote 模式 + 范围提示）', async () => {
  const fs = await import('node:fs')
  const kw = encodeURIComponent('T8搜索')
  const t = await j(await post('/api/todo/todos', { title: 'T8搜索待办', due_at: '2027-03-10 10:00' }))
  const e = await j(await post('/api/finance/expenses', { amount: 12.5, category: '吃饭', note: 'T8搜索支出', date: '2026-12-07' }))

  const all = await j(await fetch(`${base}/api/search?q=${kw}`))
  assert.ok(all.some(r => r.type === 'todo'), '全量搜索应含待办')

  const onlyTodo = await j(await fetch(`${base}/api/search?q=${kw}&scope=todo`))
  assert.ok(onlyTodo.length > 0 && onlyTodo.every(r => r.type === 'todo'), 'scope=todo 应只返回待办')

  const onlyFin = await j(await fetch(`${base}/api/search?q=${kw}&scope=finance`))
  assert.ok(onlyFin.length > 0 && onlyFin.every(r => r.type === 'finance'), 'scope=finance 应只返回财务')

  const input = fs.readFileSync('web/src/components/SearchInput.vue', 'utf8')
  assert.ok(/remote: \{ type: Boolean/.test(input) && /scope: \{ type: String/.test(input), 'SearchInput 应支持 remote/scope')
  assert.ok(/search-hint/.test(input), '应有范围提示文案')
  const todos = fs.readFileSync('web/src/views/TodosPage.vue', 'utf8')
  assert.ok(/remote scope="todo"/.test(todos) && /scope=todo/.test(todos), '待办页应走后端 scope')

  await del(`/api/todo/todos/${t.id}`)
  await del(`/api/finance/expenses/${e.id}`)
})
test('T9: 日程表（/agenda 路由 + 课程覆盖接口）', async () => {
  const fs = await import('node:fs')
  const nav = await import('../web/src/nav-items.js')
  assert.ok(nav.NAV_ITEMS.some(i => i.path === '/agenda' && i.group === '工作'), '日程表应在工作组')
  assert.ok(fs.existsSync('web/src/views/AgendaPage.vue'), '日程表页应存在')
  const src = fs.readFileSync('web/src/views/AgendaPage.vue', 'utf8')
  assert.ok(/TimetableGrid/.test(src) && /todo-card/.test(src), '日程表应为课程网格 + 待办层')
  assert.ok(/agenda\/layout/.test(src), '应读写待办布局位置')
  assert.ok(/overrides/.test(src), '应读写课程覆盖')

  // 待办布局：写入 / 读回 / 非法周 400
  const t9 = await j(await post('/api/todo/todos', { title: 'T9布局待办', due_at: '2026-12-08 10:00' }))
  assert.equal((await put('/api/agenda/layout', { date: '2026-12-08', todo_id: t9.id, x: 10, y: 20 })).status, 200, '保存待办位置应成功')
  const lays = await j(await fetch(`${base}/api/agenda/layout?week=2026-12-07`))
  assert.ok(lays.some(l => Number(l.todo_id) === Number(t9.id) && Number(l.x) === 10 && Number(l.y) === 20), '应读回待办位置')
  assert.equal((await fetch(`${base}/api/agenda/layout?week=bad`)).status, 400, '非法周应 400')
  assert.equal((await put('/api/agenda/layout', { date: '2026-12-08', todo_id: 999999, x: 1, y: 1 })).status, 400, '待办不存在应 400')
  await del(`/api/agenda/layout?date=2026-12-08&todo_id=${t9.id}`)
  await del(`/api/todo/todos/${t9.id}`)

  const r = await put('/api/timetable/overrides', { date: '2026-12-07', course_id: 1, section_index: 0, kind: 'room', value: '博学楼 305' })
  assert.equal(r.status, 200, '改教室应成功')
  const list = await j(await fetch(`${base}/api/timetable/overrides`))
  assert.ok(list.some(o => o.course_id === 1 && o.kind === 'room' && o.value === '博学楼 305'), '应能读回覆盖')
  assert.equal((await put('/api/timetable/overrides', { date: '2026-13-40', course_id: 1, kind: 'room', value: 'x' })).status, 400, '非法日期应 400')
  assert.equal((await put('/api/timetable/overrides', { date: '2026-12-07', course_id: 1, kind: 'bad' })).status, 400, '非法类型应 400')
  await put('/api/timetable/overrides', { date: '2026-12-07', course_id: 1, section_index: 0, kind: 'room', value: '' })

  const sa = fs.readFileSync('web/src/components/AgendaList.vue', 'utf8')
  assert.ok(/onCardClick/.test(sa) && /is-clickable/.test(sa) && !/agenda-more/.test(sa), '首页日程卡应整卡可点且不再有裸按钮')
})