<template>
  <div>
    <PageHeader title="待办与 DDL" subtitle="按紧急程度分组，逾期与今天到期会高亮">
      <el-button type="primary" @click="openAddTodo">添加待办</el-button>
    </PageHeader>

    <div class="card overview">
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

    <div class="section">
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

    <div class="card todos-panel">
      <div class="filters">
        <button
          v-for="op in filters"
          :key="op.key"
          type="button"
          class="filter-pill"
          :class="{ 'is-on': filter === op.key }"
          @click="filter = op.key"
        >
          {{ op.label }}
        </button>
      </div>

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
              :class="{ 'is-done': t.done }"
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
                <el-button text size="small" @click="editTodo(t)">编辑</el-button>
                <el-button text type="danger" size="small" @click="delTodo(t)">删除</el-button>
              </div>
            </div>
          </div>
        </div>
      </template>

      <EmptyState
        v-if="!todos.length"
        icon="List"
        title="还没有待办"
        description="添加第一条待办，把今天安排清楚"
      >
        <el-button type="primary" @click="openAddTodo">添加待办</el-button>
      </EmptyState>
      <p v-else-if="!visibleCount" class="muted empty-line">这个筛选下没有待办</p>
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
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Check, Plus } from '@element-plus/icons-vue'
import PageHeader from '../components/PageHeader.vue'
import EmptyState from '../components/EmptyState.vue'
import { get, post, put, del } from '../api'

const todos = ref([])
const exams = ref([])
const filter = ref('all')
const filters = [
  { key: 'all', label: '全部' },
  { key: 'open', label: '未完成' },
  { key: 'overdue', label: '逾期' },
  { key: 'done', label: '已完成' }
]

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
  if (filter.value === 'done') return g.key === 'done' ? g.items : []
  if (filter.value === 'overdue') return g.key === 'done' ? [] : g.items.filter(t => isOverdue(t))
  if (filter.value === 'open') return g.key === 'done' ? [] : g.items
  return g.items
}

const statDone = computed(() => todos.value.filter(t => t.done).length)
const statToday = computed(() => todos.value.filter(t => !t.done && String(t.due_at || '').slice(0, 10) === todayKey()).length)
const statOverdue = computed(() => todos.value.filter(t => isOverdue(t)).length)
const visibleCount = computed(() => groups.value.reduce((n, g) => n + groupItems(g).length, 0))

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
}

async function delTodo(t) {
  await ElMessageBox.confirm(`删除「${t.title}」？`, '确认', { type: 'warning' })
  await del(`/api/todo/todos/${t.id}`)
  loadPage()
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
.filters { display: flex; flex-wrap: wrap; gap: var(--s-2); margin-bottom: var(--s-4); }
.filter-pill {
  height: 30px;
  padding: 0 var(--s-3);
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--border);
  border-radius: var(--r-full);
  background: var(--bg-card);
  color: var(--text-2);
  font-size: var(--fs-12);
  cursor: pointer;
  transition: all var(--t-fast);
}
.filter-pill:hover { border-color: var(--brand-300); color: var(--brand-600); }
.filter-pill.is-on {
  background: var(--brand-50);
  border-color: var(--brand-200);
  color: var(--brand-600);
  font-weight: 600;
}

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

@media (max-width: 767px) {
  .overview { gap: var(--s-3); }
  .overview__stat + .overview__stat { padding-left: var(--s-3); }
  .overview .stat-num { font-size: var(--fs-22); }
  .todos-panel { padding: var(--s-3); }
  .todo-item { flex-wrap: wrap; }
  .todo-main { flex-basis: calc(100% - 34px); }
  .todo-actions { margin-left: auto; }
  .exam-card, .exam-add { flex: 1 1 40%; min-width: 0; }
}
</style>