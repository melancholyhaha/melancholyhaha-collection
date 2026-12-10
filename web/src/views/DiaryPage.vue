<template>
  <div>
    <PageHeader title="日记与情绪">
      <span class="pill">{{ today }}</span>
    </PageHeader>

    <el-row :gutter="16" class="diary-row">
      <el-col :xs="24" :sm="24" :md="14" class="diary-col">
        <div class="stack">
          <div class="card">
            <div class="card-title">
              <span>今天的日记</span>
              <span class="muted">{{ today }}</span>
            </div>
            <el-input
              v-model="form.content"
              type="textarea"
              :rows="4"
              resize="none"
              placeholder="一句话记录今天"
            />
            <div class="write-bar">
              <div class="mood-picker">
                <span class="muted">心情</span>
                <button
                  v-for="(e, i) in moods"
                  :key="i"
                  type="button"
                  class="mood"
                  :class="{ 'is-on': form.mood === i + 1 }"
                  :aria-label="moodLabels[i]"
                  :aria-pressed="form.mood === i + 1"
                  :title="moodLabels[i]"
                  @click="form.mood = i + 1"
                >{{ e }}</button>
              </div>
              <div class="row write-actions">
                <el-button type="primary" @click="save">保存今天</el-button>
                <span v-if="todayDiary" class="muted">已保存过，保存会覆盖</span>
              </div>
            </div>
          </div>

          <div class="diary-stat">
            <span>本月已写 <b>{{ monthCount }}</b> 篇</span>
            <span class="dot">·</span>
            <span>最长连续 <b>{{ maxStreak }}</b> 天</span>
          </div>

          <div v-if="lastYear?.diary" class="card ly-card">
            <div class="card-title">
              <span>去年的今天</span>
              <span class="muted">{{ lastYear.date }}</span>
            </div>
            <div class="ly-content">{{ lastYear.diary.content }}</div>
            <div class="ly-mood muted">当时心情：{{ moods[lastYear.diary.mood - 1] }} {{ moodLabels[lastYear.diary.mood - 1] }}</div>
          </div>
        </div>
      </el-col>

      <el-col :xs="24" :sm="24" :md="10" class="diary-col">
        <div class="card chart-card">
          <div class="card-title">
            <span>近 30 天情绪曲线</span>
            <span class="pill">{{ curve.length }} 天记录</span>
          </div>
          <div v-if="curve.length && curve.length < 7" class="muted chart-tip">记录满 7 天后曲线更准</div>
          <div ref="moodChartRef" class="mood-chart" />
        </div>
      </el-col>
    </el-row>

    <div class="card list-card">
      <div class="card-title">
        <span>日记列表</span>
        <span class="pill">{{ list.length }} 篇</span>
      </div>

      <RemoteSearch v-if="list.length" class="page-search" placeholder="搜索日记正文或日期" scope="diary" />
      <div v-if="list.length" class="card-list">
        <div v-for="d in filteredList" :key="d.id" class="card-list__item diary-item" :data-diary-id="d.id" :class="{ 'is-target': highlightId === d.id }">
          <div class="diary-head">
            <span class="diary-date">{{ d.date }}</span>
            <span class="pill" :class="moodPill(d.mood)">{{ moods[d.mood - 1] }} {{ moodLabels[d.mood - 1] }}</span>
            <span class="flex-1" />
            <el-button text type="danger" size="small" @click="delDiary(d)">删除</el-button>
          </div>
          <div class="diary-text clamp-2">{{ d.content }}</div>
        </div>
      </div>

      <EmptyState
        v-else
        icon="Notebook"
        title="还没有日记"
        description="写下第一句，情绪曲线就开始生长"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onUnmounted, nextTick, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRoute } from 'vue-router'
import * as echarts from 'echarts'
import PageHeader from '../components/PageHeader.vue'
import EmptyState from '../components/EmptyState.vue'
import RemoteSearch from '../components/RemoteSearch.vue'
import { chartColors, chartBase, chartAxis, onThemeChange, THEME_EVENT } from '../utils/chart-theme'
import { get, post, del } from '../api'
import { todayLocal } from '../utils/date'


const moods = ['😭', '😢', '😕', '😐', '🙂', '😄', '🤩']
const moodLabels = ['很难受', '低落', '有点闷', '平静', '不错', '开心', '超棒']
const today = todayLocal()
const form = reactive({ content: '', mood: 4 })
const todayDiary = ref(null)
const lastYear = ref(null)
const list = ref([])
const kw = ref('')
const filteredList = computed(() => {
  const k = kw.value
  if (!k) return list.value
  return list.value.filter(d => String(d.content || '').includes(k) || String(d.date).includes(k))
})

