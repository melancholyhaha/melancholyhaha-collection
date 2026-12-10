<template>
  <div>
    <PageHeader title="日程表">
      <template #default>
        <div class="ag-bar">
          <el-button text :disabled="!!total && week <= 1" @click="shift(-1)">‹</el-button>
          <span class="ag-week">第 {{ week ?? '-' }} 周<template v-if="total"> / 共 {{ total }} 周</template></span>
          <el-button text :disabled="!!total && week >= total" @click="shift(1)">›</el-button>
          <el-button text @click="goThisWeek">回到本周</el-button>
        </div>
      </template>
    </PageHeader>

    <div class="ag-toolbar">
      <RemoteSearch placeholder="搜索本页课程或待办" scope="agenda" :panel="false" @hits="onHits" />
    </div>

    <!-- 桌面：7 列 × 节次网格 -->
    <div v-if="!isMobile && !outOfTerm" class="card ag-grid">
      <TimetableGrid
        :courses="decoratedCourses"
        :periods="periods"
        :week-dates="weekDates"
        :today-weekday="todayWeekday"
        :highlight-ids="searchIds"
        :row-h="92"
        readonly
        @card-context="openCourseCtx"
        @blank-context="openBlankCtx"
      >
        <template #overlay>
          <div class="todo-layer">
            <div v-for="(d, di) in weekDates" :key="di" class="todo-col">
              <div
                v-for="t in todosOf(di + 1)"
                :key="t.id"
                class="todo-card"
                :class="{ 'is-done': t.done, 'is-search-hit': searchIds.includes(t.id) }"
                :style="{ top: t.y + '%' }"
                @pointerdown="onDown($event, t)"
                @contextmenu.prevent="openTodoCtx($event, t)"
              >
                <span class="todo-card__dot" :class="{ on: t.done }" @pointerdown.stop @click.stop="toggleTodo(t)"></span>
                <span class="todo-card__title" :class="{ 'is-long': (t.title || '').length > 24 }">{{ t.title }}</span>
              </div>
            </div>
          </div>
        </template>
      </TimetableGrid>
    </div>

    <div v-else-if="!isMobile && outOfTerm" class="card ag-empty">
      <p class="ag-empty__title">这学期已经结束了（共 {{ total }} 周）</p>
      <el-button text @click="goThisWeek">回到本学期最后一周</el-button>
    </div>

    <!-- 手机：当天时间轴 + 待办排序 -->
    <div v-else class="ag-mobile">
      <div class="ag-mbar">
        <el-button text :disabled="!!total && week <= 1" @click="shift(-1)">‹</el-button>
        <div class="ag-mdays">
          <button
            v-for="(wd, i) in weekDates"
            :key="i"
            type="button"
            class="ag-mday"
            :class="{ on: mobileDay === i + 1, today: todayWeekday === i + 1 }"
            @click="mobileDay = i + 1"
          >
            <span class="ag-mday__dow">周{{ DOW[i] }}</span>
            <span class="ag-mday__num">{{ wd.dateNum }}</span>
          </button>
        </div>
        <el-button text :disabled="!!total && week >= total" @click="shift(1)">›</el-button>
      </div>

      <div class="card ag-timeline">
        <div
          v-for="c in mobileCourses"
          :key="c.id + '-' + (c.sectionIndex ?? 0)"
          class="ag-tl-row"
          :class="{ 'is-skip': c._skip }"
          @contextmenu.prevent="openCourseCtx($event, c)"
        >
          <span class="ag-tl-time">{{ c.start_time }}</span>
          <span class="ag-tl-line" :style="{ background: c.color || 'var(--brand-500)' }" />
          <div class="ag-tl-main">
            <div class="ag-tl-name">{{ c.name }}</div>
            <div class="ag-tl-meta">{{ c._room || '教室待定' }}</div>
          </div>
        </div>
        <p v-if="!mobileCourses.length" class="muted ag-empty-line">这天没有课</p>
      </div>

      <div class="card ag-mtodo">
        <div class="card-title">
          <span>这天待办</span>
          <span class="muted">上下按钮可调整顺序</span>
        </div>
        <div class="ag-mtodo-list">
          <div v-for="t in mobileTodos" :key="t.id" class="ag-mtodo-row" :class="{ 'is-done': t.done }">
            <span class="todo-card__dot" :class="{ on: t.done }" @click="toggleTodo(t)"></span>
            <span class="ag-mtodo-title">{{ t.title }}</span>
            <span class="ag-mtodo-acts">
              <el-button text size="small" @click="moveTodo(t, -1)">↑</el-button>
              <el-button text size="small" @click="moveTodo(t, 1)">↓</el-button>
            </span>
          </div>
          <p v-if="!mobileTodos.length" class="muted ag-empty-line">这天没有待办</p>
        </div>
      </div>
    </div>

    <!-- 右键菜单 -->
    <Teleport to="body">
      <div v-if="ctx.show" class="ctx-mask" @click="closeCtx" @contextmenu.prevent="closeCtx"></div>
      <div v-if="ctx.show" class="ctx-menu" :style="{ left: ctx.x + 'px', top: ctx.y + 'px' }" @click.stop>
        <template v-if="ctx.kind === 'course'">
          <div class="ctx-item" @click="openRoomDialog">改教室…</div>
          <div class="ctx-item danger" @click="markSkip">这次不去</div>
        </template>
        <template v-else-if="ctx.kind === 'todo'">
          <div class="ctx-item" @click="ctxToggleTodo">{{ ctx.todo?.done ? '取消完成' : '标记完成' }}</div>
          <div class="ctx-item danger" @click="removeTodo">删除待办</div>
        </template>
        <template v-else>
          <div class="ctx-item" @click="openAddAt">＋ 在这里添加待办</div>
        </template>
      </div>
    </Teleport>

    <!-- 改教室 -->
    <el-dialog v-model="roomOpen" title="改教室" width="min(360px, 92vw)" align-center>
      <el-input v-model="roomValue" placeholder="如 博学楼 305" @keyup.enter="saveRoom" />
      <template #footer>
        <el-button @click="roomOpen = false">取消</el-button>
        <el-button type="primary" @click="saveRoom">保存</el-button>
      </template>
    </el-dialog>

    <!-- 添加待办 -->
    <el-dialog v-model="addOpen" title="在这里添加待办" width="min(360px, 92vw)" align-center>
      <el-input v-model="addForm.title" placeholder="待办内容" @keyup.enter="saveAdd" />
      <p class="muted ag-add-hint">{{ addForm.date }} · 位置 {{ Math.round(addForm.x) }}% / {{ Math.round(addForm.y) }}%</p>
      <template #footer>
        <el-button @click="addOpen = false">取消</el-button>
        <el-button type="primary" :loading="addForm.saving" @click="saveAdd">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import TimetableGrid from '../components/TimetableGrid.vue'
