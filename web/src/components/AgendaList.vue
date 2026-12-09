<template>
  <div class="card home-card agenda-card" :class="{ 'is-clickable': $route.path !== '/agenda' }" @click="onCardClick">
    <div class="card-title">
      <span class="home-card__head"><el-icon><Calendar /></el-icon> 今日日程</span>
      <span class="agenda-head">
        <span v-if="items.length" class="pill">{{ items.length }} 项</span>

        <button v-if="manual" type="button" class="agenda-reset" @click="resetOrder">恢复时间顺序</button>
      </span>
    </div>

    <div ref="bodyRef" class="agenda-body" @contextmenu.prevent="onBlankContext" @dragover.prevent>
      <ul v-if="items.length" class="agenda-list">
        <li
          v-for="it in items"
          :key="it.key"
          class="agenda-row"
          :class="{
            'is-ongoing': it.type === 'course' && it.state === 'ongoing',
            'is-dragover': dragOverKey === it.key,
            'is-dragging': dragKey === it.key
          }"
          draggable="true"
          @dragstart="onDragStart($event, it)"
          @dragover.prevent="onDragOver($event, it)"
          @dragleave="dragOverKey = dragOverKey === it.key ? null : dragOverKey"
          @drop.prevent="onDrop(it)"
          @dragend="onDragEnd"
          @contextmenu.prevent.stop="onItemContext($event, it)"
        >
          <span
            class="agenda-dot"
            :class="[it.type, it.state]"
            :title="it.type === 'todo' ? '点击完成' : ''"
            @click.stop="it.type === 'todo' && toggleTodo(it)"
          >{{ it.type === 'todo' && it.state === 'done' ? '✓' : '' }}</span>

          <span class="agenda-time">{{ it.start || '--:--' }}</span>

          <span class="agenda-main">
            <span class="agenda-title" :class="{ 'is-done': it.type === 'todo' && it.state === 'done' }">{{ it.title }}</span>
            <span v-if="it.sub" class="agenda-sub">{{ it.sub }}</span>
          </span>

          <span class="agenda-side">
            <span v-if="it.type === 'course' && it.state === 'ongoing'" class="agenda-tag is-brand">进行中</span>
            <span v-else-if="it.type === 'todo' && it.overdue" class="agenda-tag is-danger">已逾期</span>
            <span v-else-if="it.type === 'todo' && it.level === 'red'" class="agenda-tag is-warn">今天截止</span>
            <span v-else-if="it.type === 'course' && it.state === 'done'" class="agenda-tag">已结束</span>
          </span>
        </li>
      </ul>
      <p v-else class="muted agenda-empty">今天没有课程和紧急待办</p>
    </div>

    <!-- 右键菜单 -->
    <Teleport to="body">
      <div v-if="ctx.show" class="ctx-mask" @click="closeCtx" @contextmenu.prevent="closeCtx"></div>
      <div v-if="ctx.show" class="ctx-menu" :style="{ left: ctx.x + 'px', top: ctx.y + 'px' }" @click.stop>
        <template v-if="ctx.item">
          <template v-if="ctx.item.type === 'course'">
            <div class="ctx-item" @click="openCourseDetail">查看详情</div>
            <div class="ctx-item" @click="gotoTimetable">去课表编辑</div>
          </template>
          <template v-else>
            <div class="ctx-item" @click="ctxToggleDone">{{ ctx.item.state === 'done' ? '取消完成' : '标记完成' }}</div>
            <div class="ctx-item" @click="openTodoEdit">编辑</div>
            <div class="ctx-item danger" @click="removeTodo">删除待办</div>
          </template>
        </template>
        <template v-else>
          <div class="ctx-item" @click="openAddAt">＋ 在这里添加待办</div>
        </template>
      </div>
    </Teleport>

    <!-- 添加 / 编辑待办 -->
    <el-dialog v-model="form.open" :title="form.id ? '编辑待办' : '添加待办'" width="min(380px, 92vw)" align-center append-to-body>
      <el-form label-width="64px" @submit.prevent>
        <el-form-item label="内容">
          <el-input v-model="form.title" placeholder="待办内容" @keyup.enter="saveTodo" />
        </el-form-item>
        <el-form-item label="截止">
          <el-date-picker
            v-model="form.due"
            type="datetime"
            placeholder="选择日期时间"
            format="YYYY-MM-DD HH:mm"
            value-format="YYYY-MM-DD HH:mm"
            style="width: 100%"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button size="small" @click="form.open = false">取消</el-button>
        <el-button type="primary" size="small" :loading="form.saving" @click="saveTodo">保存</el-button>
      </template>
    </el-dialog>

    <!-- 课程详情 -->
    <el-dialog v-model="detail.open" title="课程详情" width="min(360px, 92vw)" align-center append-to-body>
      <div class="detail">
        <div class="detail__name">{{ detail.name }}</div>
        <div class="detail__row">时间：{{ detail.time }}</div>
        <div class="detail__row">教室：{{ detail.classroom || '待定' }}</div>
        <div class="detail__row">老师：{{ detail.teacher || '未填' }}</div>
      </div>
      <template #footer>
        <el-button size="small" @click="detail.open = false">关闭</el-button>
        <el-button type="primary" size="small" @click="gotoTimetable">去课表编辑</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { reactive, ref, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Calendar } from '@element-plus/icons-vue'
