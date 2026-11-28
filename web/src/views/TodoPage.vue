<template>
  <div>
    <div class="page-title">待办 · 习惯 · 专注</div>
    <el-tabs v-model="tab">
      <!-- 待办 -->
      <el-tab-pane label="待办与 DDL" name="todo">
        <div class="quick-add">
          <el-input v-model="newTitle" placeholder="要做什么" style="width: 300px" @keyup.enter="addTodo" />
          <el-date-picker v-model="newDue" type="datetime" value-format="YYYY-MM-DD HH:mm" format="YYYY-MM-DD HH:mm" placeholder="截止时间" style="width: 200px" />
          <el-button type="primary" @click="addTodo">添加</el-button>
        </div>

        <div class="exam-row">
          <div v-for="e in exams" :key="e.id" class="exam-card" :class="{ soon: e.days <= 30 }">
            <div class="exam-name">{{ e.name }}</div>
            <div class="exam-days">{{ e.days < 0 ? '已考完' : `剩 ${e.days} 天` }}</div>
            <div class="exam-date">{{ e.exam_date }}</div>
            <el-button text size="small" type="danger" @click="delExam(e)">删除</el-button>
          </div>
          <div class="exam-card add-exam" @click="examOpen = true">＋ 添加考试倒计时</div>
        </div>

        <div v-for="g in groups" :key="g.key" class="todo-group">
          <div class="group-header" :class="g.key">{{ g.label }}（{{ g.items.length }}）</div>
          <div v-for="t in g.items" :key="t.id" class="todo-item" :class="{ done: t.done }">
            <el-checkbox :model-value="!!t.done" @change="toggleTodo(t)" />
            <span class="todo-title">{{ t.title }}</span>
            <el-tag v-if="t.level !== 'none'" :type="tagType(t.level)" size="small">{{ t.text }}</el-tag>
            <span class="todo-due">{{ t.due_at || '' }}</span>
            <el-button text size="small" @click="editTodo(t)">编辑</el-button>
            <el-button text type="danger" size="small" @click="delTodo(t)">删除</el-button>
          </div>
        </div>
      </el-tab-pane>

      <!-- 习惯 -->
      <el-tab-pane label="习惯打卡" name="habit">
        <div class="quick-add">
          <el-input v-model="newHabit" placeholder="新习惯名（如：背单词）" style="width: 300px" @keyup.enter="addHabit" />
          <el-button type="primary" @click="addHabit">添加</el-button>
          <span class="preset" v-for="p in ['早起','跑步','背单词','不熬夜']" :key="p">
            <el-button size="small" round @click="newHabit = p; addHabit()">{{ p }}</el-button>
          </span>
        </div>
        <div v-for="h in habits" :key="h.id" class="habit-row">
          <div class="flex-1">
            <span class="habit-name">{{ h.name }}</span>
            <el-tag size="small" type="info">{{ schedLabel(h.schedule) }}</el-tag>
            <el-tag type="danger" size="small" v-if="h.streak > 0">🔥 连续 {{ h.streak }} 天</el-tag>
            <span class="dot-week">
              <span v-for="(c, i) in last7(h)" :key="i" class="dot" :class="{ on: c }" />
            </span>
          </div>
          <el-button :type="h.checkedToday ? 'success' : 'default'" round :disabled="!isPlannedToday(h) && !h.checkedToday" @click="toggleHabit(h)">
            {{ h.checkedToday ? '✓ 今日已打卡' : (isPlannedToday(h) ? '今日打卡' : '今日无需打卡') }}
          </el-button>
          <el-button text size="small" @click="editHabit(h)">设置</el-button>
          <el-button text type="danger" size="small" @click="delHabit(h)">删除</el-button>
        </div>
      </el-tab-pane>

      <!-- 专注 -->
      <el-tab-pane label="番茄钟" name="focus">
        <div class="focus-box">
          <el-progress type="dashboard" :percentage="percent" :color="mode === 'focus' ? '#409EFF' : '#67C23A'" :width="220" :stroke-width="14">
            <template #default>
              <div class="clock-num">{{ mmss }}</div>
              <div class="clock-mode">{{ mode === 'focus' ? '专注中' : '休息中' }}</div>
            </template>
          </el-progress>
          <div class="focus-btns">
            <el-button v-if="!running" type="primary" size="large" round @click="startTimer">{{ secondsLeft < totalSeconds ? '继续' : '开始专注' }}</el-button>
            <el-button v-else type="warning" size="large" round @click="pauseTimer">暂停</el-button>
            <el-button size="large" round @click="giveUp">放弃</el-button>
          </div>
          <div class="focus-link">
            <el-select v-model="linkTodo" clearable placeholder="关联待办（可选）" style="width: 260px">
              <el-option v-for="t in openTodos" :key="t.id" :label="t.title" :value="t.id" />
            </el-select>
          </div>
          <div class="focus-dur">
            ⏱ 自定义时长：专注 <el-input-number v-model="durations.focusMin" :min="5" :max="120" :step="5" size="small" @change="applyDurations" /> 分钟 ·
            休息 <el-input-number v-model="durations.breakMin" :min="1" :max="30" size="small" @change="applyDurations" /> 分钟
          </div>
          <div class="focus-stat">
            今日专注 <b>{{ todayFocus.count }}</b> 段 · 累计 <b>{{ todayFocus.totalMinutes }}</b> 分钟
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="todoEditOpen" title="编辑待办" width="380px">
      <el-form label-width="80px">
        <el-form-item label="标题"><el-input v-model="todoEditForm.title" /></el-form-item>
        <el-form-item label="截止时间">
          <el-date-picker v-model="todoEditForm.due_at" type="datetime" value-format="YYYY-MM-DD HH:mm" format="YYYY-MM-DD HH:mm" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="todoEditOpen = false">取消</el-button>
        <el-button type="primary" @click="saveTodoEdit">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="habitEditOpen" title="习惯详细设置" width="420px">
      <el-form label-width="90px">
        <el-form-item label="名称"><el-input v-model="habitEditForm.name" /></el-form-item>
        <el-form-item label="打卡频率">
          <el-checkbox-group v-model="habitEditForm.schedule">
            <el-checkbox v-for="(n, i) in ['周一','周二','周三','周四','周五','周六','周日']" :key="i" :value="i + 1">{{ n }}</el-checkbox>
          </el-checkbox-group>
          <div class="tip">不勾选任何天 = 每天都要打卡；非计划日不算断</div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="habitEditOpen = false">取消</el-button>
        <el-button type="primary" @click="saveHabitEdit">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="examOpen" title="添加考试倒计时" width="380px">
      <el-form label-width="80px">
        <el-form-item label="名称"><el-input v-model="examForm.name" placeholder="四六级 / 期末考" /></el-form-item>
        <el-form-item label="日期"><el-date-picker v-model="examForm.exam_date" type="date" value-format="YYYY-MM-DD" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="examOpen = false">取消</el-button>
        <el-button type="primary" @click="addExam">添加</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { get, post, put, del } from '../api'