import RemoteSearch from '../components/RemoteSearch.vue'
import { useBreakpoint } from '../composables/useBreakpoint'
import { get, post, put, del } from '../api'

const { isMobile } = useBreakpoint()
const route = useRoute()
const DOW = ['一', '二', '三', '四', '五', '六', '日']

const pad = n => String(n).padStart(2, '0')
const offsetWeeks = ref(0)
const week = ref(null)
const total = ref(null)
const outOfTerm = ref(false)
const courses = ref([])
const periods = ref([])
const overrides = ref([])
const layout = ref([])
const todos = ref([])
const todoCards = ref([])
const searchIds = ref([])
const mobileDay = ref(1)

function mondayOf(offset) {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  const wd = d.getDay() === 0 ? 7 : d.getDay()
  d.setDate(d.getDate() - (wd - 1) + offset * 7)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const mondayKey = computed(() => mondayOf(offsetWeeks.value))

const weekDates = computed(() => {
  const base = new Date(`${mondayKey.value}T00:00:00`)
  const out = []
  for (let i = 0; i < 7; i++) {
    const d = new Date(base)
    d.setDate(base.getDate() + i)
    out.push({
      year: d.getFullYear(),
      month: d.getMonth() + 1,
      dateNum: d.getDate(),
      key: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    })
  }
  return out
})

const todayWeekday = computed(() => {
  if (offsetWeeks.value !== 0) return 0
  const wd = new Date().getDay()
  return wd === 0 ? 7 : wd
})

function overrideOf(c, kind) {
  return overrides.value.find(o =>
    Number(o.course_id) === Number(c.id) &&
    Number(o.section_index ?? 0) === Number(c.sectionIndex ?? 0) &&
    o.kind === kind
  )
}
function roomOf(c) { return overrideOf(c, 'room')?.value || c.classroom || '教室待定' }
function isSkip(c) { return !!overrideOf(c, 'skip') }
function dateOf(weekday) { return weekDates.value[Number(weekday) - 1]?.key || '' }

const decoratedCourses = computed(() =>
  courses.value.map(c => ({ ...c, _room: roomOf(c), _skip: isSkip(c) }))
)

function buildTodos() {
  const layMap = new Map(layout.value.map(r => [Number(r.todo_id), r]))
  const weekKeys = weekDates.value.map(d => d.key)
  const cards = []
  const active = todos.value.filter(t => !t.done || layMap.has(Number(t.id)))
  let auto = 0
  for (const t of active) {
    const l = layMap.get(Number(t.id))
    const due = String(t.due_at || '').slice(0, 10)
    const date = l?.date || (weekKeys.includes(due) ? due : weekKeys[0])
    cards.push({
      id: Number(t.id),
      title: t.title,
      done: !!t.done,
      date,
      x: l ? Number(l.x) : 4,
      y: l ? Number(l.y) : Math.min(96, 6 + (auto++ % 8) * 11)
    })
  }
  todoCards.value = cards
}

function todosOf(weekday) {
  const key = weekDates.value[weekday - 1]?.key
  return todoCards.value.filter(t => t.date === key)
}

async function load() {
  const mk = mondayKey.value
  const [w, lay, all] = await Promise.all([
    get(`/api/timetable/week?date=${mk}`).catch(() => null),
    get(`/api/agenda/layout?week=${mk}`).catch(() => []),
    get('/api/todo/todos').catch(() => [])
  ])
  if (w) {
    week.value = w.week ?? null
    total.value = w.total ?? null
    outOfTerm.value = !!w.outOfTerm
    courses.value = w.courses || []
  }
  layout.value = Array.isArray(lay) ? lay : []
  todos.value = Array.isArray(all) ? all : []
  buildTodos()
  await loadOverrides()
}

async function loadOverrides() {
  try { overrides.value = await get('/api/timetable/overrides') } catch { overrides.value = [] }
}

function shift(delta) {
  if (total.value && week.value) {
    const next = week.value + delta
    if (next < 1 || next > total.value) return
  }
  offsetWeeks.value += delta
  load()
}

function goThisWeek() {
  if (outOfTerm.value && total.value && week.value) offsetWeeks.value += (total.value - week.value)
  else offsetWeeks.value = 0
  load()
}

watch(offsetWeeks, () => {
  if (todayWeekday.value) mobileDay.value = todayWeekday.value
})

// ---------- 待办拖动（pointer events，百分比定位） ----------
const drag = reactive({ id: null, offsetX: 0, offsetY: 0, rect: null, layerRect: null, moved: false })

function onDown(e, t) {
  if (e.button !== undefined && e.button !== 0) return
  drag.rect = e.currentTarget.parentElement.getBoundingClientRect()
  const layerEl = e.currentTarget.closest('.todo-layer')
  drag.layerRect = layerEl ? layerEl.getBoundingClientRect() : drag.rect
  drag.id = t.id
  drag.offsetX = e.clientX - drag.rect.left - (t.x / 100) * drag.rect.width
  drag.offsetY = e.clientY - drag.rect.top - (t.y / 100) * drag.rect.height
  drag.moved = false
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp, { once: true })
}