import { get, post, put, del } from '../api'

const router = useRouter()

function onCardClick(e) {
  if (router.currentRoute.value.path === '/agenda') return
  if (e.target.closest('.agenda-dot, .agenda-row, button, a, input, .el-icon')) return
  router.push('/agenda')
}

const pad = n => String(n).padStart(2, '0')
function todayStr(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const date = ref(todayStr())

const items = ref([])
const manual = ref(false)
const dragKey = ref(null)
const dragOverKey = ref(null)
const bodyRef = ref(null)

async function load() {
  try {
    const r = await get(`/api/agenda/today?date=${date.value}`)
    items.value = r.items || []
    manual.value = !!r.manual
  } catch {
    ElMessage.error('日程加载失败')
  }
}

onMounted(load)

// ---------- 拖动排序 ----------
let saveTimer = null
let snapshot = null
let snapshotManual = false

function onDragStart(e, it) {
  dragKey.value = it.key
  e.dataTransfer.effectAllowed = 'move'
  try { e.dataTransfer.setData('text/plain', it.key) } catch { /* ignore */ }
}

function onDragOver(e, it) {
  e.dataTransfer.dropEffect = 'move'
  if (it.key !== dragKey.value) dragOverKey.value = it.key
}

function onDragEnd() {
  dragKey.value = null
  dragOverKey.value = null
}

function onDrop(target) {
  const fromKey = dragKey.value
  dragOverKey.value = null
  dragKey.value = null
  if (!fromKey || fromKey === target.key) return
  const from = items.value.findIndex(x => x.key === fromKey)
  const to = items.value.findIndex(x => x.key === target.key)
  if (from < 0 || to < 0) return
  snapshot = items.value.slice()
  snapshotManual = manual.value
  const next = items.value.slice()
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  items.value = next
  manual.value = true
  scheduleSave()
}

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(async () => {
    try {
      await put('/api/agenda/order', { date: date.value, items: items.value.map(x => x.key) })
    } catch {
      if (snapshot) items.value = snapshot
      manual.value = snapshotManual
      ElMessage.error('顺序没保存成功')
    }
  }, 500)
}

async function resetOrder() {
  try {
    await del(`/api/agenda/order?date=${date.value}`)
    await load()
  } catch {
    ElMessage.error('恢复失败')
  }
}

// ---------- 待办完成 ----------
async function toggleTodo(it) {
  const nextDone = it.state !== 'done'
  try {
    await put(`/api/todo/todos/${it.id}`, { done: nextDone })
    window.dispatchEvent(new CustomEvent('todos:changed'))
    if (nextDone) {
      it.state = 'done'
      ElMessage.success('完成！')
      setTimeout(load, 400)
    } else {
      await load()
    }
  } catch {
    ElMessage.error('操作失败')
  }
}

// ---------- 右键菜单 ----------
const ctx = reactive({ show: false, x: 0, y: 0, item: null })

