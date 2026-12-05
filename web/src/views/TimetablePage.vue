<template>
  <div>
    <PageHeader title="课表" subtitle="按周查看，点击空白格可加课" />
    <div class="tt-toolbar">
      <el-button :icon="ArrowLeft" circle @click="shiftWeek(-1)" />
      <span class="week-label">
        第 {{ view.week ?? '-' }} 周（{{ weekParity }}）
        <el-tag v-if="isCurrentWeek" size="small" type="success">本周</el-tag>
      </span>
      <el-button :icon="ArrowRight" circle @click="shiftWeek(1)" />
      <el-button @click="goToday">回到本周</el-button>
      <span class="spacer" />
      <el-button type="primary" :icon="Plus" @click="openAdd">添加课程</el-button>
      <el-button @click="openImport('text')">粘贴导入</el-button>
      <el-button @click="openImport('image')">截图导入</el-button>
      <div class="tt-stats">
        <span class="stat-pill">今日还剩 {{ view.stats?.remainingToday ?? 0 }} 节</span>
        <span class="stat-pill">本周剩余 {{ view.stats?.remainingWeek ?? 0 }} 节</span>
        <span class="stat-pill">本周 {{ view.stats?.weekCount ?? 0 }} 节 · 总课时 {{ view.stats?.totalPeriods ?? 0 }}</span>
      </div>
    </div>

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
            <div class="date-num">{{ wd.dateNum }}</div>
          </div>
        </div>
        <div class="tt-cols" :style="{ height: periodsList.length * rowH + 'px' }">
          <div v-for="d in 7" :key="d" class="tt-col" :class="{ today: d === view.weekday && isCurrentWeek, 'drop-ok': dropWeekday === d }"
            @dragover.prevent="onDragOverCol(d, $event)" @dragleave="dropWeekday === d && (dropWeekday = null)" @drop.prevent="onDropCol(d, $event)">
            <div v-if="dropCell.weekday === d" class="drop-hint" :style="{ top: dropCell.idx * rowH + 'px', height: (dragging.span || 1) * rowH + 'px' }"></div>
            <div
              v-for="c in positionedByDay(d)"
              :key="c.id + '-' + c.sectionIndex"
              class="course-card"
              :class="{ dragging: dragging.courseId === c.id }"
              draggable="true"
              :style="{ top: c.top + 'px', height: c.height + 'px', left: c.leftPct + '%', width: c.widthPct + '%', background: cardBg(c), borderColor: cardBorder(c) }"
              @dragstart="onDragStart(c, $event)"
              @dragend="onDragEnd"
              @click="openEdit(c)"
              @contextmenu.prevent="onCardContext(c, $event)"
            >
              <div class="c-name">{{ c.name }}</div>
              <div class="c-meta">{{ c.start_time }}-{{ c.end_time }}</div>
              <div class="c-meta">{{ c.classroom || '待定' }}<template v-if="c.teacher"> · {{ c.teacher }}</template></div>
              <el-tag v-if="c.week_type === 'odd'" size="small" class="wk-tag">单周</el-tag>
              <el-tag v-else-if="c.week_type === 'even'" size="small" class="wk-tag">双周</el-tag>
              <el-tag v-else-if="c.week_start > 1 || c.week_end < 20" size="small" class="wk-tag">{{ c.week_start }}-{{ c.week_end }}周</el-tag>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 课程右键菜单 -->
    <div v-if="ctxMenu.show" class="ctx-mask" @click="closeCtx" @contextmenu.prevent="closeCtx"></div>
    <div v-if="ctxMenu.show" class="ctx-menu" :style="{ left: ctxMenu.x + 'px', top: ctxMenu.y + 'px' }" @click.stop>
      <div class="ctx-item" @click="ctxEdit">修改课程</div>
      <div class="ctx-item danger" @click="ctxDelete">删除课程</div>
    </div>

    <!-- 课程编辑 -->
    <el-dialog v-model="editOpen" :title="form.id ? '编辑课程' : '添加课程'" width="640px">
      <el-form label-width="90px">
        <el-form-item label="课程名"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="教室"><el-input v-model="form.classroom" /></el-form-item>
        <el-form-item label="教师"><el-input v-model="form.teacher" /></el-form-item>
        <el-form-item label="颜色"><el-color-picker v-model="form.color" /></el-form-item>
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
        <el-table :data="drafts" max-height="320" @selection-change="s => selected = s">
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
        </el-table>
        <el-button type="success" style="margin-top: 10px" :disabled="!selected.length" :loading="importing" @click="doImport">
          导入选中的 {{ selected.length }} 门课程
        </el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowLeft, ArrowRight, Plus } from '@element-plus/icons-vue'
import { get, post, put } from '../api'
import PageHeader from '../components/PageHeader.vue'
import { gridLayout, moveSection, hexToRgba } from '../utils/grid-layout'
import DropUpload from '../components/DropUpload.vue'

const offsetDays = ref(0)
const view = ref({ week: null, weekday: 1, courses: [], stats: {} })
const isCurrentWeek = computed(() => offsetDays.value === 0)
const weekParity = computed(() => (view.value.parity ? ({ odd: '单周', even: '双周' }[view.value.parity]) : '—'))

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

