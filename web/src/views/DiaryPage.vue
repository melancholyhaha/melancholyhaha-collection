<template>
  <div>
    <PageHeader title="日记与情绪" subtitle="写一句就好，回头看会有迹可循" />

    <div class="card write-card">
      <div class="card-title">{{ today }} · 今天的日记</div>
      <el-input
        v-model="form.content"
        type="textarea"
        :rows="3"
        placeholder="一句话记录今天"
      />
      <div class="write-bar">
        <div class="mood-picker">
          <span class="tip">心情：</span>
          <span v-for="(e, i) in moods" :key="i" class="mood-emoji" :class="{ on: form.mood === i + 1 }" @click="form.mood = i + 1">{{ e }}</span>
        </div>
        <el-button type="primary" @click="save">保存今天</el-button>
        <span class="tip" v-if="todayDiary">已保存过，保存会覆盖</span>
      </div>
    </div>

    <div v-if="lastYear?.diary" class="card ly-card">
      <div class="card-title">去年的今天（{{ lastYear.date }}）</div>
      <div class="ly-content">{{ lastYear.diary.content }}</div>
      <div class="ly-mood">当时心情：{{ moods[lastYear.diary.mood - 1] }}</div>
    </div>

    <div class="card chart-card">
      <div class="card-title">近 30 天情绪曲线</div>
      <div ref="moodChartRef" class="mood-chart" />
    </div>

    <div class="card">
      <div class="card-title">日记列表</div>
      <div v-for="d in list" :key="d.id" class="diary-row">
        <span class="diary-date">{{ d.date }}</span>
        <span class="diary-mood">{{ moods[d.mood - 1] }}</span>
        <span class="flex-1">{{ d.content }}</span>
        <el-button text type="danger" size="small" @click="delDiary(d)">删除</el-button>
      </div>
      <div v-if="!list.length" class="tip" style="padding: 10px 0">还没有日记，写下第一句吧</div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, onUnmounted, nextTick } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import * as echarts from 'echarts'
import { get, post, del } from '../api'
import PageHeader from '../components/PageHeader.vue'
import { chartColors } from '../utils/chart-theme'


const moods = ['😭', '😢', '😕', '😐', '🙂', '😄', '🤩']
const today = new Date().toISOString().slice(0, 10)
const form = reactive({ content: '', mood: 4 })
const todayDiary = ref(null)
const lastYear = ref(null)
const list = ref([])
let chart = null
const moodChartRef = ref(null)

async function loadAll() {
  const t = await get('/api/diary/today')
  todayDiary.value = t.diary
  if (t.diary) { form.content = t.diary.content; form.mood = t.diary.mood }
  lastYear.value = await get('/api/diary/last-year')
  list.value = await get('/api/diary/list')
  const curve = await get('/api/diary/mood-curve')
  await nextTick()
  renderChart(curve)
}

function renderChart(curve) {
  if (!moodChartRef.value) return
  if (!chart) chart = echarts.init(moodChartRef.value)
  const theme = chartColors()
  chart.setOption({
    color: theme.series,
    tooltip: { trigger: 'axis', formatter: (ps) => `${ps[0].axisValue}<br/>心情：${ps[0].value ? moods[ps[0].value - 1] : '未记录'}`, backgroundColor: theme.tooltipBg, borderColor: theme.tooltipBorder, textStyle: { color: theme.tooltipText } },
    grid: { left: 64, right: 30, top: 30, bottom: 30 },
    xAxis: { type: 'category', data: curve.map(c => c.date.slice(5)), axisLabel: { color: theme.text }, axisLine: { lineStyle: { color: theme.axis } } },
    yAxis: { type: 'value', min: 1, max: 7, interval: 1, axisLabel: { fontSize: 16, width: 42, overflow: 'truncate', margin: 8, formatter: v => moods[v - 1] || '' } },
    series: [{
      type: 'line', smooth: true, connectNulls: true,
      data: curve.map(c => c.mood),
      lineStyle: { color: theme.warn },
      itemStyle: { color: theme.warn },
      symbolSize: 8
    }]
  })
}

async function save() {
  if (!form.content.trim()) return ElMessage.warning('写点什么吧')
  await post('/api/diary', { content: form.content, mood: form.mood })
  ElMessage.success('已保存')
  loadAll()
}

async function delDiary(d) {
  await ElMessageBox.confirm(`删除 ${d.date} 的日记？`, '确认', { type: 'warning' })
  await fetch(`/api/diary/${d.id}`, { method: 'DELETE' })
  loadAll()
}

function onResize() { chart?.resize() }
onMounted(() => { loadAll(); window.addEventListener('resize', onResize) })
onUnmounted(() => { window.removeEventListener('resize', onResize); chart?.dispose() })
</script>

<style scoped>
.card-title { margin-bottom: 10px; font-size: 13px; font-weight: 600; color: var(--text-2); }
.write-card { margin-bottom: 14px; }
.write-bar { display: flex; align-items: center; gap: 14px; margin-top: 12px; flex-wrap: wrap; }
.mood-picker { display: flex; align-items: center; gap: 8px; }
.mood-emoji { font-size: 26px; cursor: pointer; opacity: .45; transition: all .15s; }
.mood-emoji.on { opacity: 1; transform: scale(1.25); }
.ly-card { margin-bottom: 14px; background: var(--bg-subtle); }
.ly-content { font-size: 15px; line-height: 1.7; color: var(--text-1); }
.ly-mood { margin-top: 6px; color: var(--text-2); }
.chart-card { margin-bottom: 14px; }
.mood-chart { width: 100%; height: 220px; }
.diary-row { display: flex; align-items: center; gap: 10px; padding: 9px 6px; border-bottom: 1px solid var(--border); flex-wrap: wrap; }
.diary-date { color: var(--text-3); width: 92px; }
.diary-mood { font-size: 18px; }
.flex-1 { flex: 1; }
.tip { color: var(--text-3); font-size: 12px; }
</style>