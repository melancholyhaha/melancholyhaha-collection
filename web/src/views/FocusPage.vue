<template>
  <div>
    <PageHeader title="番茄钟" subtitle="专注 25 分钟，休息 5 分钟，可自定义节奏" :search="false">
      <span class="pill" :class="running ? 'pill--brand' : ''">{{ running ? clockMode : '待开始' }}</span>
    </PageHeader>

    <el-row :gutter="16">
      <el-col :xs="24" :sm="24" :md="14" class="focus-col">
        <div class="card focus-card">
          <el-progress
            type="circle"
            :percentage="percent"
            :width="isMobile ? 180 : 220"
            :stroke-width="12"
            color="var(--brand-500)"
          >
            <div class="clock">
              <div class="clock-num">{{ mmss }}</div>
              <div class="clock-mode">{{ clockMode }}</div>
            </div>
          </el-progress>

          <div class="focus-btns">
            <el-button type="primary" size="large" :disabled="running" @click="startTimer">
              {{ secondsLeft < totalSeconds ? '继续' : '开始' }}
            </el-button>
            <el-button size="large" :disabled="!running" @click="pauseTimer">暂停</el-button>
            <el-button v-if="running || secondsLeft < totalSeconds" size="large" @click="giveUp">放弃</el-button>
          </div>

          <div class="focus-stats">
            <div class="focus-stat">
              <div class="stat-num">{{ todayFocus.count }}<span class="unit">段</span></div>
              <div class="stat-label">今日专注</div>
            </div>
            <div class="focus-stat">
              <div class="stat-num">{{ todayFocus.totalMinutes }}<span class="unit">分钟</span></div>
              <div class="stat-label">累计时长</div>
            </div>
          </div>
        </div>
      </el-col>

      <el-col :xs="24" :sm="24" :md="10" class="focus-col">
        <div class="stack">
          <div class="card">
            <div class="card-title">本次专注</div>

            <div class="setting-line">
              <span class="setting-line__label">关联待办</span>
              <el-select v-model="linkTodo" clearable placeholder="可选" class="setting-line__control">
                <el-option v-for="t in openTodos" :key="t.id" :label="t.title" :value="t.id" />
              </el-select>
            </div>

            <div class="setting-line">
              <span class="setting-line__label">专注时长</span>
              <div class="row">
                <el-input-number v-model="durations.focusMin" :min="5" :max="120" :step="5" size="small" controls-position="right" @change="applyDurations" />
                <span class="muted">分钟</span>
              </div>
            </div>

            <div class="setting-line">
              <span class="setting-line__label">休息时长</span>
              <div class="row">
                <el-input-number v-model="durations.breakMin" :min="1" :max="30" size="small" controls-position="right" @change="applyDurations" />
                <span class="muted">分钟</span>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-title">
              <span>专注记录</span>
              <span class="pill">本周</span>
            </div>
            <DataList :rows="weekHistory" row-key="date" empty-text="本周还没有专注记录">
              <el-table-column label="日期" width="100">
                <template #default="{ row }">{{ row.date.slice(5) }}</template>
              </el-table-column>
              <el-table-column label="专注时长">
                <template #default="{ row }">{{ row.minutes }} 分钟</template>
              </el-table-column>
              <template #card="{ row }">
                <div class="row-between">
                  <span class="text-2">{{ row.date }}</span>
                  <span class="pill pill--brand">{{ row.minutes }} 分钟</span>
                </div>
              </template>
            </DataList>
          </div>
        </div>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { ElMessage } from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import DataList from '../components/DataList.vue'
import { useBreakpoint } from '../composables/useBreakpoint'
import { get, post } from '../api'
import { restorePomodoro } from '../utils/timer-restore'

const { isMobile } = useBreakpoint()

const todayFocus = ref({ count: 0, totalMinutes: 0 })
const weekHistory = ref([])
const todos = ref([])
const openTodos = computed(() => todos.value.filter(t => !t.done && t.level !== 'none'))

