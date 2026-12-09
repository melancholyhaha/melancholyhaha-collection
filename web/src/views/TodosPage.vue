<template>
  <div>
    <PageHeader title="待办与 DDL" subtitle="按紧急程度分组，逾期与今天到期会高亮">
      <el-button type="primary" @click="openAddTodo">添加待办</el-button>
    </PageHeader>

    <div class="tabs">
      <button type="button" class="tab" :class="{ 'is-on': activeTab === 'open' }" @click="activeTab = 'open'">
        进行中 <span class="tab__n">{{ openCount }}</span>
      </button>
      <button type="button" class="tab" :class="{ 'is-on': activeTab === 'done' }" @click="activeTab = 'done'">
        已完成 <span class="tab__n">{{ doneCount }}</span>
      </button>
    </div>

    <div v-if="activeTab === 'open'" class="card overview">
      <div class="overview__stat">
        <div class="stat-num">{{ statToday }}<span class="unit">项</span></div>
        <div class="stat-label">今日待办</div>
      </div>
      <div class="overview__stat">
        <div class="stat-num overview__stat--danger">{{ statOverdue }}<span class="unit">项</span></div>
        <div class="stat-label">已逾期</div>
      </div>
      <div class="overview__stat">
        <div class="stat-num">{{ statDone }}<span class="unit">项</span></div>
        <div class="stat-label">已完成</div>
      </div>
    </div>

    <SearchInput class="page-search" placeholder="搜索全部待办" remote scope="todo" hint="搜索全部待办（后端）· Ctrl+K 搜全部" @search="onSearch" />

    <div v-if="activeTab === 'open'" class="section">
      <div class="section__head">
        <span class="section__title">考试倒计时</span>
      </div>
      <div class="exam-row">
        <div
          v-for="e in exams"
          :key="e.id"
          class="card exam-card"
          :class="{ 'is-soon': e.days != null && e.days >= 0 && e.days <= 7, 'is-near': e.days != null && e.days > 7 && e.days <= 30 }"
        >
          <div class="exam-name truncate">{{ e.name }}</div>
          <div class="exam-days" :class="{ 'is-past': e.days < 0 }">
            {{ e.days == null ? '日期待定' : e.days < 0 ? '已考完' : `剩 ${e.days} 天` }}
          </div>
          <div class="exam-date muted">{{ e.exam_date }}</div>
          <el-button text size="small" type="danger" class="exam-del" @click="delExam(e)">删除</el-button>
        </div>
        <button type="button" class="exam-add" @click="examOpen = true">
          <el-icon><Plus /></el-icon>
          <span>添加考试倒计时</span>
        </button>
      </div>
    </div>

    <div v-if="activeTab === 'open'" class="card todos-panel">

      <template v-if="remoteKw">
        <div v-for="r in remoteResults" :key="r.id" class="card-list__item todo-item" :data-todo-id="r.id" @click="gotoResult(r)">
          <div class="todo-main">
            <div class="todo-title">{{ r.title }}</div>
            <div class="muted todo-sub">{{ r.subtitle }}</div>
          </div>
        </div>
        <p v-if="!remoteResults.length" class="muted empty-line">没有找到待办</p>
      </template>

      <template v-else>
      <template v-for="g in groups" :key="g.key">
        <div v-if="groupItems(g).length" class="todo-group">
          <div class="group-head">
            <span class="group-head__dot" :class="g.key" />
            <span>{{ g.label }}</span>
            <span class="pill">{{ groupItems(g).length }}</span>
          </div>

          <div class="card-list">
            <div
              v-for="t in groupItems(g)"
              :key="t.id"
              class="card-list__item todo-item"
              :data-todo-id="t.id"
              :class="{ 'is-done': t.done, 'is-target': highlightId === t.id }"
            >
              <button
                type="button"
                class="todo-check"
                :class="{ 'is-on': t.done }"
                :aria-label="t.done ? '标记为未完成' : '标记为完成'"
                :aria-pressed="!!t.done"
                @click="toggleTodo(t)"
              >
                <el-icon v-if="t.done"><Check /></el-icon>
              </button>

              <div class="todo-main">
                <div class="todo-title" :title="t.title">{{ t.title }}</div>
                <div class="todo-sub">
                  <template v-if="t.due_at">
                    <span class="todo-due" :class="dueTone(t)" :title="t.due_at">{{ humanDue(t.due_at) }}</span>
                    <span v-if="isOverdue(t)" class="todo-flag">已逾期</span>
                  </template>
                  <span v-else class="muted">无截止时间</span>
                </div>
              </div>

              <span v-if="t.level !== 'none'" class="pill" :class="levelPill(t.level)">{{ levelText(t.level) }}</span>

              <div class="todo-actions">
                <el-button text size="small" :icon="Edit" circle aria-label="编辑待办" @click="editTodo(t)" />
                <el-button text type="danger" size="small" :icon="Delete" circle aria-label="删除待办" @click="delTodo(t)" />
              </div>
            </div>
          </div>
        </div>
      </template>
      </template>

      <EmptyState
        v-if="!remoteKw && !todos.length"
        icon="List"
        title="还没有待办"
        description="添加第一条待办，把今天安排清楚"
      >
        <el-button type="primary" @click="openAddTodo">添加待办</el-button>
      </EmptyState>
      <p v-else-if="!visibleCount" class="muted empty-line">这个筛选下没有待办</p>
    </div>

    <div v-else class="card history-panel">
      <div class="history-head">
        <div class="history-head__title">完成记录</div>
        <el-date-picker
          v-model="historyMonth"
          type="month"
          value-format="YYYY-MM"
          format="YYYY 年 M 月"
          :clearable="false"
          size="small"
          @change="onMonthChange"
        />
      </div>

      <div class="history-stats">
        <div class="history-stat">
          <span class="history-stat__num">{{ doneStats.weekDone }}</span>
          <span class="history-stat__label">本周完成</span>
        </div>
        <div class="history-stat">
          <span class="history-stat__num is-danger">{{ doneStats.overdueDone }}</span>
          <span class="history-stat__label">逾期</span>
        </div>
        <div class="history-stat">
          <span class="history-stat__num is-ok">{{ doneStats.avgText }}</span>
          <span class="history-stat__label">平均提前</span>
        </div>
      </div>

      <div class="history-cols">
        <div class="history-cal">
          <el-calendar v-model="historyDate">
            <template #date-cell="{ data }">
              <div class="cal-cell">
                <span class="cal-day">{{ Number(data.day.slice(8)) }}</span>
                <span v-if="historyCounts[data.day]" class="cal-dot" :class="dotClass(historyCounts[data.day])">
                  <template v-if="historyCounts[data.day] >= 4">{{ historyCounts[data.day] }}</template>
                </span>
              </div>
            </template>
          </el-calendar>
        </div>

        <div class="history-day">
          <div class="history-day__head">
            <span class="history-day__title">{{ historyDateLabel }}</span>
            <span class="muted">{{ historyItems.length }} 条</span>
          </div>

          <EmptyState
            v-if="!historyItems.length"
            icon="Check"
            title="这天没有完成待办"
            description="点日历上有圆点的日期看看别的日子"
          />

          <div v-else class="card-list">
            <div v-for="t in historyItems" :key="t.id" class="card-list__item history-item" :data-todo-id="t.id" :class="{ 'is-target': highlightId === t.id }">
              <el-icon class="history-item__check"><Check /></el-icon>
              <div class="history-item__main">
                <div class="history-item__title">{{ t.title }}</div>
                <div class="history-item__sub">
                  <span class="history-item__done">完成于 {{ fmtTime(t.done_at) }}</span>
                  <template v-if="t.due_at">
                    <span class="history-item__sep">·</span>
                    <span :class="t.late ? 'is-danger' : 'is-ok'">{{ t.late ? '逾期完成' : '按时完成' }}</span>
                  </template>
                </div>
              </div>
              <el-button text size="small" @click="undoTodo(t)">撤销</el-button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <el-dialog v-model="todoEditOpen" :title="todoEditForm.id ? '编辑待办' : '添加待办'" width="380px">
      <el-form label-width="80px">
        <el-form-item label="标题"><el-input v-model="todoEditForm.title" /></el-form-item>
        <el-form-item label="截止时间">
          <el-date-picker v-model="todoEditForm.due_at" type="datetime" value-format="YYYY-MM-DD HH:mm" format="YYYY-MM-DD HH:mm" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="todoEditOpen = false">取消</el-button>
        <el-button type="primary" :loading="savingTodo" :disabled="savingTodo" @click="saveTodoEdit">保存</el-button>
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
import { ref, reactive, computed, watch, onMounted, nextTick } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import { Check, Delete, Edit, Plus } from '@element-plus/icons-vue'
import PageHeader from '../components/PageHeader.vue'
import EmptyState from '../components/EmptyState.vue'
import SearchInput from '../components/SearchInput.vue'
import { get, post, put, del } from '../api'

