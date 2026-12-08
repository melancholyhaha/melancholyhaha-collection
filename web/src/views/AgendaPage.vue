<template>
  <div>
    <PageHeader title="日程表" subtitle="左课表右待办，拖拽安排一天" />

    <div class="agenda-page">
      <section class="agenda-grid">
        <div v-for="d in 7" :key="d" class="card day-card">
          <div class="day-head">
            {{ DAY_NAMES[d - 1] }}
            <span class="muted day-date">{{ dateText(d) }}</span>
          </div>
          <div
            v-for="c in dayCourses(d)"
            :key="c.id + '-' + (c.sectionIndex ?? 0)"
            class="course-row"
            :class="{ 'is-skip': isSkip(c) }"
            @contextmenu.prevent="openCtx(c, $event)"
          >
            <span class="course-row__name">{{ c.name }}</span>
            <span class="course-row__room">
              {{ roomOf(c) }}
              <span v-if="roomOverride(c)" class="pill pill--brand">调课</span>
            </span>
            <span class="muted course-row__time">{{ c.start_time }}–{{ c.end_time }}</span>
          </div>
          <p v-if="!dayCourses(d).length" class="muted">没课</p>
        </div>
      </section>

      <aside class="agenda-todos">
        <AgendaList />
      </aside>
    </div>

    <div v-if="ctx.show" class="ctx-menu" :style="{ left: ctx.x + 'px', top: ctx.y + 'px' }" @click.stop>
      <div class="ctx-item" @click="openRoomDialog">改教室…</div>
      <div class="ctx-item danger" @click="markSkip">这次不去</div>
    </div>

    <el-dialog v-model="roomOpen" title="改教室" width="min(360px, 92vw)" align-center>
      <el-input v-model="roomValue" placeholder="如 博学楼 305" @keyup.enter="saveRoom" />
      <template #footer>
        <el-button @click="roomOpen = false">取消</el-button>
        <el-button type="primary" @click="saveRoom">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import AgendaList from '../components/AgendaList.vue'
import { get, put } from '../api'

const DAY_NAMES = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const week = ref(null)
const courses = ref([])
const weekDates = ref([])
const overrides = ref([])

function p(n) { return String(n).padStart(2, '0') }
function dateOf(d) {
  const wd = weekDates.value[d - 1]
  return wd ? `${wd.year}-${p(wd.month)}-${p(wd.dateNum)}` : ''
}
function dateText(d) { const x = weekDates.value[d - 1]; return x ? `${x.month}/${x.dateNum}` : '' }
function byDay(d) { return courses.value.filter(c => Number(c.weekday) === d) }
function overrideOf(c, kind) {
  return overrides.value.find(o => o.course_id === c.id && o.section_index === (c.sectionIndex ?? 0) && o.kind === kind)
}
function roomOverride(c) { return overrideOf(c, 'room')?.value || '' }
function roomOf(c) { return roomOverride(c) || c.classroom || '教室待定' }
function isSkip(c) { return !!overrideOf(c, 'skip') }
function dayCourses(d) { return byDay(d) }

const ctx = reactive({ show: false, x: 0, y: 0, course: null })
function openCtx(c, e) {
  ctx.course = c
  ctx.show = true
  ctx.x = Math.min(e.clientX, window.innerWidth - 170)
  ctx.y = Math.min(e.clientY, window.innerHeight - 90)
}
const roomOpen = ref(false)
const roomValue = ref('')
function openRoomDialog() {
  roomValue.value = roomOverride(ctx.course) || ''
  ctx.show = false
  roomOpen.value = true
}
async function saveRoom() {
  await put('/api/timetable/overrides', {
    date: dateOf(Number(ctx.course.weekday)),
    course_id: ctx.course.id,
    section_index: ctx.course.sectionIndex ?? 0,
    kind: 'room',
    value: roomValue.value
  })
  roomOpen.value = false
  await loadOverrides()
  ElMessage.success('已改教室')
}
async function markSkip() {
  await put('/api/timetable/overrides', {
    date: dateOf(Number(ctx.course.weekday)),
    course_id: ctx.course.id,
    section_index: ctx.course.sectionIndex ?? 0,
    kind: 'skip',
    value: ''
  })
  ctx.show = false
  await loadOverrides()
}

async function loadOverrides() { overrides.value = await get('/api/timetable/overrides') }
async function load() {
  const res = await get('/api/timetable/week')
  week.value = res.week
  courses.value = res.courses || []
  const now = new Date()
  const wd = now.getDay() === 0 ? 7 : now.getDay()
  const monday = new Date(now)
  monday.setDate(now.getDate() - (wd - 1))
  weekDates.value = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday)
    d.setDate(monday.getDate() + i)
    return { year: d.getFullYear(), month: d.getMonth() + 1, dateNum: d.getDate() }
  })
  await loadOverrides()
}
onMounted(load)
</script>

<style scoped>
.agenda-page { display: grid; grid-template-columns: 1fr 320px; gap: 14px; align-items: start; }
@media (max-width: 1023px) { .agenda-page { grid-template-columns: 1fr; } }
.agenda-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
@media (min-width: 1200px) { .agenda-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
.day-card { padding: var(--s-3); }
.day-head { font-size: var(--fs-13); font-weight: 650; margin-bottom: var(--s-2); }
.day-date { font-size: var(--fs-11); font-weight: 400; }
.course-row {
  display: grid; grid-template-columns: 1fr auto; gap: 2px 8px;
  padding: 6px 0; border-bottom: 1px solid var(--border);
}
.course-row:last-child { border-bottom: none; }
.course-row__name { font-size: var(--fs-13); font-weight: 600; color: var(--text-1); }
.course-row__room { font-size: var(--fs-12); color: var(--text-2); text-align: right; }
.course-row__time { grid-column: 1 / -1; font-size: var(--fs-11); }
.course-row.is-skip { opacity: .45; }
.course-row.is-skip .course-row__name { text-decoration: line-through; }
.agenda-todos { min-width: 0; }
.ctx-menu {
  position: fixed; z-index: 3000; min-width: 140px;
  background: var(--bg-card); border: 1px solid var(--border);
  border-radius: var(--r-sm); box-shadow: var(--sh-pop); padding: 4px;
}
.ctx-item { padding: 8px 10px; font-size: var(--fs-13); cursor: pointer; border-radius: var(--r-xs); }
.ctx-item:hover { background: var(--bg-hover); }
.ctx-item.danger { color: var(--danger-500); }
</style>