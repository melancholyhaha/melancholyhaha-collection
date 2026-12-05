<template>
  <div>
    <PageHeader title="待办与 DDL" subtitle="按截止时间分组，先做今天到期的">
      <el-button type="primary" @click="openAddTodo">＋ 添加待办</el-button>
    </PageHeader>

    <div class="exam-row">
      <div v-for="e in exams" :key="e.id" class="exam-card" :class="{ soon: e.days <= 30 }">
        <div class="exam-name">{{ e.name }}</div>
        <div class="exam-days">{{ e.days < 0 ? '已考完' : `剩 ${e.days} 天` }}</div>
        <div class="exam-date">{{ e.exam_date }}</div>
        <el-button text size="small" type="danger" @click="delExam(e)">删除</el-button>
      </div>
      <div class="exam-card add-exam" @click="examOpen = true">＋ 添加考试倒计时</div>
    </div>

    <EmptyState v-if="!todos.length" text="还没有待办，先加一件今天要完成的事">
      <el-button type="primary" @click="openAddTodo">＋ 添加待办</el-button>
    </EmptyState>
    <template v-else>
      <div v-for="g in groups" :key="g.key" class="todo-group">
        <div class="group-header" :class="g.key">{{ g.label }}（{{ g.items.length }}）</div>
        <div v-for="t in g.items" :key="t.id" class="todo-item" :class="{ done: t.done }">
          <el-checkbox :model-value="!!t.done" @change="toggleTodo(t)" />
          <span class="todo-title">{{ t.title }}</span>
          <el-tag v-if="t.level !== 'none'" :type="tagType(t.level)" size="small">{{ t.text }}</el-tag>
          <span class="todo-due" :title="t.due_at">{{ humanDue(t.due_at) }}</span>
          <el-button text size="small" @click="editTodo(t)">编辑</el-button>
          <el-button text type="danger" size="small" @click="delTodo(t)">删除</el-button>
        </div>
      </div>
    </template>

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
import { get, post, put, del } from '../api'
import PageHeader from '../components/PageHeader.vue'
import EmptyState from '../components/EmptyState.vue'

const todos = ref([])
const exams = ref([])

const examOpen = ref(false)
const examForm = reactive({ name: '', exam_date: '' })
const todoEditOpen = ref(false)
const todoEditForm = reactive({ id: null, title: '', due_at: '' })
const savingTodo = ref(false)

const groups = computed(() => {
  const g = { red: [], orange: [], normal: [], none: [], done: [] }
  for (const t of todos.value) g[t.done ? 'done' : t.level].push(t)
  return [
    { key: 'red', label: '紧急（今天到期）', items: g.red },
    { key: 'orange', label: '本周内', items: g.orange },
    { key: 'normal', label: '以后', items: g.normal },
    { key: 'none', label: '无截止', items: g.none },
    { key: 'done', label: '已完成', items: g.done }
  ]
})

function tagType(level) {
  return { red: 'danger', orange: 'warning', normal: 'info', none: 'info', done: 'success' }[level] || 'info'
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

async function addTodo() {
  if (!todoEditForm.title.trim()) return ElMessage.warning('请填写标题')
  await post('/api/todo/todos', { title: todoEditForm.title, due_at: todoEditForm.due_at || null })
  todoEditOpen.value = false
  ElMessage.success('已添加')
  loadPage()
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
</style>