const todos = ref([])
const exams = ref([])
const activeTab = ref('open')
const showAllDone = ref(false)
const kw = ref('')


const examOpen = ref(false)
const examForm = reactive({ name: '', exam_date: '' })
const todoEditOpen = ref(false)
const todoEditForm = reactive({ id: null, title: '', due_at: '' })
const savingTodo = ref(false)

const groups = computed(() => {
  const g = { red: [], orange: [], normal: [], none: [], done: [] }
  for (const t of todos.value) g[t.done ? 'done' : t.level].push(t)
  return [
    { key: 'red', label: '紧急 · 今天到期', items: g.red },
    { key: 'orange', label: '本周内', items: g.orange },
    { key: 'normal', label: '以后', items: g.normal },
    { key: 'none', label: '无截止', items: g.none },
    { key: 'done', label: '已完成', items: g.done }
  ]
})

function levelPill(level) {
  return { red: 'pill--danger', orange: 'pill--warn', normal: '', none: '' }[level] || ''
}

function levelText(level) {
  return { red: '紧急', orange: '本周', normal: '以后' }[level] || ''
}

function pad(n) { return String(n).padStart(2, '0') }
function todayKey() {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function isOverdue(t) {
  if (t.done || !t.due_at) return false
  return String(t.due_at).slice(0, 10) < todayKey()
}

function dueTone(t) {
  if (t.done) return 'is-done'
  if (!t.due_at) return 'is-future'
  const day = String(t.due_at).slice(0, 10)
  const today = todayKey()
  if (day < today) return 'is-overdue'
  if (day === today) return 'is-today'
  return 'is-future'
}

function groupItems(g) {
  if (g.key === 'done') return []
  const k = kw.value
  return k ? g.items.filter(t => String(t.title).includes(k)) : g.items
}

const statDone = computed(() => todos.value.filter(t => t.done).length)
const statToday = computed(() => todos.value.filter(t => !t.done && String(t.due_at || '').slice(0, 10) === todayKey()).length)
const statOverdue = computed(() => todos.value.filter(t => isOverdue(t)).length)
const visibleCount = computed(() => groups.value.reduce((n, g) => n + groupItems(g).length, 0))

// ---- 已完成历史（日历视图）----
const doneCount = computed(() => todos.value.filter(t => t.done).length)
const openCount = computed(() => todos.value.filter(t => !t.done).length)

const historyDate = ref(new Date())
const historyMonth = ref(todayKey().slice(0, 7))
const historyCounts = ref({})
const historyItems = ref([])

// 搜索跳转：已完成项自动切历史并按日期定位；未完成项高亮目标行
const route = useRoute()
const router = useRouter()
const remoteKw = ref('')
const remoteResults = ref([])
async function onSearch(v, meta) {
  if (!meta?.remote) { kw.value = v; return }
  remoteKw.value = v
  if (!v) { remoteResults.value = []; return }
  try {
    remoteResults.value = await get(`/api/search?q=${encodeURIComponent(v)}&scope=todo`)
  } catch { remoteResults.value = [] }
}
function gotoResult(r) {
  router.push({ path: r.route, query: r.query || {} })
}
const highlightId = ref(null)
let highlightTimer = null
watch(() => route.query, (q) => {
  if (!q || !q.id) return
  const id = Number(q.id)
  if (String(q.done) === '1') {
    activeTab.value = 'done'
    if (q.date) {
      historyDate.value = new Date(`${q.date}T00:00:00`)
      historyMonth.value = String(q.date).slice(0, 7)
    }
  } else {
    activeTab.value = 'open'
  }
  highlightId.value = id
  nextTick(() => {
    document.querySelector(`[data-todo-id="${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  })
  if (highlightTimer) clearTimeout(highlightTimer)
  highlightTimer = setTimeout(() => { highlightId.value = null }, 2000)
}, { immediate: true })

const historyDayKey = computed(() => dateKey(historyDate.value))
const historyDateLabel = computed(() => {
  const d = historyDate.value
  const w = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()]
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 · 周${w}`
})

function dateKey(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
function dotClass(n) { return n >= 4 ? 'is-many' : n >= 2 ? 'is-mid' : 'is-few' }

async function loadHistoryDays() {
  const [y, m] = historyMonth.value.split('-').map(Number)
  const from = `${historyMonth.value}-01`
  const to = `${historyMonth.value}-${pad(new Date(y, m, 0).getDate())}`
  const rows = await get(`/api/todo/history/days?from=${from}&to=${to}`)
  const map = {}
  for (const r of rows) map[r.date] = r.count
  historyCounts.value = map
}

async function loadHistoryItems() {
  historyItems.value = await get(`/api/todo/history?date=${historyDayKey.value}`)
}

function onMonthChange(v) {
  if (!v) return
  const [y, m] = String(v).split('-').map(Number)
  historyDate.value = new Date(y, m - 1, 1)
}

function fmtTime(s) {
  if (!s) return '—'
  const d = new Date(s)
  if (Number.isNaN(d.getTime())) return String(s)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

watch(activeTab, v => {
  if (v === 'done') {
    loadHistoryDays()
    loadHistoryItems()
  }
})
watch(historyDate, d => {
  const ym = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
  if (ym !== historyMonth.value) {
    historyMonth.value = ym
    loadHistoryDays()
  }
  if (activeTab.value === 'done') loadHistoryItems()
})

function fmtDur(h) {
  const abs = Math.abs(h)
  if (abs < 1 / 60) return '0 分钟'
  if (abs < 1) return `${Math.round(abs * 60)} 分钟`
  if (abs < 24) {
    const hh = Math.floor(abs)
    const mm = Math.round((abs - hh) * 60)
    return mm ? `${hh} 小时 ${mm} 分` : `${hh} 小时`
  }
  const dd = Math.floor(abs / 24)
  const hh = Math.round(abs - dd * 24)
  return hh ? `${dd} 天 ${hh} 小时` : `${dd} 天`
}

const doneTodos = computed(() => todos.value.filter(t => t.done))
const doneStats = computed(() => {
  const done = doneTodos.value
  const now = new Date()
  const wd = now.getDay() === 0 ? 7 : now.getDay()
  const monday = new Date(now)
  monday.setHours(0, 0, 0, 0)
  monday.setDate(now.getDate() - (wd - 1))
  const weekDone = done.filter(t => t.done_at && new Date(t.done_at) >= monday).length
  const overdueDone = done.filter(t => t.deltaHours != null && t.deltaHours > 0).length
  const withDue = done.filter(t => t.deltaHours != null)
  const avgEarly = withDue.length ? withDue.reduce((s, t) => s - t.deltaHours, 0) / withDue.length : 0
  const avgText = withDue.length
    ? `${avgEarly >= 0 ? '提前' : '逾期'} ${fmtDur(Math.abs(avgEarly))}`
    : '—'
  return { weekDone, overdueDone, avgText }
})

async function undoTodo(t) {
  await put(`/api/todo/todos/${t.id}`, { done: false })
  ElMessage.success('已撤销')
  await loadPage()
  if (activeTab.value === 'done') {
    loadHistoryDays()
    loadHistoryItems()
  }
}

async function loadPage() {
  todos.value = await get('/api/todo/todos')
  exams.value = await get('/api/todo/exams')
}

function openAddTodo() {
  Object.assign(todoEditForm, { id: null, title: '', due_at: '' })
  todoEditOpen.value = true
}

// 截止时间人话格式：今天/明天/MM-DD，悬停 title 显示完整时间（本地时区，避免 toISOString UTC 错位）
function humanDue(s) {
  if (!s) return ''
  const [d, t] = String(s).split(' ')
  const p = n => String(n).padStart(2, '0')
  const fmt = dt => `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`
  const today = fmt(new Date())
  const tomorrow = fmt(new Date(Date.now() + 86400000))
  if (d === today) return `今天 ${t || ''}`.trim()
  if (d === tomorrow) return `明天 ${t || ''}`.trim()
  return `${d.slice(5)} ${t || ''}`.trim()
}

async function toggleTodo(t) {
  await put(`/api/todo/todos/${t.id}`, { done: !t.done })
  loadPage()
  window.dispatchEvent(new CustomEvent('todos:changed'))
}

async function delTodo(t) {
  await ElMessageBox.confirm(`删除「${t.title}」？`, '确认', { type: 'warning' })
  await del(`/api/todo/todos/${t.id}`)
  loadPage()
  window.dispatchEvent(new CustomEvent('todos:changed'))
}

function editTodo(t) {
  Object.assign(todoEditForm, { id: t.id, title: t.title, due_at: t.due_at || '' })
  todoEditOpen.value = true
}

async function saveTodoEdit() {
  if (!todoEditForm.title) return ElMessage.warning('标题必填')
  // 防重复提交：请求进行中禁用保存按钮
  savingTodo.value = true
  try {
    if (todoEditForm.id) {
      await put(`/api/todo/todos/${todoEditForm.id}`, { title: todoEditForm.title, due_at: todoEditForm.due_at || null })
    } else {
      // client_id 幂等键：连点两次也不会新建两条
      const cid = (window.crypto && window.crypto.randomUUID) ? window.crypto.randomUUID() : `r6-${Date.now()}-${Math.random().toString(36).slice(2)}`
      await post('/api/todo/todos', { title: todoEditForm.title, due_at: todoEditForm.due_at || null, client_id: cid })
    }
    todoEditOpen.value = false
    ElMessage.success('已保存')
    loadPage()
    window.dispatchEvent(new CustomEvent('todos:changed'))
  } finally {
    savingTodo.value = false
  }
}

async function addExam() {
  if (!examForm.name || !examForm.exam_date) return ElMessage.warning('请填写名称与日期')
  await post('/api/todo/exams', { ...examForm })
  examOpen.value = false
  examForm.name = ''; examForm.exam_date = ''
  loadPage()
}

async function delExam(e) {
  await ElMessageBox.confirm(`删除「${e.name}」倒计时？`, '确认', { type: 'warning' })
  await del(`/api/todo/exams/${e.id}`)
  loadPage()
}

onMounted(loadPage)
</script>

<style scoped>
.overview {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--s-4);
  margin-bottom: var(--s-5);
}
.overview__stat { min-width: 0; }
.overview__stat + .overview__stat {
  border-left: 1px solid var(--border);
  padding-left: var(--s-4);
}
.overview__stat--danger { color: var(--danger-500); }

.section { margin-bottom: var(--s-5); }
.section__head { margin-bottom: var(--s-2); }
.section__title { font-size: var(--fs-13); font-weight: 600; color: var(--text-2); }

.exam-row { display: flex; gap: var(--s-3); flex-wrap: wrap; }
.exam-card {
  position: relative;
  min-width: 148px;
  padding: var(--s-3) var(--s-4);
  text-align: center;
}
.exam-card.is-soon { border-color: var(--danger-500); }
.exam-card.is-near { border-color: var(--warn-500); }
.exam-name { font-size: var(--fs-14); font-weight: 600; color: var(--text-1); }
.exam-days {
  margin: var(--s-1) 0;
  font-size: var(--fs-22);
  font-weight: 700;
  color: var(--text-1);
  font-variant-numeric: tabular-nums;
}
.exam-card.is-soon .exam-days { color: var(--danger-500); }
.exam-days.is-past { color: var(--text-3); font-size: var(--fs-16); }
.exam-date { font-size: var(--fs-12); }
.exam-del { margin-top: var(--s-1); }
.exam-add {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--s-1);
  min-width: 148px;
  min-height: 118px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--r-md);
  background: transparent;
  color: var(--text-3);
  font-size: var(--fs-13);
  cursor: pointer;
  transition: border-color var(--t-fast), color var(--t-fast), background var(--t-fast);
}
.exam-add:hover { border-color: var(--brand-300); color: var(--brand-600); background: var(--brand-50); }

.todos-panel { padding: var(--s-4) var(--s-5) var(--s-5); }


.todo-group { margin-bottom: var(--s-5); }
.todo-group:last-child { margin-bottom: 0; }
.group-head {
  display: flex;
  align-items: center;
  gap: var(--s-2);
  margin-bottom: var(--s-2);
  font-size: var(--fs-13);
  font-weight: 600;
  color: var(--text-2);
}
.group-head__dot { width: 8px; height: 8px; border-radius: 50%; background: var(--text-3); }
.group-head__dot.red { background: var(--danger-500); }
.group-head__dot.orange { background: var(--warn-500); }
.group-head__dot.normal { background: var(--brand-500); }
.group-head__dot.none { background: var(--border-strong); }
.group-head__dot.done { background: var(--ok-500); }

.todo-item { display: flex; align-items: center; gap: var(--s-3); }
.todo-item.is-target,
.history-item.is-target { outline: 2px solid var(--brand-500); outline-offset: 1px; }
.todo-check {
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 1.5px solid var(--border-strong);
  border-radius: 50%;
  background: var(--bg-card);
  color: var(--bg-card);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background var(--t-fast), border-color var(--t-fast);
}
.todo-check:hover { border-color: var(--brand-500); }
.todo-check.is-on { background: var(--ok-500); border-color: var(--ok-500); }
.todo-check .el-icon { font-size: 13px; }

.todo-main { flex: 1; min-width: 0; }
.todo-title {
  font-size: var(--fs-14);
  line-height: 1.4;
  color: var(--text-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.todo-item.is-done .todo-title { text-decoration: line-through; color: var(--text-3); }
.todo-sub { display: flex; align-items: center; gap: var(--s-2); margin-top: 2px; font-size: var(--fs-12); }
.todo-due { white-space: nowrap; }
.todo-due.is-overdue { color: var(--danger-500); }
.todo-due.is-today { color: var(--warn-500); }
.todo-due.is-future, .todo-due.is-done { color: var(--text-3); }
.todo-flag { color: var(--danger-500); font-size: var(--fs-11); }
.todo-actions { display: flex; flex-shrink: 0; }
.empty-line { margin: var(--s-4) 0; text-align: center; }

/* ---------- 进行中 / 已完成 tab ---------- */
.tabs { display: flex; gap: var(--s-2); margin-bottom: var(--s-4); }
.page-search { margin-bottom: var(--s-3); }
.tab {
  display: inline-flex; align-items: center; gap: 6px; padding: 7px 16px;
  border: 1px solid var(--border); border-radius: 999px; background: var(--bg-card);
  font-size: var(--fs-13); color: var(--text-2); cursor: pointer; transition: .18s;
}
.tab.is-on { border-color: var(--brand-500); color: var(--brand-600); background: var(--brand-50); }
.tab__n { font-size: var(--fs-11); color: var(--text-3); }
.tab.is-on .tab__n { color: var(--brand-600); }

/* ---------- 已完成历史 ---------- */
.history-panel { padding: var(--s-4); }
.history-head {
  display: flex; align-items: center; justify-content: space-between;
  gap: var(--s-3); margin-bottom: var(--s-3);
}
.history-head__title { font-size: var(--fs-14); font-weight: 600; color: var(--text-1); }
.history-cols { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: var(--s-4); }
.history-cal { min-width: 0; }
.history-cal :deep(.el-calendar) { background: transparent; }
.history-cal :deep(.el-calendar__header) { padding: 6px 0; }
.history-cal :deep(.el-calendar__title) { font-size: var(--fs-13); }
.history-cal :deep(.el-calendar__body) { padding: 6px 0 0; }
.history-cal :deep(.el-calendar-table .el-calendar-day) { height: 46px; padding: 2px; }
.cal-cell {
  position: relative; display: flex; align-items: center; justify-content: center;
  height: 100%; font-size: var(--fs-12); color: var(--text-2);
}
.cal-dot {
  position: absolute; right: 5px; top: 4px; width: 6px; height: 6px;
  border-radius: 50%; background: var(--text-3);
}
.cal-dot.is-mid { background: var(--brand-500); }
.cal-dot.is-many {
  width: auto; height: 14px; min-width: 14px; padding: 0 3px;
  border-radius: 7px; background: var(--brand-600); color: #fff;
  font-size: 10px; line-height: 14px; text-align: center;
}
.history-day { min-width: 0; }
.history-day__head {
  display: flex; align-items: center; justify-content: space-between;
  gap: var(--s-2); padding-bottom: var(--s-2); margin-bottom: var(--s-2);
  border-bottom: 1px solid var(--border);
}
.history-day__title { font-size: var(--fs-13); font-weight: 600; color: var(--text-1); }
.history-stats {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--s-4); padding-bottom: var(--s-4); margin-bottom: var(--s-3);
  border-bottom: 1px solid var(--border);
}
.history-stat { display: flex; flex-direction: column; gap: 2px; }
.history-stat + .history-stat { border-left: 1px solid var(--border); padding-left: var(--s-4); }
.history-stat__num { font-size: var(--fs-18); font-weight: 650; color: var(--text-1); font-variant-numeric: tabular-nums; }
.history-stat__num.is-danger { color: var(--danger-500); }
.history-stat__num.is-ok { color: var(--ok-500); font-size: var(--fs-16); }
.history-stat__label { font-size: var(--fs-12); color: var(--text-3); }
.history-item { align-items: flex-start; }
.history-item__check { color: var(--ok-500); margin-top: 3px; flex-shrink: 0; }
.history-item__main { flex: 1; min-width: 0; }
.history-item__title { font-size: var(--fs-14); font-weight: 600; color: var(--text-1); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.history-item__sub { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; margin-top: 2px; font-size: var(--fs-12); color: var(--text-3); }
.history-item__done { color: var(--text-3); }
.history-item__sep { color: var(--border-strong); }
.is-ok { color: var(--ok-500); }
.is-danger { color: var(--danger-500); }


@media (max-width: 767px) {
  .overview { gap: var(--s-3); }
  .overview__stat + .overview__stat { padding-left: var(--s-3); }
  .todos-panel { padding: var(--s-3); }
  .tab { min-height: 44px; }
  .todo-item { flex-wrap: wrap; }
  .todo-main { flex-basis: calc(100% - 34px); }
  .todo-check { position: relative; width: 44px; height: 44px; border: 0; background: transparent; }
  .todo-check::after {
    content: ''; position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
    width: 22px; height: 22px; border: 1.5px solid var(--border-strong); border-radius: 50%;
    background: var(--bg-card);
  }
  .todo-check.is-on { background: transparent; border-color: transparent; }
  .todo-check.is-on::after { background: var(--ok-500); border-color: var(--ok-500); }
  .todo-check .el-icon { position: relative; z-index: 1; }
  .todo-actions { margin-left: auto; }
  .todo-actions .el-button { width: 44px; height: 44px; }
  .exam-card, .exam-add { flex: 1 1 40%; min-width: 0; }
  .history-cols { grid-template-columns: 1fr; }
}
</style>