function onMove(e) {
  if (drag.id === null) return
  const t = todoCards.value.find(x => x.id === drag.id)
  if (!t) return
  const r = drag.rect
  const L = drag.layerRect || r

  // 1) 先看指针落在第几列（0-6），跨列就换日期
  const colW = Math.max(1, L.width / 7)
  const di = Math.max(0, Math.min(6, Math.floor((e.clientX - L.left) / colW)))
  const key = dateOf(di + 1)
  if (key && t.date !== key) t.date = key

  // 2) 纵向：用同一列的高度算百分比（7 列等高，r 的高度就够用）
  t.y = Math.min(96, Math.max(0, ((e.clientY - r.top - drag.offsetY) / Math.max(1, r.height)) * 100))
  drag.moved = true
}

async function onUp() {
  window.removeEventListener('pointermove', onMove)
  const t = todoCards.value.find(x => x.id === drag.id)
  drag.id = null
  if (t && drag.moved) {
    try {
      await put('/api/agenda/layout', { date: t.date, todo_id: t.id, x: Math.round(t.x), y: Math.round(t.y) })
    } catch {
      ElMessage.error('位置没保存成功')
    }
  }
}

async function toggleTodo(t) {
  try {
    await put(`/api/todo/todos/${t.id}`, { done: !t.done })
    window.dispatchEvent(new CustomEvent('todos:changed'))
  } catch { ElMessage.error('操作失败') }
}

