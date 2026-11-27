<template>
  <div>
    <div class="page-title">日记与情绪</div>

    <el-card shadow="never" class="write-card">
      <template #header><b>✍️ {{ today }} · 今天的日记</b></template>
      <el-input
        v-model="form.content"
        type="textarea"
        :rows="3"
        placeholder="一句话记录今天（点麦克风说话也行）"
      />
      <div class="write-bar">
        <VoiceInput @result="t => form.content = (form.content ? form.content + ' ' : '') + t" />
        <div class="mood-picker">
          <span class="tip">心情：</span>
          <span v-for="(e, i) in moods" :key="i" class="mood-emoji" :class="{ on: form.mood === i + 1 }" @click="form.mood = i + 1">{{ e }}</span>
        </div>
        <el-button type="primary" @click="save">保存今天</el-button>
        <span class="tip" v-if="todayDiary">已保存过，保存会覆盖</span>
      </div>
    </el-card>

    <el-card v-if="lastYear?.diary" shadow="never" class="ly-card">
      <template #header><b>🕰 去年的今天（{{ lastYear.date }}）</b></template>
      <div class="ly-content">{{ lastYear.diary.content }}</div>
      <div class="ly-mood">当时心情：{{ moods[lastYear.diary.mood - 1] }}</div>
    </el-card>

    <el-card shadow="never" class="chart-card">
      <template #header><b>📈 近 30 天情绪曲线</b></template>
      <div ref="moodChartRef" class="mood-chart" />
    </el-card>

    <el-card shadow="never">
      <template #header><b>📚 日记列表</b></template>
      <div v-for="d in list" :key="d.id" class="diary-row">
        <span class="diary-date">{{ d.date }}</span>
        <span class="diary-mood">{{ moods[d.mood - 1] }}</span>
        <span class="flex-1">{{ d.content }}</span>
        <el-button text type="danger" size="small" @click="delDiary(d)">删除</el-button>
      </div>
      <div v-if="!list.length" class="tip" style="padding: 10px 0">还没有日记，写下第一句吧</div>
    </el-card>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, onUnmounted, nextTick } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import * as echarts from 'echarts'
import { get, post, del } from '../api'
import VoiceInput from '../components/VoiceInput.vue'

const moods = ['😢', '😐', '🙂', '😄', '🤩']
const today = new Date().toISOString().slice(0, 10)
const form = reactive({ content: '', mood: 3 })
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
  chart.setOption({
    tooltip: { trigger: 'axis', formatter: (ps) => `${ps[0].axisValue}<br/>心情：${ps[0].value ? moods[ps[0].value - 1] : '未记录'}` },
    xAxis: { type: 'category', data: curve.map(c => c.date.slice(5)) },
    yAxis: { type: 'value', min: 0.5, max: 5.5, interval: 1, axisLabel: { formatter: v => moods[v - 1] || '' } },
    series: [{
      type: 'line', smooth: true, connectNulls: true,
      data: curve.map(c => c.mood),
      lineStyle: { color: '#E6A23C' },
      itemStyle: { color: '#E6A23C' },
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
.write-card { margin-bottom: 14px; }
.write-bar { display: flex; align-items: center; gap: 14px; margin-top: 12px; flex-wrap: wrap; }
.mood-picker { display: flex; align-items: center; gap: 8px; }
.mood-emoji { font-size: 26px; cursor: pointer; opacity: .45; transition: all .15s; }
.mood-emoji.on { opacity: 1; transform: scale(1.25); }
.ly-card { margin-bottom: 14px; background: var(--el-fill-color-light); }
.ly-content { font-size: 15px; line-height: 1.7; }
.ly-mood { margin-top: 6px; color: var(--el-text-color-secondary); }
.chart-card { margin-bottom: 14px; }
.mood-chart { width: 100%; height: 220px; }
.diary-row { display: flex; align-items: center; gap: 10px; padding: 9px 6px; border-bottom: 1px solid var(--el-border-color-lighter); }
.diary-date { color: var(--el-text-color-secondary); width: 92px; }
.diary-mood { font-size: 18px; }
.flex-1 { flex: 1; }
.tip { color: var(--el-text-color-secondary); font-size: 12px; }
</style>