function clampMenu(x, y) {
  const w = 170
  const h = 46 * 3
  const vw = window.innerWidth
  const vh = window.innerHeight
  return { x: Math.max(8, Math.min(x, vw - w - 8)), y: Math.max(8, Math.min(y, vh - h - 8)) }
}

function onBlankContext(e) {
  const p = clampMenu(e.clientX, e.clientY)
  ctx.item = null
  ctx.x = p.x
  ctx.y = p.y
  ctx.show = true
  ctx.blankTime = timeFromY(e.clientY)
}

function onItemContext(e, it) {
  const p = clampMenu(e.clientX, e.clientY)
  ctx.item = it
  ctx.x = p.x
  ctx.y = p.y
  ctx.show = true
}

function closeCtx() {
  ctx.show = false
  ctx.item = null
}

// 右键 y 位置 → 08:00~22:00 线性映射，取整到 30 分钟
function timeFromY(clientY) {
  const el = bodyRef.value
  let ratio = 0.3
  if (el) {
    const r = el.getBoundingClientRect()
    ratio = (clientY - r.top) / Math.max(1, r.height)
  }
  ratio = Math.max(0, Math.min(1, ratio))
  const startMin = 8 * 60
  const total = 14 * 60
  const snapped = Math.round((startMin + ratio * total) / 30) * 30
  const h = Math.floor(snapped / 60)
  const m = snapped % 60
  return `${pad(h)}:${pad(m)}`
}

function gotoTimetable() {
  closeCtx()
  router.push('/timetable')
}

const form = reactive({ open: false, id: null, title: '', due: '', saving: false })

function openAddAt() {
  const t = ctx.blankTime || '20:00'
  form.id = null
  form.title = ''
  form.due = `${date.value} ${t}`
  form.open = true
  closeCtx()
}

function openTodoEdit() {
  const it = ctx.item
  const row = it
  form.id = it.id
  form.title = it.title
  form.due = row.due || `${date.value} ${it.start || '20:00'}`
  form.open = true
  // 需要精确 due_at：从接口拿一次全量待办
  get('/api/todo/todos').then(list => {
    const hit = list.find(x => x.id === it.id)
    if (hit && hit.due_at) form.due = String(hit.due_at).replace('T', ' ').slice(0, 16)
  }).catch(() => { /* ignore */ })
  closeCtx()
}

async function saveTodo() {
  const title = form.title.trim()
  if (!title) return ElMessage.warning('写个标题')
  form.saving = true
  try {
    if (form.id) await put(`/api/todo/todos/${form.id}`, { title, due_at: form.due || null })
    else await post('/api/todo/todos', { title, due_at: form.due || null })
    ElMessage.success(form.id ? '已保存' : '已添加')
    form.open = false
    await load()
    window.dispatchEvent(new CustomEvent('todos:changed'))
  } catch {
    ElMessage.error('保存失败')
  } finally {
    form.saving = false
  }
}

function ctxToggleDone() {
  const it = ctx.item
  closeCtx()
  if (it) toggleTodo(it)
}