function moveTodo(t, dir) {
  const arr = todosOf(mobileDay.value).slice().sort((a, b) => a.y - b.y)
  const i = arr.findIndex(x => x.id === t.id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= arr.length) return
  const a = arr[i]
  const b = arr[j]
  const ya = a.y, yb = b.y
  a.y = yb; b.y = ya
  put('/api/agenda/layout', { date: a.date, todo_id: a.id, x: Math.round(a.x), y: Math.round(a.y) }).catch(() => {})
  put('/api/agenda/layout', { date: b.date, todo_id: b.id, x: Math.round(b.x), y: Math.round(b.y) }).catch(() => {})
}

// ---------- 搜索命中 ----------
function onHits(hits) {
  searchIds.value = hits.map(h => Number(h.id))
  if (searchIds.value.length) {
    nextTick(() => document.querySelector('.is-search-hit')?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
  }
}

// ---------- 右键菜单 ----------
const ctx = reactive({ show: false, x: 0, y: 0, kind: null, course: null, todo: null, date: '', xPct: 4, yPct: 6 })

function clampMenu(x, y) {
  return {
    x: Math.min(x, Math.max(8, window.innerWidth - 190)),
    y: Math.min(y, Math.max(8, window.innerHeight - 120))
  }
}
function openCourseCtx(e, c) {
  e.stopPropagation()
  const p = clampMenu(e.clientX, e.clientY)
  Object.assign(ctx, { show: true, kind: 'course', course: c, todo: null, x: p.x, y: p.y })
}
function openTodoCtx(e, t) {
  const p = clampMenu(e.clientX, e.clientY)
  Object.assign(ctx, { show: true, kind: 'todo', todo: t, course: null, x: p.x, y: p.y })
}
function openBlankCtx(payload) {
  const d = weekDates.value[payload.weekday - 1]
  if (!d) return
  const p = clampMenu(payload.event?.clientX ?? 200, payload.event?.clientY ?? 200)
  Object.assign(ctx, { show: true, kind: 'blank', date: d.key, xPct: payload.x, yPct: payload.y, x: p.x, y: p.y })
}
function closeCtx() { ctx.show = false }

function openRoomDialog() {
  roomValue.value = overrideOf(ctx.course, 'room')?.value || ''
  ctx.show = false
  roomOpen.value = true
}
async function saveRoom() {
  try {
    await put('/api/timetable/overrides', {
      date: dateOf(Number(ctx.course.weekday)),
      course_id: ctx.course.id,
      section_index: ctx.course.sectionIndex ?? 0,
      kind: 'room',
      value: roomValue.value
    })
    roomOpen.value = false
    await load()
    ElMessage.success('已改教室')
  } catch { ElMessage.error('保存失败') }
}
async function markSkip() {
  try {
    await put('/api/timetable/overrides', {
      date: dateOf(Number(ctx.course.weekday)),
      course_id: ctx.course.id,
      section_index: ctx.course.sectionIndex ?? 0,
      kind: 'skip',
      value: ''
    })
    ctx.show = false
    await load()
  } catch { ElMessage.error('操作失败') }
}
function ctxToggleTodo() {
  const t = ctx.todo
  ctx.show = false
  if (t) toggleTodo(t)
}
async function removeTodo() {
  const t = ctx.todo
  ctx.show = false
  if (!t) return
  try {
    await del(`/api/todo/todos/${t.id}`)
    window.dispatchEvent(new CustomEvent('todos:changed'))
  } catch { ElMessage.error('删除失败') }
}

const roomOpen = ref(false)
const roomValue = ref('')

// ---------- 添加待办 ----------
const addOpen = ref(false)
const addForm = reactive({ title: '', date: '', x: 4, y: 6, saving: false })
function openAddAt() {
  Object.assign(addForm, { title: '', date: ctx.date, x: ctx.xPct, y: ctx.yPct })
  ctx.show = false
  addOpen.value = true
}
async function saveAdd() {
  const title = addForm.title.trim()
  if (!title) return ElMessage.warning('写个标题')
  addForm.saving = true
  try {
    const r = await post('/api/todo/todos', { title, due_at: `${addForm.date} 20:00` })
    const id = Number(r?.id ?? r?.todo_id ?? 0)
    if (id) {
      await put('/api/agenda/layout', {
        date: addForm.date,
        todo_id: id,
        x: Math.round(addForm.x),
        y: Math.round(addForm.y)
      })
    }
    addOpen.value = false
    window.dispatchEvent(new CustomEvent('todos:changed'))
  } catch {
    ElMessage.error('保存失败')
  } finally {
    addForm.saving = false
  }
}

// ---------- 手机端时间轴 ----------
const mobileCourses = computed(() =>
  decoratedCourses.value
    .filter(c => Number(c.weekday) === mobileDay.value)
    .slice()
    .sort((a, b) => String(a.start_time).localeCompare(String(b.start_time)))
)
const mobileTodos = computed(() => todosOf(mobileDay.value).slice().sort((a, b) => a.y - b.y))

watch(() => route.query.todoId, v => {
  if (!v) return
  searchIds.value = [Number(v)]
  nextTick(() => document.querySelector('.is-search-hit')?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
}, { immediate: true })

onMounted(() => {
  if (todayWeekday.value) mobileDay.value = todayWeekday.value
  load()
  get('/api/timetable/periods').then(r => { periods.value = r.periods || [] }).catch(() => {})
  window.addEventListener('todos:changed', load)
  window.addEventListener('focus', load)
})

onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onMove)
  window.removeEventListener('todos:changed', load)
  window.removeEventListener('focus', load)
})
</script>