import { restorePomodoro } from '../utils/timer-restore'

const tab = ref('todo')
const todos = ref([])
const exams = ref([])
const habits = ref([])
const newTitle = ref('')
const newDue = ref('')
const newHabit = ref('')
const examOpen = ref(false)
const examForm = reactive({ name: '', exam_date: '' })
const todoEditOpen = ref(false)
const todoEditForm = reactive({ id: null, title: '', due_at: '' })

const openTodos = computed(() => todos.value.filter(t => !t.done && t.level !== 'none'))

const groups = computed(() => {
  const g = { red: [], orange: [], normal: [], none: [], done: [] }
  for (const t of todos.value) g[t.done ? 'done' : t.level].push(t)
  return [
    { key: 'red', label: '🔴 紧急（今天到期）', items: g.red },
    { key: 'orange', label: '🟠 本周内', items: g.orange },
    { key: 'normal', label: '⚪ 以后', items: g.normal },
    { key: 'none', label: '无截止', items: g.none },
    { key: 'done', label: '✅ 已完成', items: g.done }
  ]
})

function tagType(level) {
  return { red: 'danger', orange: 'warning', normal: 'info', none: 'info', done: 'success' }[level] || 'info'
}

async function loadAll() {
  todos.value = await get('/api/todo/todos')
  exams.value = await get('/api/todo/exams')
  habits.value = await get('/api/todo/habits')
  todayFocus.value = await get('/api/todo/pomodoros/today')
}

async function addTodo() {
  if (!newTitle.value.trim()) return ElMessage.warning('请填写标题')
  await post('/api/todo/todos', { title: newTitle.value, due_at: newDue.value || null })
  newTitle.value = ''; newDue.value = ''
  loadAll()
}

async function toggleTodo(t) {
  await put(`/api/todo/todos/${t.id}`, { done: !t.done })
  loadAll()
}

async function delTodo(t) {
  await ElMessageBox.confirm(`删除「${t.title}」？`, '确认', { type: 'warning' })
  await del(`/api/todo/todos/${t.id}`)
  loadAll()
}

function editTodo(t) {
  Object.assign(todoEditForm, { id: t.id, title: t.title, due_at: t.due_at || '' })
  todoEditOpen.value = true
}

