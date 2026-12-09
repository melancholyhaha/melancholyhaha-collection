<template>
  <div class="fitness-page">
    <PageHeader title="健身" subtitle="今日训练、分化计划、动作库与身体数据">
      <template #badge>
        <span class="pill pill--warn">连续 {{ streak }} 天</span>
      </template>
    </PageHeader>

    <RemoteSearch class="page-search" placeholder="搜索动作、训练记录或体测" scope="fitness" hint="只搜索健身板块" />

    <el-tabs v-model="tab">
      <!-- 今日训练 -->
      <el-tab-pane label="今日训练" name="today">
        <div class="today-head">
          <span class="today-part" :class="{ rest: today?.part === 'rest' }">{{ today?.partName || '...' }}</span>
          <span class="today-tip" v-if="!today">加载中…</span>
          <span class="today-tip" v-else-if="today.part !== 'rest'">选动作、填组次重，快速记录</span>
          <span class="today-tip" v-else>今天是休息日，好好恢复</span>
        </div>

        <div class="stats">
          <div class="stat">
            <span class="stat-num">{{ todayStats.count }}<span class="unit">个</span></span>
            <span class="stat-label">今日动作</span>
          </div>
          <div class="stat">
            <span class="stat-num">{{ todayStats.sets }}<span class="unit">组</span></span>
            <span class="stat-label">今日组数</span>
          </div>
          <div class="stat">
            <span class="stat-num">{{ todayStats.volume }}<span class="unit">kg</span></span>
            <span class="stat-label">今日容量</span>
          </div>
        </div>

        <template v-if="today && today.part !== 'rest'">
          <div class="quick-log">
            <div class="q-field q-field--pick">
              <span class="q-label">动作</span>
              <el-select v-model="pick" placeholder="选择动作">
                <el-option v-for="e in today?.exercises || []" :key="e.id" :label="e.name" :value="e.id" />
              </el-select>
            </div>
            <div class="q-field">
              <span class="q-label">组</span>
              <el-input-number v-model="q.sets" :min="1" :max="20" />
            </div>
            <div class="q-field">
              <span class="q-label">次</span>
              <el-input-number v-model="q.reps" :min="1" :max="100" />
            </div>
            <div class="q-field">
              <span class="q-label">kg</span>
              <el-input-number v-model="q.weight" :min="0" :max="500" :step="2.5" />
            </div>
            <el-button type="primary" class="q-submit" @click="logSet">记录</el-button>
          </div>

          <div class="card-list record-list">
            <div v-for="row in filteredSets" :key="row.id" class="card-list__item">
              <div class="row-between">
                <div class="row">
                  <span class="pill pill--brand">{{ partNames[row.part] || row.part || '训练' }}</span>
                  <span class="record-name">{{ row.exercise_name }}</span>
                </div>
                <span class="stat-num">{{ row.volume }}<span class="unit">kg</span></span>
              </div>
              <div class="row-between record-sub">
                <span class="muted">{{ row.date }} · {{ row.sets }}组 × {{ row.reps }}次 × {{ row.weight }}kg</span>
                <el-button text type="danger" size="small" @click="delSet(row)">删除</el-button>
              </div>
            </div>
            <p v-if="!filteredSets.length" class="muted">今天还没有训练记录</p>
          </div>
        </template>

        <div class="log-box">
          <div class="sim-title">训练日志：今天状态怎么样？哪里酸？</div>
          <el-input v-model="logForm.feeling" placeholder="今天状态（如：睡眠足，力量不错）" />
          <el-input v-model="logForm.soreness" placeholder="酸痛部位（如：胸、三角肌前束）" style="margin-top: 8px" />
          <el-button type="primary" style="margin-top: 10px" @click="saveLog">保存日志</el-button>
        </div>
      </el-tab-pane>

      <!-- 计划 -->
      <el-tab-pane label="训练计划" name="plan">
        <div class="plan-grid">
          <div v-for="d in filteredPlanDays" :key="d" class="plan-day">
            <div class="plan-day-name">{{ ['周一','周二','周三','周四','周五','周六','周日'][d-1] }}</div>
            <el-select v-model="planForm[d]" style="width: 100%">
              <el-option v-for="(n, k) in partNames" :key="k" :label="n" :value="k" />
            </el-select>
          </div>
        </div>
        <div class="tip" style="margin-top: 10px">分化方案参考：推拉腿 = 周一推/周三拉/周五腿；上下肢 = 周一四上肢 / 周三五下肢</div>
        <el-button type="primary" style="margin-top: 12px" @click="savePlan">保存计划</el-button>
      </el-tab-pane>

      <!-- 动作库与 PR -->
      <el-tab-pane label="动作库 · PR" name="lib">
        <div class="lib-bar">
          <el-radio-group v-model="filterPart" @change="loadExercises">
            <el-radio-button v-for="(n, k) in partNames" :key="k" :label="n" :value="k" />
          </el-radio-group>
          <div class="add-ex">
            <el-input v-model="newExName" placeholder="新动作名" style="width: 160px" />
            <el-button type="primary" @click="addExercise">添加动作</el-button>
          </div>
        </div>

        <div class="mt">
          <DataList :rows="filteredExercises" row-key="id" empty-text="这个部位还没有动作">
            <el-table-column prop="name" label="动作" />
            <el-table-column label="部位" width="160">
              <template #default="{ row }">{{ partNames[row.part] }}</template>
            </el-table-column>
            <el-table-column label="" width="70">
              <template #default="{ row }">
                <el-button text type="danger" size="small" @click="delExercise(row)">删除</el-button>
              </template>
            </el-table-column>
            <template #card="{ row }">
              <div class="row-between">
                <span class="record-name">{{ row.name }}</span>
                <el-button text type="danger" size="small" @click="delExercise(row)">删除</el-button>
              </div>
              <span class="pill pill--brand">{{ partNames[row.part] || row.part }}</span>
            </template>
          </DataList>
        </div>

        <div class="list-head">PR 个人纪录</div>
        <DataList :rows="filteredPrs" row-key="exercise_id" empty-text="还没有 PR 记录">
          <el-table-column prop="exercise_name" label="动作" width="140" />
          <el-table-column label="最好成绩" width="170">
            <template #default="{ row }">{{ row.weight }}kg × {{ row.reps }}次</template>
          </el-table-column>
          <el-table-column prop="date" label="达成日期" width="120" />
          <el-table-column label="部位" width="120">
            <template #default="{ row }">{{ partNames[row.part] }}</template>
          </el-table-column>
          <template #card="{ row }">
            <div class="row-between">
              <span class="record-name">{{ row.exercise_name }}</span>
              <span class="stat-num">{{ row.weight }}<span class="unit">kg</span></span>
            </div>
            <div class="row-between record-sub">
              <span class="muted">{{ row.date }} · {{ row.reps }} 次</span>
              <span class="pill pill--brand">{{ partNames[row.part] || row.part }}</span>
            </div>
          </template>
        </DataList>
      </el-tab-pane>

      <!-- 身体数据 -->
      <el-tab-pane label="身体数据" name="body">
        <div class="income-add">
          <el-date-picker v-model="bodyForm.date" type="date" value-format="YYYY-MM-DD" style="width: 150px" />
          <el-input-number v-model="bodyForm.weight" :min="30" :max="200" :step="0.1" placeholder="体重kg" style="width: 130px" />
          <el-input-number v-model="bodyForm.bodyfat" :min="3" :max="60" :step="0.1" placeholder="体脂%" style="width: 130px" />
          <el-button type="primary" @click="addBody">记录</el-button>
        </div>

        <section class="card chart-card">
          <div class="card-title">
            <span>体重 / 体脂趋势</span>
            <span class="muted">kg · %</span>
          </div>
          <div ref="bodyChartRef" class="chart" />
        </section>

        <div class="mt">
          <DataList :rows="filteredBodies" row-key="id" empty-text="还没有身体数据">
            <el-table-column prop="date" label="日期" width="110" />
            <el-table-column prop="weight" label="体重kg" width="100" />
            <el-table-column prop="bodyfat" label="体脂%" width="100" />
            <el-table-column label="" width="70">
              <template #default="{ row }">
                <el-button text type="danger" size="small" @click="delBody(row)">删除</el-button>
              </template>
            </el-table-column>
            <template #card="{ row }">
              <div class="row-between">
                <span class="muted">{{ row.date }}</span>
                <span class="stat-num">{{ row.weight }}<span class="unit">kg</span></span>
              </div>
              <div class="row-between">
                <span class="muted">体脂 {{ row.bodyfat }}%</span>
                <el-button text type="danger" size="small" @click="delBody(row)">删除</el-button>
              </div>
            </template>
          </DataList>
        </div>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import * as echarts from 'echarts'