<style scoped>
.ag-bar { display: flex; align-items: center; gap: var(--s-1); }
.ag-week { font-variant-numeric: tabular-nums; }
.ag-toolbar { margin-bottom: var(--s-3); max-width: 340px; }
.ag-grid { padding: var(--s-4); overflow-x: auto; }

/* 待办层：与网格 7 列对齐 */
.todo-layer {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: var(--s-1);
  pointer-events: none;
}
.todo-col { position: relative; min-width: 0; }
.todo-card {
  position: absolute;
  left: 3px;
  width: calc(100% - 6px);
  pointer-events: auto;
  touch-action: none;
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 7px 9px;
  border-radius: 10px;
  background: rgba(255, 255, 255, calc(var(--glass-alpha, .58) + .1));
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px dashed rgba(16, 24, 40, .22);
  box-shadow: 0 4px 14px rgba(16, 24, 40, .08);
  font-size: 13px;
  font-weight: 600;
  color: var(--text-1);
  cursor: grab;
  user-select: none;
  min-height: 30px;
  z-index: 3;
}
.todo-card.is-done .todo-card__title { text-decoration: line-through; opacity: .55; }
.todo-card.is-search-hit { outline: 2px solid var(--warn-500); outline-offset: -2px; animation: hit-pulse .9s ease 2; }
@keyframes hit-pulse { 50% { box-shadow: 0 0 0 3px rgba(245, 158, 11, .35); } }
.todo-card__dot {
  width: 13px; height: 13px; flex: 0 0 auto;
  margin-top: 2px;
  border-radius: 50%;
  border: 1.5px solid var(--text-3);
  cursor: pointer;
}
.todo-card__dot.on { background: var(--ok-500); border-color: var(--ok-500); }
.todo-card__title {
  min-width: 0;
  white-space: normal;
  word-break: break-word;
  overflow-wrap: anywhere;
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
/* 新增：超过 24 字降一号字，给到 4 行 */
.todo-card__title.is-long {
  font-size: 11.5px;
  -webkit-line-clamp: 4;
}

.ag-empty { padding: var(--s-6) var(--s-4); text-align: center; }
.ag-empty__title { font-size: var(--fs-15); font-weight: 600; color: var(--text-1); }
.ag-empty-line { margin: var(--s-3) 0; }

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
.ag-add-hint { margin: 8px 0 0; font-size: var(--fs-12); color: var(--text-3); }

/* 手机端 */
.ag-mbar { display: flex; align-items: center; gap: var(--s-1); margin-bottom: var(--s-3); }
.ag-mdays {
  flex: 1; min-width: 0; display: flex; gap: var(--s-1);
  overflow-x: auto; scrollbar-width: none;
}
.ag-mdays::-webkit-scrollbar { display: none; }
.ag-mday {
  flex: 1 0 44px; min-width: 44px; height: 52px;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  border: 1px solid transparent; border-radius: var(--r-sm);
  background: var(--bg-card); color: var(--text-2); cursor: pointer;
}
.ag-mday.on { background: var(--brand-50); border-color: var(--brand-200); color: var(--brand-600); }
.ag-mday.today .ag-mday__num { color: var(--brand-600); }
.ag-mday__dow { font-size: var(--fs-11); }
.ag-mday__num { font-size: var(--fs-14); font-weight: 650; font-variant-numeric: tabular-nums; }
.ag-timeline { padding: var(--s-3); margin-bottom: var(--s-3); }
.ag-tl-row { display: flex; align-items: stretch; gap: var(--s-3); padding: var(--s-2) 0; border-bottom: 1px solid var(--border); }
.ag-tl-row:last-child { border-bottom: none; }
.ag-tl-row.is-skip { opacity: .45; }
.ag-tl-time { flex: 0 0 48px; font-size: var(--fs-12); color: var(--text-3); font-variant-numeric: tabular-nums; }
.ag-tl-line { flex: 0 0 3px; border-radius: var(--r-full); }
.ag-tl-main { flex: 1; min-width: 0; }
.ag-tl-name { font-size: var(--fs-14); font-weight: 600; color: var(--text-1); }
.ag-tl-meta { font-size: var(--fs-12); color: var(--text-3); }
.ag-mtodo { padding: var(--s-3); }
.ag-mtodo-row { display: flex; align-items: center; gap: var(--s-2); padding: 6px 0; border-bottom: 1px solid var(--border); }
.ag-mtodo-row:last-child { border-bottom: none; }
.ag-mtodo-title { flex: 1; min-width: 0; font-size: var(--fs-13); color: var(--text-1); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ag-mtodo-row.is-done .ag-mtodo-title { text-decoration: line-through; color: var(--text-3); }
.ag-mtodo-acts { flex: 0 0 auto; display: flex; }

@media (max-width: 767px) {
  .ag-toolbar { max-width: none; }
}
</style>