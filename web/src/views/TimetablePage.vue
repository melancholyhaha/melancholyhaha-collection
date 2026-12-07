<template>
  <div>
    <PageHeader title="课表" :subtitle="headerSubtitle">
      <el-button type="primary" :icon="Plus" @click="openAdd">添加课程</el-button>
      <el-button @click="openImport('text')">粘贴导入</el-button>
      <el-button @click="openImport('image')">截图导入</el-button>
    </PageHeader>

    <div v-if="!isMobile" class="tt-toolbar">
      <div class="tt-week">
        <el-button :icon="ArrowLeft" text circle aria-label="上一周" @click="shiftWeek(-1)" />
        <div class="tt-week__text">
          <span class="tt-week__num">第 {{ view.week ?? '-' }} 周</span>
          <span class="tt-week__parity">{{ weekParity }}<template v-if="isCurrentWeek"> · 本周</template></span>
        </div>
        <el-button :icon="ArrowRight" text circle aria-label="下一周" @click="shiftWeek(1)" />
        <el-button text @click="goToday">回到本周</el-button>
      </div>
      <span class="spacer" />
      <el-date-picker
        v-model="jumpDate"
        type="date"
        size="small"
        placeholder="跳到某天"
        value-format="YYYY-MM-DD"
        class="tt-jump"
        @change="jumpTo"
      />
      <label class="tt-toggle">
        <el-switch v-model="showTodos" size="small" />
        <span>显示待办</span>
      </label>
      <div class="tt-stats">
        <span class="pill">今日还剩 {{ view.stats?.remainingToday ?? 0 }} 节</span>
        <span class="pill pill--warn">本周剩余 {{ view.stats?.remainingWeek ?? 0 }} 节</span>
        <span class="pill">本周 {{ view.stats?.weekCount ?? 0 }} 节 · 学期 {{ view.stats?.totalPeriods ?? 0 }} 课时</span>
      </div>
    </div>

    <!-- 桌面 / 平板：7 列网格 -->
    <div v-if="!isMobile" class="card tt-grid">
      <div class="tt-grid-wrap">
        <div class="tt-axis">
          <div class="axis-month">{{ monthLabel }}</div>
          <div v-for="(p, i) in periodsList" :key="i" class="axis-cell" :style="{ height: rowH + 'px' }">
            <span class="axis-num">{{ i + 1 }}</span>
            <span class="axis-time">{{ p.start }}</span>
            <span class="axis-time">{{ p.end }}</span>
          </div>
        </div>
        <div class="tt-days-grid">
          <div class="tt-date-row">
            <div v-for="(wd, di) in weekDates" :key="di" class="date-cell" :class="{ today: di + 1 === view.weekday && isCurrentWeek }">
              <div class="date-dow">{{ ['一','二','三','四','五','六','日'][di] }}</div>
              <div class="date-num">{{ wd.month }}<span class="date-num__sep">/</span><span class="date-num__day">{{ wd.dateNum }}</span></div>
            </div>
          </div>
          <div class="tt-cols" :style="{ height: periodsList.length * rowH + 'px' }">
            <div v-for="d in 7" :key="d" class="tt-col" :class="{ today: d === view.weekday && isCurrentWeek, 'drop-ok': dropWeekday === d }"
              @dragover.prevent="onDragOverCol(d, $event)" @dragleave="dropWeekday === d && (dropWeekday = null)" @drop.prevent="onDropCol(d, $event)"
              @contextmenu.prevent="onEmptyContext(d, $event)">
              <div v-if="dropCell.weekday === d" class="drop-hint" :style="{ top: dropCell.idx * rowH + 'px', height: (dragging.span || 1) * rowH + 'px' }"></div>
              <div
                v-for="c in positionedByDay(d)"
                :key="c.id + '-' + c.sectionIndex"
                class="course-card"
                :class="{ dragging: dragging.courseId === c.id }"
                draggable="true"
                :style="cardStyle(c)"
                @dragstart="onDragStart(c, $event)"
                @dragend="onDragEnd"
                @click="openEdit(c)"
                @contextmenu.prevent="onCardContext(c, $event)"
              >
                <div class="c-name clamp-2">{{ c.name }}</div>
                <div class="c-time">{{ c.start_time }}–{{ c.end_time }}<template v-if="weekTag(c)"> · {{ weekTag(c) }}</template></div>
                <div class="c-room truncate">{{ c.classroom || '教室待定' }}<template v-if="c.teacher"> · {{ c.teacher }}</template></div>
              </div>
              <template v-if="showTodos">
                <div
                  v-for="grp in todoPins(d)"
                  :key="'tp-' + grp.idx"
                  class="todo-pins"
                  :style="{ top: (grp.idx + 1) * rowH - (Math.min(grp.items.length, 2) * 24 + 6) + 'px' }"
                >
                  <div
                    v-for="t in grp.items.slice(0, 2)"
                    :key="t.id"
                    class="todo-pin"
                    :title="t.title"
                    @click.stop="openTodoPop(t)"
                  >
                    <span class="todo-pin__title">{{ t.title }}</span>
                    <span class="todo-pin__time">{{ hhmm(t.due_at) }}</span>
                  </div>
                  <div v-if="grp.items.length > 2" class="todo-pin__more" @click.stop="openTodoPop(grp.items[2])">+{{ grp.items.length - 2 }}</div>
                </div>
              </template>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 手机：当天时间轴 + 可横滑日期条 -->
    <div v-else class="tt-mobile">
      <div class="tt-mbar">
        <el-button :icon="ArrowLeft" text circle aria-label="上一周" @click="shiftWeek(-1)" />
        <div class="tt-mbar__days">
          <button
            v-for="(wd, i) in weekDates"
            :key="i"
            type="button"
            class="tt-mday"
            :class="{ 'is-on': mobileDay === i + 1, 'is-today': isCurrentWeek && todayWeekday === i + 1 }"
            @click="mobileDay = i + 1"
          >
            <span class="tt-mday__dow">周{{ ['一', '二', '三', '四', '五', '六', '日'][i] }}</span>
            <span class="tt-mday__num">{{ wd.dateNum }}</span>
          </button>
        </div>
        <el-button :icon="ArrowRight" text circle aria-label="下一周" @click="shiftWeek(1)" />
      </div>

      <div class="tt-mweek">
        <span>第 {{ view.week ?? '-' }} 周 · {{ weekParity }}</span>
        <el-button v-if="!isCurrentWeek" text size="small" @click="goToday">回到本周</el-button>
        <span class="spacer" />
        <label class="tt-toggle">
          <el-switch v-model="showTodos" size="small" />
          <span>显示待办</span>
        </label>
      </div>

      <EmptyState
        v-if="!hasAnyContent"
        icon="Calendar"
        title="本周还没有课程"
        description="可以手动添加，也可以把教务系统的课表文字或截图导入"
      >
        <el-button type="primary" :icon="Plus" @click="openAdd">添加课程</el-button>
      </EmptyState>
      <div v-else class="card tt-tl">
        <div v-if="!mobileItems.length" class="tt-tl__empty">
          <p class="muted">今天没有课，点上方添加</p>
          <el-button type="primary" :icon="Plus" @click="openAdd">添加课程</el-button>
        </div>
        <div
          v-for="item in mobileItems"
          :key="item.kind + '-' + item.id + '-' + (item.sectionIndex ?? '')"
          class="tt-tl__row"
          @click="item.kind === 'todo' ? openTodoPop(item) : openEdit(item)"
        >
          <div class="tt-tl__time">
            <span>{{ item.timeText }}</span>
            <span>{{ item.timeLabel }}</span>
          </div>
          <span class="tt-tl__line" :style="{ background: item.kind === 'todo' ? 'var(--text-3)' : (item.color || 'var(--brand-500)') }" />
          <div class="tt-tl__main">
            <div class="tt-tl__name">{{ item.kind === 'todo' ? item.title : item.name }}</div>
            <div class="tt-tl__meta">{{ item.kind === 'todo' ? '待办' : (item.classroom ? '@' + item.classroom : '教室待定') }}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- 课程右键菜单（teleport 到 body：页面级的 transform 会让 fixed 失效，菜单会飘到别处） -->
    <Teleport to="body">
      <div v-if="ctxMenu.show" class="ctx-mask" @click="closeCtx" @contextmenu.prevent="closeCtx"></div>
      <div v-if="ctxMenu.show" class="ctx-menu" :style="{ left: ctxMenu.x + 'px', top: ctxMenu.y + 'px' }" @click.stop>
        <template v-if="ctxMenu.mode === 'course'">
          <div class="ctx-item" @click="ctxEdit">修改课程</div>
          <div class="ctx-item danger" @click="ctxDelete">删除课程</div>
        </template>
        <template v-else>
          <div class="ctx-item" @click="ctxAddTodoHere">在这里加待办</div>
        </template>
      </div>
    </Teleport>

    <!-- 待办详情小卡片（课表内点击胶囊） -->
    <el-dialog v-model="todoPop.open" :show-close="false" width="340px" align-center class="todo-pop-dialog">
      <template #header>
        <div class="todo-pop__head">
          <span class="todo-pop__title">{{ todoPop.title }}</span>
        </div>
      </template>
      <div class="todo-pop__meta">截止：{{ humanDue(todoPop.due) }}</div>
      <div class="todo-pop__due">{{ todoDueInfo(todoPop.due) }}</div>
      <div class="todo-pop__actions">
        <el-button type="primary" size="small" @click="completeTodo(todoPop.id)">✓ 完成</el-button>
        <el-button size="small" @click="gotoTodoPage">→ 去待办页</el-button>
        <el-button text size="small" @click="todoPop.open = false">关闭</el-button>
      </div>
    </el-dialog>

    <!-- 在课表空格添加待办 -->
    <el-dialog v-model="todoAdd.open" title="在这里加待办" width="380px">
      <el-form label-width="64px">
        <el-form-item label="内容"><el-input v-model="todoAdd.title" placeholder="待办内容" @keyup.enter="saveTodoHere" /></el-form-item>
        <el-form-item label="截止"><el-input v-model="todoAdd.due" placeholder="YYYY-MM-DD HH:mm" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button size="small" @click="todoAdd.open = false">取消</el-button>
        <el-button type="primary" size="small" :loading="todoAdd.saving" @click="saveTodoHere">添加</el-button>
      </template>
    </el-dialog>

    <!-- 课程编辑 -->
    <el-dialog v-model="editOpen" :title="form.id ? '编辑课程' : '添加课程'" width="640px">
      <el-form label-width="90px">
        <el-form-item label="课程名"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="教室"><el-input v-model="form.classroom" /></el-form-item>
        <el-form-item label="教师"><el-input v-model="form.teacher" /></el-form-item>
        <el-form-item label="节次时间">
          <div class="sec-rows">
            <div v-for="(s, i) in form.sections" :key="i" class="sec-row">
              <el-select :model-value="periodIndex(s)" size="small" style="width: 92px" placeholder="节次" @change="onPeriodPick(s, $event)">
                <el-option v-for="(pp, pi) in periodsList" :key="pi" :label="`第${pi + 1}节`" :value="pi" />
              </el-select>
              <el-select v-model="s.weekday" style="width: 88px" size="small">
                <el-option v-for="(n, di) in ['周一','周二','周三','周四','周五','周六','周日']" :key="di" :label="n" :value="di + 1" />
              </el-select>
              <el-time-picker v-model="s.startTime" format="HH:mm" value-format="HH:mm" placeholder="开始" size="small" style="width: 96px" />
              <el-time-picker v-model="s.endTime" format="HH:mm" value-format="HH:mm" placeholder="结束" size="small" style="width: 96px" />
              <el-select v-model="s.weekType" size="small" style="width: 78px">
                <el-option label="每周" value="all" /><el-option label="单周" value="odd" /><el-option label="双周" value="even" />
              </el-select>
              <span class="sec-wk">第 <el-input-number v-model="s.weekStart" :min="1" :max="25" size="small" controls-position="right" style="width: 84px" /> -
                <el-input-number v-model="s.weekEnd" :min="1" :max="25" size="small" controls-position="right" style="width: 84px" /> 周</span>
              <el-button text type="danger" size="small" :disabled="form.sections.length <= 1" @click="form.sections.splice(i, 1)">删</el-button>
            </div>
            <el-button size="small" @click="form.sections.push(newSection(1))">＋ 添加节次（不同星期/周次区间可各配各的）</el-button>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button v-if="form.id" type="danger" @click="removeCourse">删除</el-button>
        <el-button @click="editOpen = false">取消</el-button>
        <el-button type="primary" @click="saveCourse">保存</el-button>
      </template>
    </el-dialog>

    <!-- 导入 -->
    <el-dialog v-model="importOpen" title="导入课表" width="720px">
      <el-radio-group v-model="importMode" style="margin-bottom: 12px">
        <el-radio-button value="text">文字粘贴</el-radio-button>
        <el-radio-button value="image">截图 AI 解析</el-radio-button>
      </el-radio-group>

      <div v-if="importMode === 'text'">
        <el-input v-model="pasteText" type="textarea" :rows="7" placeholder="把教务系统的课表文字粘贴到这里，支持“课程 周一 第1-2节 1-16周 教室 老师”等常见格式，每行一门课" />
        <el-button type="primary" style="margin-top: 10px" :loading="parsing" @click="parseText">解析</el-button>
      </div>

      <div v-else>
        <DropUpload accept="image/*" @file="onFile" />
        <div v-if="shotPreview" class="shot-preview"><img :src="shotPreview" /></div>
        <el-button type="primary" style="margin-top: 10px" :loading="parsing" :disabled="!shotDataUrl" @click="parseImage">AI 解析</el-button>
        <div class="tip">需要已在设置中填写 AI key；支持将截图拖到上方区域直接上传</div>
      </div>

      <div v-if="drafts.length" style="margin-top: 14px">
        <el-alert v-if="hasConflictDraft" type="error" :closable="false" title="红色行与已有课程撞节，取消勾选或强制导入（仍会标红提示）" style="margin-bottom: 8px" />
        <DataList :rows="drafts" max-height="320" @selection-change="s => selected = s">
          <el-table-column type="selection" width="42" />
          <el-table-column prop="name" label="课程" />
          <el-table-column label="时间" width="130">
            <template #default="{ row }">{{ ['日','一','二','三','四','五','六'][row.weekday - 1] }} {{ row.startTime }}-{{ row.endTime }}</template>
          </el-table-column>
          <el-table-column label="周次" width="140">
            <template #default="{ row }">{{ row.weekStart }}-{{ row.weekEnd }}周 {{ { all: '', odd: '(单)', even: '(双)' }[row.weekType] }}</template>
          </el-table-column>
          <el-table-column prop="classroom" label="教室" width="110" />
          <el-table-column prop="teacher" label="教师" width="100" />
          <el-table-column label="冲突" width="180">
            <template #default="{ row }">
              <el-tag v-if="row.conflicts?.length" type="danger" size="small">撞节：{{ row.conflicts.map(c => c.name).join('、') }}</el-tag>
              <el-tag v-else type="success" size="small">无冲突</el-tag>
            </template>
          </el-table-column>

          <template #card="{ row }">
            <div class="draft-card">
              <div class="row-between">
                <el-checkbox :model-value="isDraftSelected(row)" @change="v => toggleDraft(row, v)">
                  <span class="draft-card__name">{{ row.name }}</span>
                </el-checkbox>
                <span class="pill" :class="row.conflicts?.length ? 'pill--danger' : 'pill--ok'">
                  {{ row.conflicts?.length ? '撞节' : '无冲突' }}
                </span>
              </div>
              <div class="draft-card__meta">
                周{{ ['日','一','二','三','四','五','六'][row.weekday - 1] }} {{ row.startTime }}–{{ row.endTime }} · {{ row.weekStart }}-{{ row.weekEnd }}周{{ { all: '', odd: '（单）', even: '（双）' }[row.weekType] }}
              </div>
              <div class="draft-card__meta">{{ row.classroom || '教室待定' }}<template v-if="row.teacher"> · {{ row.teacher }}</template></div>
              <div v-if="row.conflicts?.length" class="draft-card__warn">与「{{ row.conflicts.map(c => c.name).join('、') }}」撞节</div>
            </div>
          </template>
        </DataList>
        <el-button type="success" style="margin-top: 10px" :disabled="!selected.length" :loading="importing" @click="doImport">
          导入选中的 {{ selected.length }} 门课程
        </el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowLeft, ArrowRight, Plus } from '@element-plus/icons-vue'