function byDay(d) {
  return view.value.courses.filter(c => Number(c.weekday) === d)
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

const ctxMenu = reactive({ show: false, x: 0, y: 0, course: null })

function onCardContext(c, e) {
  ctxMenu.show = true
  ctxMenu.x = e.clientX
  ctxMenu.y = e.clientY
  ctxMenu.course = c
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

const PALETTE = ['#5B7CFA', '#22C55E', '#F59E0B', '#EC4899', '#06B6D4', '#8B5CF6']
function courseColor(c) {
  if (c.color && c.color.toUpperCase() !== '#409EFF') return c.color
  const key = Number(c.id)
  return PALETTE[(Number.isFinite(key) ? Math.abs(key) : 0) % PALETTE.length]
}
function cardBg(c) { return hexToRgba(courseColor(c), 0.14) }
function cardBorder(c) { return hexToRgba(courseColor(c), 0.36) }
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

// ---- 课程编辑 ----
const editOpen = ref(false)
const form = reactive({ id: null, name: '', classroom: '', teacher: '', color: '#5B7CFA', sections: [{ weekday: 1, startTime: '08:00', endTime: '09:40', weekType: 'all', weekStart: 1, weekEnd: 20 }] })

function newSection(weekday = 1) {
  const p0 = periodsList.value[0]
  const p1 = periodsList.value[1]
  return { weekday, startTime: p0?.start || '08:00', endTime: (p1 || p0)?.end || '09:40', weekType: 'all', weekStart: 1, weekEnd: 20 }
}

function openAdd() {
  Object.assign(form, { id: null, name: '', classroom: '', teacher: '', color: '#5B7CFA', sections: [newSection(view.value.weekday || 1)] })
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
    ElMessage.error(String(e.message).replace(/^\d+:\s*/, ''))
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
.tt-toolbar { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; flex-wrap: wrap; }
.week-label { font-size: 17px; font-weight: 600; min-width: 150px; text-align: center; }
.spacer { flex: 1; }
.tt-stats { display: flex; gap: 8px; flex-wrap: wrap; margin-left: auto; }
.stat-pill { background: var(--bg-subtle); color: var(--text-2); border-radius: var(--r-full); padding: 5px 12px; font-size: 12px; white-space: nowrap; }
.tt-grid-wrap { display: flex; gap: 8px; align-items: flex-start; }
.tt-axis { width: 44px; flex-shrink: 0; }
.axis-month { height: 60px; box-sizing: border-box; display: flex; align-items: flex-end; justify-content: center; font-weight: 600; font-size: 11px; color: var(--text-3); padding-bottom: 6px; }
.axis-cell { height: 84px; box-sizing: border-box; border-top: 1px solid var(--border); text-align: center; padding-top: 4px; }
.axis-num { display: block; font-weight: 500; font-size: 11px; color: var(--text-3); }
.axis-time { display: block; font-size: 11px; line-height: 1.25; color: var(--text-3); }
.tt-days-grid { flex: 1; min-width: 0; }
.tt-date-row { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; margin-bottom: 4px; height: 56px; align-items: end; }

.date-cell { text-align: center; padding: 4px 0 8px; border-radius: var(--r-sm); position: relative; }
.date-cell.today { background: var(--brand-50); }
.date-cell.today::after { content: ''; position: absolute; left: 50%; bottom: 3px; width: 5px; height: 5px; margin-left: -2.5px; border-radius: 50%; background: var(--brand-500); }
.date-dow { font-size: 12px; font-weight: 400; color: var(--text-3); }
.date-cell.today .date-dow { color: var(--brand-600); }
.date-num { font-size: 16px; font-weight: 600; color: var(--text-1); }
.date-cell.today .date-num { color: var(--brand-600); }
.tt-cols { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; }
.tt-col { position: relative; border-left: 1px solid var(--border); }
.tt-col:last-child { border-right: 1px solid var(--border); }
.tt-col.today { background: var(--brand-50); }
.tt-col.drop-ok { outline: 2px dashed var(--brand-500); outline-offset: -2px; }
.course-card {
  position: absolute; border: 1px solid; border-radius: var(--r-sm);
  padding: 6px 8px; color: var(--text-1); overflow: hidden; cursor: pointer; box-sizing: border-box;
  transition: transform .12s; z-index: 1;
}
.course-card:hover { transform: scale(1.02); z-index: 5; }
.course-card.dragging { opacity: .4; }
.drop-hint { position: absolute; left: 2px; right: 2px; border: 1px dashed var(--brand-500); border-radius: var(--r-sm); background: var(--brand-50); pointer-events: none; }
.ctx-mask { position: fixed; inset: 0; z-index: 3000; }
.ctx-menu {
  position: fixed; z-index: 3001; background: var(--bg-card); border: 1px solid var(--border);
  border-radius: var(--r-sm); padding: 4px; min-width: 140px; box-shadow: var(--sh-pop);
}
.ctx-item { padding: 8px 12px; font-size: 13px; border-radius: 6px; cursor: pointer; color: var(--text-2); }
.ctx-item:hover { background: var(--bg-subtle); }
.ctx-item.danger { color: var(--danger-500); }
.c-name { font-weight: 600; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.c-meta { font-size: 11px; opacity: .85; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wk-tag { margin-top: 2px; transform: scale(.85); transform-origin: left center; }
.sec-rows { width: 100%; }
.sec-row { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; flex-wrap: wrap; }
.sec-wk { font-size: 12px; color: var(--el-text-color-secondary); white-space: nowrap; }
.sec-row .el-button--small { margin-left: 2px; }
.shot-preview img { max-width: 100%; max-height: 200px; border-radius: 6px; margin-top: 8px; }
.tip { color: var(--el-text-color-secondary); font-size: 12px; margin-top: 6px; }
</style>