import { get, post, put, del } from '../api'
import { todayLocal } from '../utils/date'
import { chartColors, chartBase, chartAxis, onThemeChange, THEME_EVENT } from '../utils/chart-theme'
import PageHeader from '../components/PageHeader.vue'
import DataList from '../components/DataList.vue'
import RemoteSearch from '../components/RemoteSearch.vue'
import { matchKeyword } from '../utils/filter.js'

const partNames = { push: '推（胸肩三头）', pull: '拉（背二头）', legs: '腿', upper: '上肢', lower: '下肢', full: '全身', rest: '休息' }
const tab = ref('today')
const streak = ref(0)
const today = ref(null)
const todaySets = ref([])
const pick = ref(null)
const q = reactive({ sets: 5, reps: 5, weight: 40 })
const logForm = reactive({ feeling: '', soreness: '' })
const planForm = reactive({})
const filterPart = ref('push')
const exercises = ref([])
const prs = ref([])
const bodies = ref([])
const newExName = ref('')
const bodyForm = reactive({ date: todayLocal(), weight: null, bodyfat: null })
let chart = null
const bodyChartRef = ref(null)

// 板块内搜索：一个关键词覆盖四个 tab
const kw = ref('')
const filteredSets = computed(() => todaySets.value.filter(r => matchKeyword(r, kw.value, ['exercise_name', 'note'])))
const filteredExercises = computed(() => exercises.value.filter(e => matchKeyword(e, kw.value, ['name', 'part'])))
const filteredPrs = computed(() => prs.value.filter(p => matchKeyword(p, kw.value, ['exercise_name'])))
const filteredBodies = computed(() => bodies.value.filter(b => matchKeyword(b, kw.value, ['date'])))
const filteredPlanDays = computed(() => {
  const days = [1, 2, 3, 4, 5, 6, 7]
  const k = kw.value
  if (!k) return days
  return days.filter(d => String(partNames[planForm[d]] || '').toLowerCase().includes(k.toLowerCase()))
})