async function saveTodoEdit() {
  if (!todoEditForm.title) return ElMessage.warning('标题必填')
  await put(`/api/todo/todos/${todoEditForm.id}`, { title: todoEditForm.title, due_at: todoEditForm.due_at || null })
  todoEditOpen.value = false
  ElMessage.success('已保存')
  loadAll()
}

async function addExam() {
  if (!examForm.name || !examForm.exam_date) return ElMessage.warning('请填写名称与日期')
  await post('/api/todo/exams', { ...examForm })
  examOpen.value = false
  examForm.name = ''; examForm.exam_date = ''
  loadAll()
}

async function delExam(e) {
  await ElMessageBox.confirm(`删除「${e.name}」倒计时？`, '确认', { type: 'warning' })
  await del(`/api/todo/exams/${e.id}`)
  loadAll()
}

async function addHabit() {
  if (!newHabit.value.trim()) return ElMessage.warning('请填写习惯名')
  await post('/api/todo/habits', { name: newHabit.value })
  newHabit.value = ''
  loadAll()
}

async function toggleHabit(h) {
  await post(`/api/todo/habits/${h.id}/check`, {})
  loadAll()
}

async function delHabit(h) {
  await ElMessageBox.confirm(`删除习惯「${h.name}」及其打卡记录？`, '确认', { type: 'warning' })
  await del(`/api/todo/habits/${h.id}`)
  loadAll()
}

const habitEditOpen = ref(false)
const habitEditForm = reactive({ id: null, name: '', schedule: [] })

function schedLabel(schedule) {
  const arr = schedule || []
  if (!arr.length) return '每天'
  const names = ['一','二','三','四','五','六','日']
  return '每周' + names.filter((d, i) => arr.includes(i + 1)).join('')
}

function isPlannedToday(h) {
  const arr = h.schedule || []
  if (!arr.length) return true
  const d = new Date(); const wd = d.getDay() === 0 ? 7 : d.getDay()
  return arr.includes(wd)
}

function editHabit(h) {
  Object.assign(habitEditForm, { id: h.id, name: h.name, schedule: [...(h.schedule || [])] })
  habitEditOpen.value = true
}

async function saveHabitEdit() {
  if (!habitEditForm.name) return ElMessage.warning('名称必填')
  await put(`/api/todo/habits/${habitEditForm.id}`, { name: habitEditForm.name, schedule: habitEditForm.schedule })
  habitEditOpen.value = false
  ElMessage.success('已保存')
  loadAll()
}

