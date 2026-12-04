import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-m1-'))
process.env.DATA_DIR = tmp

const { createApp } = await import('../server/index.js')
const { closeDb } = await import('../server/db/index.js')
const tt = await import('../server/services/timetable.js')
const ai = await import('../server/services/ai.js')

const server = createApp().listen(0)
const base = `http://127.0.0.1:${server.address().port}`
after(() => { server.close(); closeDb() })

const j = r => r.json()
const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const put = (p, body) => fetch(base + p, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

test('A4: 分号分隔格式解析', () => {
  const d = tt.parseTimetableText('高等数学; 周一; 08:00-09:40; A101; 张三老师; 1-16周')
  assert.equal(d.length, 1)
  assert.equal(d[0].name, '高等数学')
  assert.equal(d[0].weekday, 1)
  assert.equal(d[0].startTime, '08:00')
  assert.equal(d[0].endTime, '09:40')
  assert.equal(d[0].classroom, 'A101')
  assert.equal(d[0].teacher, '张三老师')
  assert.equal(d[0].weekStart, 1)
  assert.equal(d[0].weekEnd, 16)
})

test('A4: 空格分隔 + 节次格式解析（第3-4节 → 10:00-11:40）', () => {
  const d = tt.parseTimetableText('大学英语 第3-4节 星期三 单周 教二楼201 李教授')
  assert.equal(d.length, 1)
  assert.equal(d[0].weekday, 3)
  assert.equal(d[0].startTime, '10:00')
  assert.equal(d[0].endTime, '11:40')
  assert.equal(d[0].weekType, 'odd')
  assert.equal(d[0].classroom, '教二楼201')
  assert.equal(d[0].teacher, '李教授')
})

test('A4: 竖线分隔 + 点分隔时间 + B203 教室', () => {
  const d = tt.parseTimetableText('数据结构|周三|14:00-15:40|单周|B203')
  assert.equal(d.length, 1)
  assert.equal(d[0].weekType, 'odd')
  assert.equal(d[0].classroom, 'B203')
  const d2 = tt.parseTimetableText('体育课 周五 8点-9点30 操场')
  assert.equal(d2[0].startTime, '08:00')
  assert.equal(d2[0].endTime, '09:30')
})

test('A4: 无法识别星期的行返回 raw 不丢弃', () => {
  const d = tt.parseTimetableText('这只是随便一行文字\n没有课表信息')
  assert.equal(d.length, 2)
  assert.ok(d.every(x => x.confidence === 'low' && x.warnings.includes('无法解析')))
})

test('A3 核心: 时间重叠冲突 / 单双周语义 / 部分周次重叠冲突', () => {
  const a = { id: 1, name: '甲', weekday: 1, start_time: '08:00', end_time: '09:40', week_type: 'all', week_start: 1, week_end: 20 }
  const b = { id: 2, name: '乙', weekday: 1, start_time: '09:00', end_time: '10:30', week_type: 'all', week_start: 1, week_end: 20 }
  const c = { id: 3, name: '丙', weekday: 1, start_time: '09:00', end_time: '10:30', week_type: 'even', week_start: 1, week_end: 16 }
  const d = { id: 4, name: '丁', weekday: 2, start_time: '08:00', end_time: '09:40', week_type: 'all', week_start: 1, week_end: 20 }
  const e = { id: 5, name: '戊', weekday: 1, start_time: '10:00', end_time: '11:40', week_type: 'all', week_start: 6, week_end: 16 }
  const f = { id: 6, name: '己', weekday: 1, start_time: '09:00', end_time: '10:30', week_type: 'odd', week_start: 1, week_end: 16 }
  // b(全周) 与 a 直接重叠、c 偶数周撞、e 第6-8周撞 → 3 个冲突
  assert.equal(tt.findConflictsFor(b, [a, c, d, e]).length, 3)
  // c(双周) 与 a/b/e(全周) 冲突，与 f(单周) 交错不冲突 → 3 个冲突
  assert.equal(tt.findConflictsFor(c, [a, b, d, e, f]).length, 3)
  // 不同星期不冲突
  assert.equal(tt.findConflictsFor(d, [a, b, c, e]).length, 0)
})

test('周次计算与单双周过滤', () => {
  assert.equal(tt.computeWeekNumber('2026-11-30', new Date('2026-11-30T12:00:00')), 1)
  assert.equal(tt.computeWeekNumber('2026-11-30', new Date('2026-12-07T12:00:00')), 2)
  assert.equal(tt.computeWeekNumber('', new Date()), null)
  const courses = [
    { name: '单周课', week_type: 'odd', week_start: 1, week_end: 4 },
    { name: '双周课', week_type: 'even', week_start: 1, week_end: 4 },
    { name: '全周课', week_type: 'all', week_start: 1, week_end: 3 }
  ]
  const w1 = tt.filterWeekCourses(courses, 1)
  assert.deepEqual(w1.map(c => c.name).sort(), ['全周课', '单周课'])
  const w2 = tt.filterWeekCourses(courses, 2)
  assert.equal(w2.length, 2)
  assert.ok(w2.some(c => c.name === '双周课'))
  assert.ok(w2.some(c => c.name === '全周课'))
  assert.ok(!w2.some(c => c.name === '单周课'))
  assert.equal(tt.totalPeriods(courses), 2 + 2 + 3)
})

test('A3: 课程 CRUD + 冲突 409 + force 保存 + 提醒同步', async () => {
  await put('/api/settings', { semesterStart: '2026-11-30', leadMinutes: 15 })
  const r1 = await j(await post('/api/timetable/courses', { name: '高等数学', weekday: 1, startTime: '08:00', endTime: '09:40', weekStart: 1, weekEnd: 16, weekType: 'all' }))
  assert.ok(r1.id > 0)
  // 同时间再上一门 → 409
  const r2 = await post('/api/timetable/courses', { name: '线性代数', weekday: 1, startTime: '09:00', endTime: '10:30', weekStart: 1, weekEnd: 16, weekType: 'all' })
  assert.equal(r2.status, 409)
  const body = await j(r2)
  assert.ok(body.conflicts.length >= 1)
  assert.match(body.conflicts[0].name, /高等数学/)
  // force 保存
  const r3 = await j(await post('/api/timetable/courses', { name: '线性代数', weekday: 1, startTime: '09:00', endTime: '10:30', weekStart: 1, weekEnd: 16, weekType: 'all', force: true }))
  assert.ok(r3.id > 0)
  // 上课提醒已注册
  const reminders = await j(await fetch(`${base}/api/reminders`))
  const cr = reminders.filter(r => r.type === 'course')
  assert.equal(cr.length, 2)
  assert.match(cr[0].title, /上课：/)
  assert.equal(cr[0].lead_minutes, 15)
  assert.deepEqual(cr[0].rule.weekdays, [1])
  // PUT 更新时间（与线代撞节需 force）→ 提醒同步
  await put(`/api/timetable/courses/${r1.id}`, { startTime: '10:00', endTime: '11:40', force: true })
  const reminders2 = await j(await fetch(`${base}/api/reminders`))
  const cr2 = reminders2.find(r => r.ref_id === r1.id)
  assert.equal(cr2.rule.time, '10:00')
  // DELETE → 提醒消失
  await fetch(`${base}/api/timetable/courses/${r3.id}`, { method: 'DELETE' })
  const reminders3 = await j(await fetch(`${base}/api/reminders`))
  assert.equal(reminders3.filter(r => r.type === 'course').length, 1)
})

test('A6 前置: 上课前 15 分钟生成 pending 提醒', async () => {
  const list = await j(await fetch(`${base}/api/reminders`))
  const course = list.find(r => r.type === 'course')
  const hhmm = course.rule.time
  const [H, M] = hhmm.split(':').map(Number)
  const fireDate = new Date(2026, 11, 7, H, M - 5)   // 周一 2026-12-07，比提醒时刻晚 5 分钟（在窗口内）
  const p = await j(await fetch(`${base}/api/reminders/pending?now=${fireDate.toISOString()}`))
  assert.ok(p.unacked.some(u => u.type === 'course' && u.title.includes('上课')), JSON.stringify(p.unacked))
  for (const u of p.unacked) await post(`/api/reminders/ack/${u.logId}`, {})
})

test('GET /week: 周次过滤 + 统计', async () => {
  const w = await j(await fetch(`${base}/api/timetable/week?date=2026-11-30`))
  assert.equal(w.week, 1)
  assert.ok(w.stats.totalPeriods >= 1)
  assert.ok(Array.isArray(w.courses))
  const w20 = await j(await fetch(`${base}/api/timetable/week?date=2027-04-05`))
  assert.equal(w20.courses.length, 0)   // 20 周超出 1-16
})

test('A4 API: parse-text 返回草稿含冲突标记', async () => {
  await post('/api/timetable/courses', { name: '基线课', weekday: 1, startTime: '08:00', endTime: '09:40', weekStart: 1, weekEnd: 16, weekType: 'all', force: true })
  const d = await j(await post('/api/timetable/parse-text', { text: '冲突课; 周一; 08:30-09:30; 1-16周' }))
  assert.equal(d.items.length, 1)
  assert.ok(d.items[0].conflicts.length >= 1, JSON.stringify(d.items[0]))
})

test('A4 API: import-drafts 冲突跳过 / force 全部入库', async () => {
  const text = '新课程甲; 周三; 08:00-09:40; 1-16周\n冲突课程乙; 周一; 08:00-09:40; 1-16周'
  const drafts = (await j(await post('/api/timetable/parse-text', { text }))).items
  assert.equal(drafts.length, 2)
  const r1 = await j(await post('/api/timetable/import-drafts', { drafts, force: false }))
  assert.equal(r1.imported, 1, JSON.stringify(r1))
  assert.equal(r1.skipped.length, 1)
  assert.equal(r1.skipped[0].draft.name, '冲突课程乙')
  const r2 = await j(await post('/api/timetable/import-drafts', { drafts: [drafts[1]], force: true }))
  assert.equal(r2.imported, 1)
  const courses = await j(await fetch(`${base}/api/timetable/courses`))
  assert.ok(courses.some(c => c.name === '新课程甲'))
  assert.ok(courses.some(c => c.name === '冲突课程乙'))
})

test('A5: 截图 AI 解析（mock 大模型）', async () => {
  await put('/api/settings', { aiKey: 'fake-key', aiBaseUrl: 'https://mock/v4', aiModel: 'glm-4v' })
  const mockCourses = [
    { name: '操作系统', weekday: 2, startTime: '10:00', endTime: '11:40', weekType: 'all', weekStart: 1, weekEnd: 16, classroom: '机房3', teacher: '王老师' }
  ]
  ai._setFetcher(async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: '```json\n' + JSON.stringify(mockCourses) + '\n```' } }] }) }))
  const r = await j(await post('/api/timetable/parse-image', { image: 'data:image/png;base64,iVBORw0KGgo=' }))
  assert.equal(r.length, 1)
  assert.equal(r[0].name, '操作系统')
  assert.equal(r[0].weekday, 2)
  // 无 key → 400
  await put('/api/settings', { aiKey: '' })
  const r2 = await post('/api/timetable/parse-image', { image: 'data:image/png;base64,iVBORw0KGgo=' })
  assert.equal(r2.status, 400)
  ai._resetFetcher()
})