<template>
  <div>
    <PageHeader title="月度报表" subtitle="本月支出分布与结余" />
    <div class="report-bar">
      <el-date-picker v-model="month" type="month" value-format="YYYY-MM" :clearable="false" style="width: 140px" @change="loadPage" />
    </div>
    <div class="report-wrap">
      <div ref="pieRef" class="pie-chart" />
      <div>
        <div class="report-sum">
          支出 <b class="neg">¥{{ report?.totalExpense ?? 0 }}</b> · 收入 <b class="pos">¥{{ report?.totalIncome ?? 0 }}</b> · 结余
          <b :class="(report?.balance ?? 0) >= 0 ? 'pos' : 'neg'">¥{{ report?.balance ?? 0 }}</b>
        </div>
        <el-table :data="report?.top || []" size="small" style="max-width: 420px">
          <el-table-column type="index" label="#" width="50" />
          <el-table-column prop="date" label="日期" width="100" />
          <el-table-column prop="category" label="分类" width="80" />
          <el-table-column prop="note" label="备注" />
          <el-table-column prop="amount" label="金额" width="100">
            <template #default="{ row }">¥{{ row.amount }}</template>
          </el-table-column>
        </el-table>
        <div class="income-kind">
          <div v-for="k in report?.incomeByKind || []" :key="k.kind">{{ k.kind }}：¥{{ k.amount }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted, nextTick } from 'vue'
import * as echarts from 'echarts'
import { get } from '../api'
import PageHeader from '../components/PageHeader.vue'
import { chartColors } from '../utils/chart-theme'

const month = ref(new Date().toISOString().slice(0, 7))
const report = ref(null)
let chart = null
const pieRef = ref(null)

async function loadPage() {
  report.value = await get(`/api/finance/report?month=${month.value}`)
  await nextTick()
  renderPie()
}

function renderPie() {
  if (!pieRef.value) return
  if (!chart) chart = echarts.init(pieRef.value)
  const theme = chartColors()
  chart.setOption({
    color: theme.series,
    tooltip: { trigger: 'item', formatter: '{b}: ¥{c} ({d}%)', backgroundColor: theme.tooltipBg, borderColor: theme.tooltipBorder, textStyle: { color: theme.tooltipText } },
    series: [{
      type: 'pie', radius: ['38%', '68%'],
      data: (report.value?.byCategory || []).map(c => ({ name: c.category, value: c.amount })),
      label: { formatter: '{b}\n¥{c}', color: theme.text }
    }]
  })
}

function onResize() { chart?.resize() }
onMounted(() => { loadPage(); window.addEventListener('resize', onResize) })
onUnmounted(() => { window.removeEventListener('resize', onResize); chart?.dispose() })
</script>

<style scoped>
.report-bar { margin-bottom: 14px; }
.report-wrap { display: flex; gap: 30px; align-items: flex-start; flex-wrap: wrap; }
.pie-chart { width: 340px; height: 310px; }
.report-sum { margin-bottom: 10px; font-size: 15px; }
.pos { color: var(--el-color-success); }
.neg { color: var(--el-color-danger); }
.income-kind { margin-top: 10px; color: var(--el-text-color-secondary); line-height: 1.8; }
</style>