function last7(h) {
  const dates = new Set(h.monthDates || [])
  const out = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i)
    const p = n => String(n).padStart(2, '0')
    out.push(dates.has(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`))
  }
  return out
}

// ---- 番茄钟 ----
const todayFocus = ref({ count: 0, totalMinutes: 0 })
const mode = ref('focus')
const secondsLeft = ref(1500)
const totalSeconds = ref(1500)
const running = ref(false)
const linkTodo = ref(null)
let timer = null
const POMO_KEY = 'lm-pomodoro'
const DUR_KEY = 'lm-pomo-durations'
const durations = reactive({ focusMin: 25, breakMin: 5 })

function saveDurations() {
  try { localStorage.setItem(DUR_KEY, JSON.stringify({ focusMin: durations.focusMin, breakMin: durations.breakMin })) } catch { /* ignore */ }
}
function loadDurations() {
  try {
    const saved = JSON.parse(localStorage.getItem(DUR_KEY) || 'null')
    if (saved?.focusMin) durations.focusMin = Math.min(120, Math.max(5, Number(saved.focusMin)))
    if (saved?.breakMin) durations.breakMin = Math.min(30, Math.max(1, Number(saved.breakMin)))
  } catch { /* ignore */ }
}
function resetFocus() {
  mode.value = 'focus'
  totalSeconds.value = durations.focusMin * 60
  secondsLeft.value = durations.focusMin * 60
}
function resetBreak() {
  mode.value = 'break'
  totalSeconds.value = durations.breakMin * 60
  secondsLeft.value = durations.breakMin * 60
}
function applyDurations() {
  saveDurations()
  if (!running.value) {
    if (mode.value === 'focus') resetFocus()
    else resetBreak()
  }
}

function savePomoState() {
  try { localStorage.setItem(POMO_KEY, JSON.stringify({ mode: mode.value, secondsLeft: secondsLeft.value, totalSeconds: totalSeconds.value, running: running.value, savedAt: Date.now() })) } catch { /* ignore */ }
}
function clearPomoState() {
  try { localStorage.removeItem(POMO_KEY) } catch { /* ignore */ }
}
function restorePomo() {
  try {
    const saved = JSON.parse(localStorage.getItem(POMO_KEY) || 'null')
    const r = restorePomodoro(saved)
    if (r) {
      mode.value = r.mode
      secondsLeft.value = r.secondsLeft
      totalSeconds.value = r.totalSeconds
      if (r.running) startTimer()
      ElMessage.info(`已恢复上次的${r.mode === 'focus' ? '专注' : '休息'}计时`)
    } else if (saved) {
      clearPomoState()
    }
  } catch { /* ignore */ }
}

const mmss = computed(() => `${String(Math.floor(secondsLeft.value / 60)).padStart(2, '0')}:${String(secondsLeft.value % 60).padStart(2, '0')}`)
const percent = computed(() => Math.round((1 - secondsLeft.value / totalSeconds.value) * 100))

async function startTimer() {
  if (running.value) return
  running.value = true
  timer = setInterval(tick, 1000)
  savePomoState()
}

function pauseTimer() {
  running.value = false
  clearInterval(timer)
  savePomoState()
}

async function tick() {
  secondsLeft.value--
  savePomoState()
  if (secondsLeft.value > 0) return
  clearInterval(timer)
  running.value = false
  if (mode.value === 'focus') {
    try {
      await post('/api/todo/pomodoros', { minutes: Math.round(totalSeconds.value / 60), todo_id: linkTodo.value })
    } catch { /* 离线容错 */ }
    ElMessage.success(`专注完成！休息 ${durations.breakMin} 分钟 🍅`)
    clearPomoState()
    resetBreak()
    running.value = true
    timer = setInterval(tick, 1000)
    savePomoState()
  } else {
    ElMessage.success('休息结束，开始下一轮专注')
    clearPomoState()
    resetFocus()
  }
  loadAll()
}

async function giveUp() {
  pauseTimer()
  clearPomoState()
  if (mode.value === 'focus' && secondsLeft.value < totalSeconds.value) {
    const doneMin = Math.round((totalSeconds.value - secondsLeft.value) / 60)
    if (doneMin >= 5) await post('/api/todo/pomodoros', { minutes: doneMin, todo_id: linkTodo.value })
  }
  resetFocus()
  loadAll()
}

onUnmounted(() => clearInterval(timer))
onMounted(() => { loadDurations(); loadAll() })
</script>

<style scoped>
.quick-add { display: flex; gap: 10px; align-items: center; margin-bottom: 16px; flex-wrap: wrap; }
.exam-row { display: flex; gap: 10px; margin-bottom: 16px; flex-wrap: wrap; }
.exam-card {
  border: 1px solid var(--el-border-color); border-radius: 10px; padding: 12px 16px;
  min-width: 130px; text-align: center; position: relative;
}
.exam-card.soon { border-color: var(--el-color-danger); }
.exam-name { font-weight: 600; }
.exam-days { font-size: 22px; color: var(--el-color-danger); font-weight: 700; margin: 4px 0; }
.exam-date { font-size: 12px; color: var(--el-text-color-secondary); }
.add-exam { color: var(--el-text-color-secondary); cursor: pointer; display: flex; align-items: center; justify-content: center; }
.todo-group { margin-bottom: 14px; }
.group-header { font-weight: 600; margin-bottom: 6px; }
.group-header.red { color: var(--el-color-danger); }
.group-header.orange { color: var(--el-color-warning); }
.todo-item {
  display: flex; align-items: center; gap: 10px; padding: 8px 10px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.todo-item.done .todo-title { text-decoration: line-through; color: var(--el-text-color-secondary); }
.todo-title { flex: 1; }
.todo-due { font-size: 12px; color: var(--el-text-color-secondary); }
.habit-row {
  display: flex; align-items: center; gap: 12px; padding: 12px 10px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.habit-name { font-weight: 600; margin-right: 10px; }
.dot-week { margin-left: 10px; display: inline-flex; gap: 4px; }
.dot { width: 10px; height: 10px; border-radius: 50%; background: var(--el-fill-color-darker); display: inline-block; }
.dot.on { background: var(--el-color-success); }
.flex-1 { flex: 1; display: flex; align-items: center; }
.preset { margin-left: 4px; }
.focus-box { display: flex; flex-direction: column; align-items: center; gap: 20px; padding: 30px 0; }
.clock-num { font-size: 42px; font-weight: 700; }
.clock-mode { color: var(--el-text-color-secondary); }
.focus-btns { display: flex; gap: 14px; }
.focus-stat { color: var(--el-text-color-secondary); }
.focus-dur { color: var(--el-text-color-secondary); display: flex; align-items: center; gap: 6px; }
.focus-stat b { color: var(--el-color-primary); }
</style>