import { get, post, put } from '../api'
import { gridLayout, moveSection } from '../utils/grid-layout'
import DropUpload from '../components/DropUpload.vue'
import PageHeader from '../components/PageHeader.vue'
import EmptyState from '../components/EmptyState.vue'
import DataList from '../components/DataList.vue'
import { useBreakpoint } from '../composables/useBreakpoint'
import { useRouter } from 'vue-router'

const { isMobile } = useBreakpoint()
const router = useRouter()

const offsetDays = ref(0)
const view = ref({ week: null, weekday: 1, courses: [], todos: [], stats: {} })
const isCurrentWeek = computed(() => offsetDays.value === 0)
const weekParity = computed(() => (view.value.parity ? ({ odd: '单周', even: '双周' }[view.value.parity]) : '—'))
const todayWeekday = computed(() => Number(view.value.weekday) || 1)

const headerSubtitle = computed(() => {
  const week = view.value.week ?? '-'
  const count = view.value.stats?.weekCount ?? 0
  const d = weekDates.value
  const range = d.length ? `${d[0].month}月${d[0].dateNum}日 - ${d[6].month}月${d[6].dateNum}日 · ` : ''
  return `${range}第 ${week} 周 · ${weekParity.value} · 本周 ${count} 节课`
})

function dateParam() {
  const d = new Date(Date.now() + offsetDays.value * 86400000)
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

async function loadWeek() {
  view.value = await get(`/api/timetable/week?date=${dateParam()}`)
}

function shiftWeek(delta) {
  offsetDays.value += delta * 7
  loadWeek()
}

function goToday() {
  offsetDays.value = 0
  loadWeek()
}

const jumpDate = ref('')

function jumpTo(d) {
  if (!d) return
  const target = new Date(`${d}T00:00:00`)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  offsetDays.value = Math.round((target - today) / 86400000)
  loadWeek()
}

function byDay(d) {
  return view.value.courses.filter(c => Number(c.weekday) === d)
}

// ---- 待办叠加（与课程并存，不参与 gridLayout 并排） ----
const showTodos = ref(true)
const todoPop = reactive({ open: false, id: null, title: '', due: '' })
const todoAdd = reactive({ open: false, saving: false, title: '', due: '' })

function toMin(t) { const [H, M] = String(t).split(':').map(Number); return (H || 0) * 60 + (M || 0) }

function dueDate(due) { return new Date(String(due).replace(' ', 'T')) }

function weekdayOfDue(due) {
  const d = dueDate(due)
  if (Number.isNaN(d.getTime())) return 0
  return d.getDay() === 0 ? 7 : d.getDay()
}

function hhmm(due) { return String(due || '').slice(11, 16) }

function humanDue(due) {
  const d = dueDate(due)
  if (Number.isNaN(d.getTime())) return String(due || '')
  return `${d.getMonth() + 1}月${d.getDate()}日 ${hhmm(due)}`
}

function todoDueInfo(due) {
  const d = dueDate(due)
  if (Number.isNaN(d.getTime())) return ''
  const diffH = (d - new Date()) / 3600000
  if (diffH < 0) {
    const o = Math.abs(diffH)
    return o >= 48 ? `已逾期 ${Math.floor(o / 24)} 天` : `已逾期 ${Math.floor(o)} 小时`
  }
  if (diffH < 1) return `还有 ${Math.floor(diffH * 60)} 分钟`
  if (diffH < 24) return `还有 ${Math.floor(diffH)} 小时`
  return `还有 ${Math.floor(diffH / 24)} 天`
}

function todosOfDay(d) {
  return (view.value.todos || []).filter(t => weekdayOfDue(t.due_at) === d)
}

function todoSectionIndex(due) {
  const m = toMin(hhmm(due))
  let idx = 0
  periodsList.value.forEach((p, i) => { if (toMin(p.start) <= m) idx = i })
  return idx
}

function todoPins(d) {
  const groups = new Map()
  for (const t of todosOfDay(d)) {
    const idx = todoSectionIndex(t.due_at)
    if (!groups.has(idx)) groups.set(idx, [])
    groups.get(idx).push(t)
  }
  return [...groups.entries()].map(([idx, items]) => ({ idx, items }))
}

const hasAnyContent = computed(() => {
  const c = view.value.courses?.length || 0
  const t = showTodos.value ? (view.value.todos?.length || 0) : 0
  return c + t > 0
})

function openTodoPop(t) {
  todoPop.open = true
  todoPop.id = t.id
  todoPop.title = t.title || '待办'
  todoPop.due = t.due_at
}

async function completeTodo(id) {
  if (!id) return
  await put(`/api/todo/todos/${id}`, { done: true })
  todoPop.open = false
  ElMessage.success('已完成')
  loadWeek()
}

function gotoTodoPage() {
  todoPop.open = false
  router.push('/todo')
}

function weekdayDate(d) {
  const base = new Date(`${dateParam()}T00:00:00`)
  const day = base.getDay() === 0 ? 7 : base.getDay()
  const monday = new Date(base)
  monday.setDate(base.getDate() - (day - 1))
  const t = new Date(monday)
  t.setDate(monday.getDate() + (d - 1))
  const p = n => String(n).padStart(2, '0')
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`
}

function onEmptyContext(d, e) {
  const rect = e.currentTarget.getBoundingClientRect()
  const idx = Math.max(0, Math.min(periodsList.value.length - 1, Math.floor((e.clientY - rect.top) / rowH)))
  const W = 148, H = 44
  ctxMenu.show = true
  ctxMenu.mode = 'add-todo'
  ctxMenu.course = null
  ctxMenu.weekday = d
  ctxMenu.idx = idx
  ctxMenu.x = Math.min(e.clientX, Math.max(8, window.innerWidth - W - 8))
  ctxMenu.y = Math.min(e.clientY, Math.max(8, window.innerHeight - H - 8))
}

function ctxAddTodoHere() {
  const d = ctxMenu.weekday
  const idx = ctxMenu.idx
  closeCtx()
  if (!d) return
  todoAdd.title = ''
  todoAdd.due = `${weekdayDate(d)} ${periodsList.value[idx]?.start || '08:00'}`
  todoAdd.open = true
}

async function saveTodoHere() {
  if (!todoAdd.title.trim()) return ElMessage.warning('请填写待办内容')
  todoAdd.saving = true
  try {
    await post('/api/todo/todos', { title: todoAdd.title.trim(), due_at: todoAdd.due })
    todoAdd.open = false
    ElMessage.success('已添加待办')
    loadWeek()
  } finally { todoAdd.saving = false }
}

const coursesRaw = ref([])
async function loadCoursesRaw() {
  coursesRaw.value = await get('/api/timetable/courses')
}

const dragging = reactive({ courseId: null, sectionIndex: -1, span: 1 })
const dropWeekday = ref(null)
const dropCell = reactive({ weekday: null, idx: 0 })

function onDragOverCol(d, e) {
  dropWeekday.value = d
  const rect = e.currentTarget.getBoundingClientRect()
  const idx = Math.max(0, Math.min(periodsList.value.length - 1, Math.floor((e.clientY - rect.top) / rowH)))
  dropCell.weekday = d
  dropCell.idx = idx
}

const ctxMenu = reactive({ show: false, x: 0, y: 0, course: null, mode: 'course', weekday: null, idx: 0 })

function onCardContext(c, e) {
  e.stopPropagation()
  ctxMenu.show = true
  // 菜单宽约 148、高约 84；贴边右键时往回收，避免出屏
  const W = 148, H = 84
  ctxMenu.x = Math.min(e.clientX, Math.max(8, window.innerWidth - W - 8))
  ctxMenu.y = Math.min(e.clientY, Math.max(8, window.innerHeight - H - 8))
  ctxMenu.course = c
  ctxMenu.mode = 'course'
}

function closeCtx() { ctxMenu.show = false }

function ctxEdit() {
  const c = ctxMenu.course
  closeCtx()
  if (c) openEdit(c)
}

async function ctxDelete() {
  const c = ctxMenu.course
  closeCtx()
  if (!c) return
  await ElMessageBox.confirm(`删除课程「${c.name}」？`, '删除确认', { type: 'warning' })
  await fetch(`/api/timetable/courses/${c.id}`, { method: 'DELETE' })
  ElMessage.success('已删除')
  loadWeek()
  loadCoursesRaw()
}

function onDragStart(c, e) {
  dragging.courseId = c.id
  dragging.sectionIndex = c.sectionIndex
  dragging.span = Math.max(1, Math.round(gridLayout([c], periodsRows.value, rowH)[0]?.height / rowH))
  e.dataTransfer.effectAllowed = 'move'
  try { e.dataTransfer.setData('text/plain', String(c.id)) } catch { /* ignore */ }
}

function onDragEnd() {
  dragging.courseId = null
  dragging.sectionIndex = -1
  dragging.span = 1
  dropWeekday.value = null
}

async function onDropCol(d, e) {
  if (dragging.courseId == null || dragging.sectionIndex < 0) return
  const raw = coursesRaw.value.find(x => x.id === dragging.courseId)
  if (!raw) return
  const rect = e.currentTarget.getBoundingClientRect()
  const offsetY = Math.max(0, e.clientY - rect.top)
  const idx = Math.max(0, Math.min(periodsList.value.length - 1, Math.floor(offsetY / rowH)))
  const secs = Array.isArray(raw.sections) && raw.sections.length
    ? JSON.parse(JSON.stringify(raw.sections))
    : [{ weekday: raw.weekday, start_time: raw.start_time, end_time: raw.end_time, week_type: raw.week_type, week_start: raw.week_start, week_end: raw.week_end }]
  const newSecs = moveSection(secs, dragging.sectionIndex, d, idx, periodsRows.value)
  try {
    await put(`/api/timetable/courses/${dragging.courseId}`, { sections: newSecs })
    ElMessage.success(`已移动到 周${['一','二','三','四','五','六','日'][d - 1]} 第${idx + 1}节`)
    loadWeek()
    loadCoursesRaw()
  } catch (err) {
    ElMessage.warning('该时段已有课程，移动取消')
  }
  dragging.courseId = null
  dragging.sectionIndex = -1
  dropWeekday.value = null
}

const rowH = 84

// 6 色柔和色板：按课程名 hash 取色，左侧 3px 描边用同色系主色
// （#EEF2FF/#ECFDF3/#FFFBEB/#FEF2F2/#F5F3FF/#ECFEFF 为设计指定的柔和底色；
//   紫/青两个主项目前没有令牌，取图表的紫/青系列色）
const TONES = [
  { bg: '#EEF2FF', line: 'var(--brand-500)' },
  { bg: '#ECFDF3', line: 'var(--ok-500)' },
  { bg: '#FFFBEB', line: 'var(--warn-500)' },
  { bg: '#FEF2F2', line: 'var(--danger-500)' },
  { bg: '#F5F3FF', line: '#8B5CF6' },
  { bg: '#ECFEFF', line: '#06B6D4' }
]

function toneOf(c) {
  const s = String(c?.name || '')
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h % TONES.length
}

function cardStyle(c) {
  const tone = TONES[toneOf(c)]
  return {
    top: c.top + 'px',
    height: c.height + 'px',
    left: c.leftPct + '%',
    width: c.widthPct + '%',
    '--tone-bg': tone.bg,
    '--tone-line': tone.line
  }
}

const periodsRows = computed(() => periodsList.value.map(p => [p.start, p.end]))

function positionedByDay(d) {
  return gridLayout(byDay(d), periodsRows.value, rowH)
}

const weekDates = computed(() => {
  const base = new Date(`${dateParam()}T00:00:00`)
  const day = base.getDay() === 0 ? 7 : base.getDay()
  const monday = new Date(base)
  monday.setDate(base.getDate() - (day - 1))
  const out = []
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday)
    d.setDate(monday.getDate() + i)
    out.push({ dateNum: d.getDate(), month: d.getMonth() + 1 })
  }
  return out
})

const monthLabel = computed(() => (weekDates.value.length ? `${weekDates.value[0].month}月` : ''))

// ---- 手机端：按天分组 ----
const DAY_NAMES = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

const dayGroups = computed(() => {
  const out = []
  for (let d = 1; d <= 7; d++) {
    const courses = gridLayout(byDay(d), periodsRows.value, rowH)
      .sort((a, b) => a._a - b._a || a._col - b._col)
      .map(c => ({ ...c, kind: 'course', sortMin: toMin(c.start_time) }))
    const todos = showTodos.value
      ? todosOfDay(d).map(t => ({ ...t, kind: 'todo', sortMin: toMin(hhmm(t.due_at)) }))
      : []
    const list = [...courses, ...todos].sort((a, b) => a.sortMin - b.sortMin)
    const today = isCurrentWeek.value && d === todayWeekday.value
    if (!list.length && !today) continue
    const wd = weekDates.value[d - 1]
    out.push({
      day: d,
      label: DAY_NAMES[d - 1],
      today,
      dateText: wd ? `${wd.month}/${wd.dateNum}` : '',
      courseCount: courses.length,
      list
    })
  }
  return out
})

// ---- 手机端当天时间轴 ----
const mobileDay = ref(1)
watch([isCurrentWeek, todayWeekday], () => {
  if (isCurrentWeek.value) mobileDay.value = todayWeekday.value
}, { immediate: true })

const mobileItems = computed(() => {
  const d = mobileDay.value
  const courses = byDay(d).map(c => ({
    ...c, kind: 'course', sortMin: toMin(c.start_time),
    timeText: c.start_time, timeLabel: c.end_time
  }))
  const todos = showTodos.value
    ? todosOfDay(d).map(t => {
        const hm = hhmm(t.due_at)
        const hasTime = !!hm && hm !== '00:00'
        return {
          ...t, kind: 'todo',
          sortMin: hasTime ? toMin(hm) : 24 * 60,
          timeText: hasTime ? hm : '待办',
          timeLabel: hasTime ? '截止' : ''
        }
      })
    : []
  return [...courses, ...todos].sort((a, b) => a.sortMin - b.sortMin)
})

function periodLabel(c) {
  const a = Number(c._a ?? 0) + 1
  const b = Number(c._b ?? a)
  return a === b ? String(a) : `${a}-${b}`
}

function weekTag(c) {
  if (c.week_type === 'odd') return '单周'
  if (c.week_type === 'even') return '双周'
  if (Number(c.week_start) > 1 || Number(c.week_end) < 20) return `${c.week_start}-${c.week_end}周`
  return ''
}

// ---- 课程编辑 ----
// color 仅为兼容 POST/PUT /api/timetable 的既有字段（服务端仍存该列）；
// 视觉颜色由 toneOf() 的 6 色柔和色板决定，任何样式都不读这个值。
const DEFAULT_COLOR = '#5B7CFA'
const editOpen = ref(false)
const form = reactive({ id: null, name: '', classroom: '', teacher: '', color: DEFAULT_COLOR, sections: [{ weekday: 1, startTime: '08:00', endTime: '09:40', weekType: 'all', weekStart: 1, weekEnd: 20 }] })

function newSection(weekday = 1) {
  const p0 = periodsList.value[0]
  const p1 = periodsList.value[1]
  return { weekday, startTime: p0?.start || '08:00', endTime: (p1 || p0)?.end || '09:40', weekType: 'all', weekStart: 1, weekEnd: 20 }
}

function openAdd() {
  Object.assign(form, { id: null, name: '', classroom: '', teacher: '', color: DEFAULT_COLOR, sections: [newSection(view.value.weekday || 1)] })
  editOpen.value = true
}

function openEdit(c) {
  const secs = Array.isArray(c.sections) && c.sections.length
    ? c.sections
    : [{ weekday: Number(c.weekday), start_time: c.start_time, end_time: c.end_time, week_type: c.week_type, week_start: Number(c.week_start), week_end: Number(c.week_end) }]
  Object.assign(form, {
    id: c.id, name: c.name, classroom: c.classroom, teacher: c.teacher, color: c.color,
    sections: secs.map(s => ({ weekday: Number(s.weekday), startTime: s.start_time, endTime: s.end_time, weekType: s.week_type, weekStart: Number(s.week_start), weekEnd: Number(s.week_end) }))
  })
  editOpen.value = true
}

async function saveCourse() {
  if (!form.name) return ElMessage.warning('请填写课程名')
  try {
    if (form.id) await put(`/api/timetable/courses/${form.id}`, { ...form })
    else await post('/api/timetable/courses', { ...form })
    editOpen.value = false
    ElMessage.success('已保存')
    loadWeek()
    loadCoursesRaw()
  } catch (e) {
    if (String(e.message).startsWith('409')) {
      ElMessage.error('保存失败：该时间段已有课程（时间撞节），请调整星期或节次时间')
    } else {
      ElMessage.error(String(e.message))
    }
  }
}

async function removeCourse() {
  await ElMessageBox.confirm(`确定删除「${form.name}」吗？`, '删除确认', { type: 'warning' })
  await fetch(`/api/timetable/courses/${form.id}`, { method: 'DELETE' })
  editOpen.value = false
  ElMessage.success('已删除')
  loadWeek()
  loadCoursesRaw()
}

// ---- 导入 ----
const importOpen = ref(false)
const importMode = ref('text')
const pasteText = ref('')
const shotDataUrl = ref('')
const shotPreview = ref('')
const parsing = ref(false)
const importing = ref(false)
const drafts = ref([])
const selected = ref([])
const hasConflictDraft = computed(() => drafts.value.some(d => d.conflicts?.length))

function isDraftSelected(row) {
  return selected.value.includes(row)
}

// 手机端没有 el-table 的 selection 列，这里手动维护同一份 selected
function toggleDraft(row, checked) {
  if (checked) {
    if (!selected.value.includes(row)) selected.value = [...selected.value, row]
  } else {
    selected.value = selected.value.filter(r => r !== row)
  }
}

function openImport(mode) {
  importMode.value = mode
  drafts.value = []
  selected.value = []
  pasteText.value = ''
  shotDataUrl.value = ''
  shotPreview.value = ''
  importOpen.value = true
}

async function parseText() {
  if (!pasteText.value.trim()) return ElMessage.warning('请先粘贴课表文字')
  parsing.value = true
  try {
    const res = await post('/api/timetable/parse-text', { text: pasteText.value })
    drafts.value = res.items || []
    if (!drafts.value.length) ElMessage.warning('未解析出课程，请检查格式（每行一门课，需包含星期）')
  } finally { parsing.value = false }
}

function onFile(file) {
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    shotDataUrl.value = reader.result
    shotPreview.value = reader.result
  }
  reader.readAsDataURL(file)
}

async function parseImage() {
  parsing.value = true
  try {
    drafts.value = await post('/api/timetable/parse-image', { image: shotDataUrl.value })
    ElMessage.success(`解析出 ${drafts.value.length} 门课程，请确认后导入`)
  } catch (e) {
    ElMessage.error(String(e.message).replace(/^\\d+:\\s*/, ''))
  } finally { parsing.value = false }
}

async function doImport() {
  importing.value = true
  try {
    const r = await post('/api/timetable/import-drafts', { drafts: selected.value })
    ElMessage.success(`已导入 ${r.imported} 门${r.skipped.length ? `，跳过撞节 ${r.skipped.length} 门` : ''}`)
    importOpen.value = false
    loadWeek()
    loadCoursesRaw()
  } finally { importing.value = false }
}

const periodsList = ref([])

function periodIndex(s) {
  const i = periodsList.value.findIndex(pp => pp.start === s.startTime)
  return i >= 0 ? i : undefined
}

function onPeriodPick(s, idx) {
  const p = periodsList.value[idx]
  if (!p) return
  s.startTime = p.start
  const next = periodsList.value[idx + 1]
  s.endTime = next ? next.end : p.end
}

onMounted(() => {
  loadWeek()
  loadCoursesRaw()
  get('/api/timetable/periods').then(r => { periodsList.value = r.periods }).catch(() => {})
})
</script>

<style scoped>
.tt-toolbar {
  display: flex; align-items: center; gap: var(--s-2);
  flex-wrap: wrap; margin-bottom: var(--s-4);
}
.tt-week { display: flex; align-items: center; gap: var(--s-1); }
.tt-week__text { display: flex; flex-direction: column; align-items: center; min-width: 104px; }
.tt-week__num { font-size: var(--fs-16); font-weight: 650; color: var(--text-1); }
.tt-week__parity { font-size: var(--fs-11); color: var(--text-3); }
.spacer { flex: 1; }
.tt-jump { width: 148px; }
.tt-stats { display: flex; gap: var(--s-2); flex-wrap: wrap; }

/* ---------- 桌面 / 平板网格 ---------- */
.tt-grid { padding: var(--s-4); overflow-x: auto; }
.tt-grid-wrap { display: flex; gap: var(--s-2); align-items: flex-start; min-width: 640px; }
.tt-axis { width: 56px; flex-shrink: 0; }
.axis-month {
  height: 60px; box-sizing: border-box; display: flex; align-items: flex-end; justify-content: center;
  font-size: var(--fs-11); font-weight: 600; color: var(--text-3); letter-spacing: .04em; padding-bottom: var(--s-1);
}
.axis-cell {
  height: 84px; box-sizing: border-box; border-top: 1px solid var(--border);
  text-align: center; padding-top: 6px;
}
.axis-num { display: block; font-weight: 600; font-size: var(--fs-11); color: var(--text-2); }
.axis-time { display: block; font-size: var(--fs-11); line-height: 1.3; color: var(--text-3); }

.tt-days-grid { flex: 1; min-width: 0; }
.tt-date-row {
  display: grid; grid-template-columns: repeat(7, 1fr); gap: var(--s-1);
  margin-bottom: var(--s-1); height: 56px; align-items: end;
}
.date-cell { text-align: center; padding: 4px 0 6px; border-radius: var(--r-sm); }
.date-cell.today { background: var(--brand-50); }
.date-dow { font-size: 11px; font-weight: 600; color: var(--text-3); letter-spacing: .04em; }
.date-num { font-size: var(--fs-14); font-weight: 700; color: var(--text-1); }
.date-num__sep { font-size: .8em; font-weight: 500; color: var(--text-3); margin: 0 1px; }
.date-num__day { font-size: var(--fs-16); font-weight: 700; }
.date-cell.today .date-dow,
.date-cell.today .date-num { color: var(--brand-600); }

.tt-cols { display: grid; grid-template-columns: repeat(7, 1fr); gap: var(--s-1); }
.tt-col { position: relative; border-left: 1px solid var(--border); }
.tt-col:last-child { border-right: 1px solid var(--border); }
.tt-col.today { background: var(--brand-50); }
.tt-col.drop-ok { outline: 2px dashed var(--brand-500); outline-offset: -2px; }

.course-card {
  position: absolute; box-sizing: border-box; overflow: hidden; z-index: 1;
  padding: 6px 8px 6px 10px;
  border-radius: var(--r-sm);
  border: 1px solid transparent;
  border-left: 3px solid var(--tone-line, var(--brand-500));
  background: var(--tone-bg, var(--brand-50));
  color: var(--text-1);
  cursor: pointer;
  transition: box-shadow var(--t-fast), transform var(--t-fast);
}
.course-card:hover { transform: translateY(-1px); box-shadow: var(--sh-card); z-index: 5; }
.course-card.dragging { opacity: .4; }
/* 深色模式：柔和底色用同色系主色压到卡片底色上，避免浅底浅字 */
html.dark .course-card {
  background: var(--tone-bg, var(--brand-50));
  background: color-mix(in srgb, var(--tone-line, var(--brand-500)) 18%, var(--bg-card));
}
.c-name { font-size: 12px; font-weight: 600; line-height: 1.25; color: var(--text-1); }
.c-time { margin-top: 2px; font-size: 11px; color: var(--text-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.c-room { font-size: 11px; color: var(--text-3); }
.drop-hint {
  position: absolute; left: 2px; right: 2px; z-index: 0;
  border: 1px dashed var(--brand-500); border-radius: var(--r-sm);
  background: var(--brand-50); pointer-events: none;
}

/* ---------- 手机端当天时间轴 ---------- */
.tt-mbar { display: flex; align-items: center; gap: var(--s-1); margin-bottom: var(--s-3); }
.tt-mbar__days {
  flex: 1; min-width: 0;
  display: flex; gap: var(--s-1);
  overflow-x: auto; scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}
.tt-mbar__days::-webkit-scrollbar { display: none; }
.tt-mday {
  flex: 1 0 44px; min-width: 44px; height: 52px;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  border: 1px solid transparent; border-radius: var(--r-sm);
  background: var(--bg-card); color: var(--text-2);
  cursor: pointer;
  transition: background var(--t-fast), border-color var(--t-fast), color var(--t-fast);
}
.tt-mday.is-on { background: var(--brand-50); border-color: var(--brand-200); color: var(--brand-600); }
.tt-mday__dow { font-size: var(--fs-11); }
.tt-mday__num { font-size: var(--fs-14); font-weight: 650; font-variant-numeric: tabular-nums; }
.tt-mday.is-today .tt-mday__num { color: var(--brand-600); }
.tt-mweek {
  display: flex; align-items: center; gap: var(--s-2);
  margin-bottom: var(--s-3); min-height: 24px;
  font-size: var(--fs-12); color: var(--text-3);
}
.tt-tl { padding: var(--s-4); }
.tt-tl__empty { display: flex; flex-direction: column; align-items: center; gap: var(--s-3); padding: var(--s-5) 0; text-align: center; }
.tt-tl__row {
  display: flex; align-items: stretch; gap: var(--s-3);
  padding: var(--s-3) 0; border-bottom: 1px solid var(--border);
  cursor: pointer;
}
.tt-tl__row:last-child { border-bottom: none; }
.tt-tl__time {
  flex: 0 0 64px;
  display: flex; flex-direction: column; gap: 2px;
  font-size: var(--fs-12); color: var(--text-3);
  font-variant-numeric: tabular-nums;
}
.tt-tl__line { flex: 0 0 3px; border-radius: var(--r-full); }
.tt-tl__main { flex: 1; min-width: 0; }
.tt-tl__name { font-size: var(--fs-16); font-weight: 600; color: var(--text-1); line-height: 1.3; }
.tt-tl__meta { margin-top: 2px; font-size: var(--fs-12); color: var(--text-3); }

/* ---------- 待办叠加 / 混排 ---------- */
.tt-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: var(--fs-12); color: var(--text-2); cursor: pointer; user-select: none; }
.todo-pins { position: absolute; left: 3px; right: 3px; z-index: 3; display: flex; flex-direction: column; gap: 2px; pointer-events: none; }
.todo-pin {
  pointer-events: auto; height: 22px; box-sizing: border-box; display: flex; align-items: center; gap: 4px;
  padding: 0 5px; border: 1px dashed var(--warn-500); background: rgba(245, 158, 11, .08);
  border-radius: var(--r-sm); font-size: 11px; cursor: pointer; overflow: hidden;
}
.todo-pin__title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-1); }
.todo-pin__time { flex-shrink: 0; color: var(--warn-500); font-variant-numeric: tabular-nums; }
.todo-pin__more { pointer-events: auto; align-self: flex-start; font-size: 10px; color: var(--text-3); background: rgba(255,255,255,.72); padding: 0 4px; border-radius: var(--r-sm); cursor: pointer; }
.tt-line--todo { background: rgba(245, 158, 11, .06); }
.tt-line__period--todo { color: var(--warn-500); font-weight: 600; }
.tt-line__todo-time { height: 20px; padding: 0 8px; font-size: var(--fs-11); font-variant-numeric: tabular-nums; }
.todo-pop__title { font-size: var(--fs-16); font-weight: 650; color: var(--text-1); }
.todo-pop__meta { color: var(--text-2); font-size: var(--fs-13); }
.todo-pop__due { margin-top: var(--s-1); color: var(--warn-500); font-size: var(--fs-12); }
.todo-pop__actions { display: flex; gap: var(--s-2); margin-top: var(--s-3); }

/* ---------- 右键菜单 ---------- */
.ctx-mask { position: fixed; inset: 0; z-index: var(--z-mask); }
.ctx-menu {
  position: fixed; z-index: var(--z-float); min-width: 140px; padding: var(--s-1);
  background: var(--bg-card); border: 1px solid var(--border);
  border-radius: var(--r-sm); box-shadow: var(--sh-pop);
}
.ctx-item { padding: 8px 12px; font-size: var(--fs-13); border-radius: var(--r-xs); cursor: pointer; color: var(--text-1); }
.ctx-item:hover { background: var(--bg-hover); }
.ctx-item.danger { color: var(--danger-500); }

/* ---------- 编辑器 / 导入 ---------- */
.sec-rows { width: 100%; }
.sec-row { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; flex-wrap: wrap; }
.sec-wk { font-size: var(--fs-12); color: var(--text-3); white-space: nowrap; }
.sec-row .el-button--small { margin-left: 2px; }
.shot-preview img { max-width: 100%; max-height: 200px; border-radius: var(--r-sm); margin-top: var(--s-2); }
.tip { color: var(--text-3); font-size: var(--fs-12); margin-top: 6px; }

.draft-card__name { font-size: var(--fs-14); font-weight: 600; color: var(--text-1); }
.draft-card__meta { margin-top: 4px; font-size: var(--fs-12); color: var(--text-3); }
.draft-card__warn { margin-top: 6px; font-size: var(--fs-12); color: var(--danger-500); }
</style>