const todayStats = computed(() => {
  const rows = todaySets.value || []
  return {
    count: new Set(rows.map(r => r.exercise_id)).size,
    sets: rows.reduce((sum, r) => sum + Number(r.sets || 0), 0),
    volume: Math.round(rows.reduce((sum, r) => sum + Number(r.volume || 0), 0))
  }
})

async function loadAll() {
  streak.value = (await get('/api/fitness/streak')).streak
  today.value = await get('/api/fitness/today')
  todaySets.value = await get('/api/fitness/sets')
  const plan = await get('/api/fitness/plan')
  for (let i = 1; i <= 7; i++) planForm[i] = plan[i]
  prs.value = await get('/api/fitness/prs')
  bodies.value = await get('/api/fitness/body')
  await loadExercises()
  renderChart()
}

async function loadExercises() {
  exercises.value = await get(`/api/fitness/exercises?part=${filterPart.value}`)
}

async function logSet() {
  if (!pick.value) return ElMessage.warning('先选动作')
  const r = await post('/api/fitness/sets', { exercise_id: pick.value, ...q })
  if (r.newPr) ElMessage.success(`🔥 破 PR！${r.pr.weight}kg × ${r.pr.reps}次`)
  todaySets.value = await get('/api/fitness/sets')
  prs.value = await get('/api/fitness/prs')
  streak.value = (await get('/api/fitness/streak')).streak
}

async function delSet(r) {
  await del(`/api/fitness/sets/${r.id}`)
  loadAll()
}

async function saveLog() {
  await post('/api/fitness/logs', { ...logForm })
  ElMessage.success('日志已保存')
}

async function savePlan() {
  await put('/api/fitness/plan', { ...planForm })
  ElMessage.success('计划已保存')
  today.value = await get('/api/fitness/today')
}

async function addExercise() {
  if (!newExName.value) return ElMessage.warning('填写动作名')
  await post('/api/fitness/exercises', { name: newExName.value, part: filterPart.value })
  newExName.value = ''
  loadExercises()
}

async function delExercise(e) {
  await ElMessageBox.confirm(`删除动作「${e.name}」？`, '确认', { type: 'warning' })
  await del(`/api/fitness/exercises/${e.id}`)
  loadExercises()
}

async function addBody() {
  if (!bodyForm.weight && !bodyForm.bodyfat) return ElMessage.warning('填体重或体脂')
  await post('/api/fitness/body', { ...bodyForm })
  bodies.value = await get('/api/fitness/body')
  renderChart()
}