async function removeTodo() {
  const it = ctx.item
  closeCtx()
  if (!it) return
  try {
    await ElMessageBox.confirm(`删除待办「${it.title}」？`, '删除待办', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' })
  } catch {
    return
  }
  try {
    await del(`/api/todo/todos/${it.id}`)
    ElMessage.success('已删除')
    await load()
    window.dispatchEvent(new CustomEvent('todos:changed'))
  } catch {
    ElMessage.error('删除失败')
  }
}

const detail = reactive({ open: false, name: '', time: '', classroom: '', teacher: '' })

async function openCourseDetail() {
  const it = ctx.item
  closeCtx()
  detail.name = it.title
  detail.time = `${it.start || ''}–${it.end || ''}`
  detail.classroom = ''
  detail.teacher = ''
  detail.open = true
  try {
    const list = await get('/api/timetable/courses')
    const c = (list || []).find(x => Number(x.id) === Number(it.id))
    if (c) {
      detail.classroom = c.classroom || ''
      detail.teacher = c.teacher || ''
    }
  } catch { /* 详情失败不阻塞 */ }
}

onBeforeUnmount(() => {
  if (saveTimer) clearTimeout(saveTimer)
})
</script>

<style scoped>
.agenda-card { display: flex; flex-direction: column; max-height: 420px; }
.agenda-card.is-clickable { cursor: pointer; transition: box-shadow .18s, transform .18s; }
.agenda-card.is-clickable:hover { box-shadow: var(--sh-card-hover, 0 8px 24px rgba(16, 24, 40, .10)); }
.agenda-card.is-clickable:hover .card-title::after {
  content: '→'; margin-left: 6px; color: var(--text-3); font-weight: 400;
}
.agenda-head { display: inline-flex; align-items: center; gap: var(--s-2); }
.agenda-reset {
  border: none; background: transparent; padding: 0; cursor: pointer;
  font-size: var(--fs-12); color: var(--brand-600); transition: color .18s;
}
.agenda-reset:hover { color: var(--brand-500); text-decoration: underline; }

.agenda-body { overflow-y: auto; flex: 1; min-height: 0; margin: 0 calc(var(--s-2) * -1); }
.agenda-list { list-style: none; margin: 0; padding: 0; }

.agenda-row {
  display: flex; align-items: center; gap: var(--s-3);
  min-height: 52px;
  padding: 6px var(--s-2); border-radius: var(--r-sm);
  cursor: default; transition: background .18s;
  border-left: 3px solid transparent;
}
.agenda-row:hover { background: var(--bg-subtle); }
.agenda-row.is-ongoing { background: var(--brand-50); border-left-color: var(--brand-500); }
.agenda-row.is-drag-over { box-shadow: inset 0 2px 0 var(--brand-500); }
.agenda-row.is-dragging { opacity: .4; }

.agenda-dot {
  width: 20px; height: 20px; flex: 0 0 20px; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 12px; line-height: 1;
}
.agenda-dot.course { background: var(--brand-500); }
.agenda-dot.course.done { opacity: .35; }
.agenda-dot.todo {
  border: 1.5px solid var(--text-3); cursor: pointer; color: var(--bg-card);
  background: transparent; transition: border-color .18s, background .18s;
}
.agenda-dot.todo:hover { border-color: var(--brand-500); }
.agenda-dot.todo.done { border-color: var(--ok-500); background: var(--ok-500); color: #fff; }

.agenda-time {
  flex: 0 0 40px; font-size: var(--fs-12); color: var(--text-2);
  font-variant-numeric: tabular-nums;
}
.agenda-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.agenda-title { font-size: var(--fs-14); color: var(--text-1); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.agenda-title.is-done { text-decoration: line-through; color: var(--text-3); }
.agenda-sub { font-size: var(--fs-12); color: var(--text-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.agenda-side { flex: 0 0 auto; }
.agenda-tag { font-size: var(--fs-11); color: var(--text-3); }
.agenda-tag.is-brand { color: var(--brand-600); }
.agenda-tag.is-danger { color: var(--danger-500); }
.agenda-tag.is-warn { color: var(--warn-500); }
.agenda-empty { margin: var(--s-3) 0; }

/* 右键菜单 */
.ctx-mask { position: fixed; inset: 0; z-index: var(--z-mask); }
.ctx-menu {
  position: fixed; z-index: var(--z-float); min-width: 150px; padding: var(--s-1);
  background: var(--bg-card); border: 1px solid var(--border);
  border-radius: var(--r-sm); box-shadow: var(--sh-pop);
}
.ctx-item { padding: 8px 12px; font-size: var(--fs-13); border-radius: var(--r-xs); cursor: pointer; color: var(--text-1); }
.ctx-item:hover { background: var(--bg-hover); }
.ctx-item.danger { color: var(--danger-500); }

.detail__name { font-size: var(--fs-16); font-weight: 650; color: var(--text-1); margin-bottom: var(--s-2); }
.detail__row { font-size: var(--fs-13); color: var(--text-2); line-height: 1.9; }

@media (max-width: 767px) {
  .agenda-time { flex-basis: 40px; }
}
</style>