const mode = ref('focus')
const secondsLeft = ref(1500)
const totalSeconds = ref(1500)
const running = ref(false)
const linkTodo = ref(null)
let timer = null
const POMO_KEY = 'lm-pomodoro'
const DUR_KEY = 'lm-pomo-durations'
const durations = reactive({ focusMin: 25, breakMin: 5 })

const mmss = computed(() => `${String(Math.floor(secondsLeft.value / 60)).padStart(2, '0')}:${String(secondsLeft.value % 60).padStart(2, '0')}`)
const percent = computed(() => Math.round((1 - secondsLeft.value / totalSeconds.value) * 100))
const clockMode = computed(() => {
  if (!running.value) return secondsLeft.value < totalSeconds.value ? '已暂停' : `准备${mode.value === 'focus' ? '专注' : '休息'}`
  return mode.value === 'focus' ? '专注中' : '休息中'
})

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
      // 恢复时不自动续跑，保持「已暂停」态（按钮为「继续」）
      running.value = false
      ElMessage.info(`已恢复上次的${r.mode === 'focus' ? '专注' : '休息'}计时`)
    } else if (saved) {
      clearPomoState()
    }
  } catch { /* ignore */ }
}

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
    ElMessage.success(`专注完成！休息 ${durations.breakMin} 分钟`)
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
  loadPage()
}

async function giveUp() {
  pauseTimer()
  clearPomoState()
  if (mode.value === 'focus' && secondsLeft.value < totalSeconds.value) {
    const doneMin = Math.round((totalSeconds.value - secondsLeft.value) / 60)
    if (doneMin >= 5) await post('/api/todo/pomodoros', { minutes: doneMin, todo_id: linkTodo.value })
  }
  resetFocus()
  loadPage()
}

async function loadPage() {
  todayFocus.value = await get('/api/todo/pomodoros/today')
  todos.value = await get('/api/todo/todos')
  try {
    weekHistory.value = await get('/api/todo/pomodoros/week')
  } catch { /* 记录加载失败不影响计时 */ }
}

onUnmounted(() => clearInterval(timer))
onMounted(() => { loadDurations(); loadPage(); restorePomo() })
</script>

<style scoped>
.focus-col { margin-bottom: var(--s-4); }
.focus-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--s-5);
  padding: var(--s-6) var(--s-5);
}
.clock { display: flex; flex-direction: column; align-items: center; gap: var(--s-1); }
.clock-num {
  font-size: 38px;
  font-weight: 700;
  line-height: 1.1;
  color: var(--text-1);
  font-variant-numeric: tabular-nums;
  letter-spacing: .02em;
}
.clock-mode { font-size: var(--fs-12); color: var(--text-3); }

.focus-btns { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--s-2); }
.focus-btns .el-button { margin-left: 0; min-width: 92px; }

.focus-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--s-4);
  width: 100%;
  padding-top: var(--s-4);
  border-top: 1px solid var(--border);
}
.focus-stat { text-align: center; }
.focus-stat + .focus-stat { border-left: 1px solid var(--border); }

.setting-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-3);
  padding: var(--s-3) 0;
  border-bottom: 1px solid var(--border);
}
.setting-line:last-child { border-bottom: none; padding-bottom: 0; }
.setting-line__label { font-size: var(--fs-13); color: var(--text-2); flex-shrink: 0; }
.setting-line__control { flex: 1; width: 100%; max-width: 220px; }

.row { display: flex; align-items: center; gap: var(--s-2); }

@media (max-width: 767px) {
  .clock-num { font-size: 36px; }
  .focus-card { padding: var(--s-5) var(--s-4); }
  .setting-line { align-items: flex-start; flex-direction: column; gap: var(--s-2); }
  .setting-line__control { max-width: none; width: 100%; }
}
</style>