// 搜索跳转：按日期高亮并滚动到该条日记
const route = useRoute()
const highlightId = ref(null)
watch([() => route.query, list], ([q]) => {
  if (!q || !q.date) return
  const item = list.value.find(d => d.date === q.date)
  if (!item) return
  highlightId.value = item.id
  nextTick(() => {
    document.querySelector(`[data-diary-id="${item.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  })
  setTimeout(() => { highlightId.value = null }, 2000)
}, { immediate: true })
const curve = ref([])
const monthCount = computed(() => list.value.filter(d => String(d.date || '').startsWith(today.slice(0, 7))).length)
const maxStreak = computed(() => {
  const days = [...new Set(list.value.map(d => String(d.date || '')).filter(Boolean))].sort()
  let best = 0
  let cur = 0
  let prev = null
  for (const s of days) {
    const t = Date.parse(`${s}T00:00:00`)
    if (prev !== null && t - prev === 86400000) cur += 1
    else cur = 1
    best = Math.max(best, cur)
    prev = t
  }
  return best
})
let chart = null
let curveCache = []
const moodChartRef = ref(null)

function moodPill(mood) {
  if (mood <= 2) return 'pill--danger'
  if (mood === 3) return 'pill--warn'
  if (mood >= 5) return 'pill--ok'
  return ''
}

async function loadAll() {
  const t = await get('/api/diary/today')
  todayDiary.value = t.diary
  if (t.diary) { form.content = t.diary.content; form.mood = t.diary.mood }
  lastYear.value = await get('/api/diary/last-year')
  list.value = await get('/api/diary/list')
  const data = await get('/api/diary/mood-curve')
  curve.value = data
  await nextTick()
  renderChart(data)
}

function renderChart(data) {
  if (data) curveCache = data
  if (!moodChartRef.value) return
  if (!chart) chart = echarts.init(moodChartRef.value)

  const c = chartColors()
  const base = chartBase()

  const moodValues = curveCache.map(item => item.mood)
  const validCount = moodValues.filter(v => v !== null && v !== undefined && v !== '').length

  chart.setOption({
    textStyle: base.textStyle,
    grid: { left: 64, right: 28, top: 16, bottom: 8 },
    tooltip: {
      ...base.tooltip,
      trigger: 'axis',
      formatter: (ps) => `${ps[0].axisValue}<br/>心情：${ps[0].value ? moods[ps[0].value - 1] : '未记录'}`
    },
    xAxis: {
      type: 'category',
      data: curveCache.map(item => item.date.slice(5)),
      ...chartAxis(),
      axisLabel: { color: c.text, fontSize: 11, margin: 10 }
    },
    yAxis: {
      type: 'value',
      min: 1, max: 7, interval: 1,
      ...chartAxis(),
      axisLabel: { fontSize: 16, width: 42, overflow: 'truncate', margin: 8, formatter: v => moods[Math.round(v) - 1] || '' }
    },
    series: [{
      type: validCount < 3 ? 'scatter' : 'line',
      smooth: true,
      connectNulls: true,
      showAllSymbol: true,
      symbol: 'circle',
      data: moodValues,
      lineStyle: { color: c.series[2], width: 2 },
      itemStyle: { color: c.series[2] },
      symbolSize: 8
    }]
  }, true)
}

function handleTheme() {
  renderChart(curveCache)
}

async function save() {
  if (!form.content.trim()) return ElMessage.warning('写点什么吧')
  await post('/api/diary', { content: form.content, mood: form.mood })
  ElMessage.success('已保存')
  loadAll()
}

async function delDiary(d) {
  try {
    await ElMessageBox.confirm(`删除 ${d.date} 的日记？`, '确认', { type: 'warning' })
  } catch { return }
  try {
    await del(`/api/diary/${d.id}`)
    ElMessage.success('已删除')
    loadAll()
  } catch (e) {
    ElMessage.error(e.message || '删除失败')
  }
}

function onResize() { chart?.resize() }
onMounted(() => {
  loadAll()
  window.addEventListener('resize', onResize)
  onThemeChange(handleTheme)
})
onUnmounted(() => {
  window.removeEventListener('resize', onResize)
  window.removeEventListener(THEME_EVENT, handleTheme)
  chart?.dispose()
})
</script>

<style scoped>
.diary-col { margin-bottom: var(--s-4); }
.write-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-3);
  margin-top: var(--s-3);
  flex-wrap: wrap;
}
.mood-picker { display: flex; align-items: center; gap: var(--s-1); }
.mood {
  width: 34px;
  height: 34px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--r-sm);
  background: transparent;
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
  opacity: .45;
  transition: opacity var(--t-fast), background-color var(--t-fast), border-color var(--t-fast);
}
.mood:hover { opacity: .8; background: var(--bg-hover); }
.mood.is-on {
  opacity: 1;
  background: var(--brand-50);
  border-color: var(--brand-200);
  transform: scale(1.06);
}
.write-actions { margin-left: auto; }

.ly-card { border-color: var(--brand-200); }
.ly-content { font-size: var(--fs-14); line-height: 1.7; color: var(--text-2); white-space: pre-wrap; }
.ly-mood { margin-top: var(--s-2); }

.diary-row { align-items: flex-start; }
.chart-card { height: auto; }
.mood-chart { width: 100%; height: 260px; }
.chart-tip { margin-bottom: 6px; }
.diary-stat {
  display: flex; gap: 6px; align-items: baseline;
  font-size: 12.5px; color: var(--text-2);
  padding: 10px 14px; border-radius: 12px;
  background: rgba(255, 255, 255, .55);
}
.diary-stat b { color: var(--text-1); font-variant-numeric: tabular-nums; }
html.dark .diary-stat { background: rgba(255, 255, 255, .07); }

.list-card { padding: var(--s-4) var(--s-5) var(--s-5); }
.diary-item { display: flex; flex-direction: column; gap: var(--s-2); }
.diary-item.is-target { outline: 2px solid var(--brand-500); outline-offset: 1px; }
.diary-head { display: flex; align-items: center; gap: var(--s-2); }
.diary-date {
  font-size: var(--fs-14);
  font-weight: 600;
  color: var(--text-1);
  font-variant-numeric: tabular-nums;
}
.diary-text { font-size: var(--fs-13); line-height: 1.6; color: var(--text-2); }

@media (max-width: 767px) {
  .mood { width: 36px; height: 36px; font-size: 20px; }
  .chart-card { height: auto; }
  .mood-chart { height: 200px; }
  .list-card { padding: var(--s-3); }
}
</style>