<template>
  <div>
    <PageHeader title="月度报表" subtitle="支出结构、Top 支出与收入构成">
      <el-date-picker
        v-model="month" type="month" value-format="YYYY-MM" :clearable="false"
        class="month-pick" @change="loadPage"
      />
    </PageHeader>

    <FinanceSearchBox />

    <div class="row report-pills">
      <span class="pill pill--danger">支出 ¥{{ report?.totalExpense ?? 0 }}</span>
      <span class="pill pill--ok">收入 ¥{{ report?.totalIncome ?? 0 }}</span>
      <span class="pill" :class="(report?.balance ?? 0) >= 0 ? 'pill--brand' : 'pill--warn'">
        结余 ¥{{ report?.balance ?? 0 }}
      </span>
    </div>

    <el-row :gutter="16">
      <el-col :xs="24" :sm="12" :md="12">
        <div class="card chart-card">
          <div class="card-title">
            <span>支出结构</span>
            <span class="muted">按分类</span>
          </div>
          <div ref="pieRef" class="chart" />
        </div>
      </el-col>
      <el-col :xs="24" :sm="12" :md="12">
        <div class="card chart-card">
          <div class="card-title">
            <span>收入构成</span>
            <span class="muted">按类型</span>
          </div>
          <div ref="barRef" class="chart chart--bar" />
        </div>
      </el-col>
    </el-row>

    <div class="card">
      <div class="card-title">
        <span>本月支出 Top {{ (report?.top || []).length }}</span>
        <span class="muted">{{ month }}</span>
      </div>

      <EmptyState
        v-if="!(report?.top || []).length" icon="Wallet" title="本月还没有支出"
        description="记几笔，这里就会排出花得最多的几项"
      />

      <DataList v-else :rows="report?.top || []" row-key="id" size="small" empty-text="本月还没有支出">
        <el-table-column type="index" label="#" width="50" />
        <el-table-column prop="date" label="日期" width="110" />
        <el-table-column label="分类" width="90">
          <template #default="{ row }">{{ row.category || '未分类' }}</template>
        </el-table-column>
        <el-table-column prop="note" label="备注" />
        <el-table-column label="金额" width="100">
          <template #default="{ row }">¥{{ row.amount }}</template>
        </el-table-column>

        <template #card="{ row }">
          <div class="row-between">
            <span class="flex-1 truncate">{{ row.note || '无备注' }}</span>
            <b class="amount">¥{{ row.amount }}</b>
          </div>
          <div class="row-between card-sub">
            <span class="muted">{{ row.date }}</span>
            <span class="pill">{{ row.category || '未分类' }}</span>
          </div>
        </template>
      </DataList>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted, nextTick } from 'vue'
import * as echarts from 'echarts'
import { get } from '../api'
import PageHeader from '../components/PageHeader.vue'
import FinanceSearchBox from '../components/FinanceSearchBox.vue'
import EmptyState from '../components/EmptyState.vue'
import DataList from '../components/DataList.vue'
import { chartColors, chartBase, chartAxis, onThemeChange, THEME_EVENT } from '../utils/chart-theme'
import { monthLocal } from '../utils/date'

const month = ref(monthLocal())
const report = ref(null)
let pieChart = null
let barChart = null
const pieRef = ref(null)
const barRef = ref(null)

async function loadPage() {
  report.value = await get(`/api/finance/report?month=${month.value}`)
  await nextTick()
  renderAll()
}

function renderAll() {
  renderPie()
  renderBar()
}

function renderPie() {
  if (!pieRef.value) return
  if (!pieChart) pieChart = echarts.init(pieRef.value)
  const c = chartColors()
  const base = chartBase()
  const rows = report.value?.byCategory || []
  pieChart.setOption({
    ...base,
    tooltip: { ...base.tooltip, trigger: 'item', formatter: '{b}: ¥{c} ({d}%)' },
    title: rows.length ? undefined : {
      text: '本月还没有支出', left: 'center', top: 'middle',
      textStyle: { color: c.text, fontSize: 12, fontWeight: 400 }
    },
    series: [{
      type: 'pie',
      radius: ['42%', '70%'],
      center: ['50%', '52%'],
      data: rows.map((x, i) => ({
        name: x.category,
        value: x.amount,
        itemStyle: { color: c.series[i % c.series.length], borderColor: c.tooltipBg, borderWidth: 2, borderRadius: 4 }
      })),
      label: { color: c.textStrong, fontSize: 11, formatter: '{b}\n¥{c}' },
      labelLine: { lineStyle: { color: c.axis } },
      emphasis: { scaleSize: 4 }
    }]
  }, true)
}

function renderBar() {
  if (!barRef.value) return
  if (!barChart) barChart = echarts.init(barRef.value)
  const c = chartColors()
  const base = chartBase()
  const rows = report.value?.incomeByKind || []
  barChart.setOption({
    ...base,
    grid: { left: 8, right: 56, top: 12, bottom: 4, containLabel: true },
    tooltip: {
      ...base.tooltip,
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: p => `${p[0].name}: ¥${p[0].value}`
    },
    title: rows.some(r => r.amount > 0) ? undefined : {
      text: '本月还没有收入', left: 'center', top: 'middle',
      textStyle: { color: c.text, fontSize: 12, fontWeight: 400 }
    },
    xAxis: { type: 'value', ...chartAxis() },
    yAxis: { type: 'category', data: rows.map(r => r.kind), ...chartAxis({ splitLine: { show: false } }) },
    series: [{
      type: 'bar',
      data: rows.map(r => r.amount),
      barWidth: 12,
      itemStyle: { color: c.series[1], borderRadius: [0, 4, 4, 0] },
      label: { show: true, position: 'right', color: c.text, fontSize: 11, formatter: '¥{c}' }
    }]
  }, true)
}

function onResize() {
  pieChart?.resize()
  barChart?.resize()
}

let offTheme = null
onMounted(() => {
  loadPage()
  window.addEventListener('resize', onResize)
  const rerender = () => renderAll()
  const off = onThemeChange(rerender)
  // chart-theme 的 onThemeChange 未返回取消函数时，自行摘除监听
  offTheme = typeof off === 'function' ? off : () => window.removeEventListener(THEME_EVENT, rerender)
})
onUnmounted(() => {
  window.removeEventListener('resize', onResize)
  offTheme?.()
  pieChart?.dispose()
  barChart?.dispose()
})
</script>

<style scoped>
.month-pick { width: 140px; }
.report-pills { flex-wrap: wrap; margin-bottom: var(--s-4); }
.chart-card { margin-bottom: var(--s-4); }
.chart { width: 100%; height: 300px; }
.amount { font-variant-numeric: tabular-nums; color: var(--text-1); }
.card-sub { margin-top: var(--s-2); }
@media (max-width: 767px) {
  .month-pick { width: 100%; }
  .chart { height: 240px; }
  .chart--bar { height: 200px; }
}
</style>