async function delBody(b) {
  await del(`/api/fitness/body/${b.id}`)
  bodies.value = await get('/api/fitness/body')
  renderChart()
}

function renderChart() {
  if (!bodyChartRef.value) return
  if (!chart) chart = echarts.init(bodyChartRef.value)
  const rows = bodies.value
  const c = chartColors()
  const base = chartBase()
  chart.setOption({
    ...base,
    color: [c.series[0], c.series[2]],
    tooltip: { ...base.tooltip, trigger: 'axis' },
    legend: { data: ['体重kg', '体脂%'], top: 0, itemWidth: 14, itemHeight: 8, textStyle: { color: c.text, fontSize: 12 } },
    grid: { left: 8, right: 12, top: 34, bottom: 4, containLabel: true },
    xAxis: { type: 'category', data: rows.map(r => r.date), ...chartAxis() },
    yAxis: { type: 'value', scale: true, ...chartAxis() },
    series: [
      { name: '体重kg', type: 'line', smooth: true, data: rows.map(r => r.weight), areaStyle: { color: c.seriesSoft[0] } },
      { name: '体脂%', type: 'line', smooth: true, data: rows.map(r => r.bodyfat) }
    ]
  }, true)
  chart.resize()
}

const redrawChart = () => renderChart()
function onResize() { chart?.resize() }
let offTheme = null
watch(tab, t => { if (t === 'body') nextTick(() => renderChart()) })
onMounted(() => {
  offTheme = onThemeChange(redrawChart)
  loadAll()
  window.addEventListener('resize', onResize)
})
onUnmounted(() => {
  if (typeof offTheme === 'function') offTheme()
  else window.removeEventListener(THEME_EVENT, redrawChart)
  window.removeEventListener('resize', onResize)
  chart?.dispose()
})
</script>

<style scoped>
.fitness-page { display: flex; flex-direction: column; gap: var(--s-4); }
.today-head { display: flex; align-items: baseline; gap: var(--s-3); margin-bottom: var(--s-4); flex-wrap: wrap; }
.today-part { font-size: var(--fs-22); font-weight: 700; color: var(--brand-500); }
.today-part.rest { color: var(--text-3); }
.today-tip { color: var(--text-3); font-size: var(--fs-13); }
.stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--s-3); margin-bottom: var(--s-4); }
.stat { display: flex; flex-direction: column; gap: 2px; background: var(--bg-subtle); border-radius: var(--r-md); padding: var(--s-3) var(--s-4); }
.quick-log {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) repeat(3, minmax(0, 0.7fr)) auto;
  gap: var(--s-2); align-items: end;
}
.q-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.q-label { color: var(--text-3); font-size: var(--fs-11); }
.record-list { margin-top: var(--s-3); }
.record-name { font-size: var(--fs-14); font-weight: 600; color: var(--text-1); }
.record-sub { margin-top: var(--s-2); }
.mt { margin-top: var(--s-3); }
.log-box { border: 1px dashed var(--border-strong); border-radius: var(--r-md); padding: var(--s-4); margin-top: var(--s-4); max-width: 520px; }
.sim-title { font-weight: 600; margin-bottom: var(--s-3); font-size: var(--fs-13); color: var(--text-2); }
.plan-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: var(--s-2); max-width: 760px; }
.plan-day-name { text-align: center; margin-bottom: 6px; font-weight: 600; font-size: var(--fs-13); }
.lib-bar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: var(--s-3); }
.add-ex { display: flex; gap: var(--s-2); }
.list-head { font-weight: 600; margin: var(--s-5) 0 var(--s-3); font-size: var(--fs-13); color: var(--text-2); }
.income-add { display: flex; gap: var(--s-2); align-items: center; margin-bottom: var(--s-4); flex-wrap: wrap; }
.chart-card { height: 260px; display: flex; flex-direction: column; margin-bottom: var(--s-3); }
.chart-card .card-title { flex-shrink: 0; }
.chart { flex: 1; min-height: 0; width: 100%; }
@media (max-width: 767px) {
  .plan-grid { grid-template-columns: repeat(2, 1fr); }
  .stats { gap: var(--s-2); }
  .quick-log { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .q-field--pick { grid-column: 1 / -1; }
  .q-submit { grid-column: 1 / -1; }
}
</style>