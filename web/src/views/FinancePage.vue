<template>
  <div>
    <div class="page-title">财务</div>

    <!-- 顶部：月份 + 总览 + 六类 -->
    <div class="fin-top">
      <el-date-picker v-model="month" type="month" value-format="YYYY-MM" :clearable="false" style="width: 140px" @change="loadAll" />
      <div class="total-box" :class="budget?.total?.level">
        <div class="total-label">{{ month }} 总预算</div>
        <div class="total-num">
          剩 <b>{{ budget?.total?.remaining ?? '-' }}</b> / {{ budget?.total?.limit ?? 0 }}
        </div>
        <el-progress :percentage="percentUsed" :color="totalColor" :stroke-width="12" style="margin-top: 6px" />
        <div class="income-line">
          本月收入 <b class="pos">¥{{ budget?.total?.totalIncome ?? 0 }}</b> ·
          结余 <b :class="(budget?.total?.balance ?? 0) >= 0 ? 'pos' : 'neg'">¥{{ budget?.total?.balance ?? 0 }}</b>
        </div>
        <el-tag v-if="budget?.total?.level === 'red'" type="danger" style="margin-top: 6px">⚠ 预算剩余不足 10%！</el-tag>
        <el-tag v-else-if="budget?.total?.level === 'orange'" type="warning" style="margin-top: 6px">剩余不足 20%</el-tag>
      </div>
      <div v-for="c in budget?.categories || []" :key="c.category" class="cat-card" :class="c.level">
        <div class="cat-name">{{ c.category }}</div>
        <div class="cat-spent">¥{{ c.spent }}</div>
        <div class="cat-limit">/ {{ c.limit }}</div>
        <el-progress :percentage="c.limit ? Math.min(100, Math.round(c.spent / c.limit * 100)) : 0" :color="levelColor(c.level)" :stroke-width="6" :show-text="false" />
      </div>
      <el-button type="primary" size="large" class="add-btn" :icon="Plus" @click="addOpen = true">记一笔</el-button>
    </div>

    <el-tabs v-model="tab">
      <!-- 流水 -->
      <el-tab-pane label="收支流水" name="list">
        <el-table :data="expenses" size="small" max-height="420">
          <el-table-column prop="date" label="日期" width="110" />
          <el-table-column prop="category" label="分类" width="90" />
          <el-table-column prop="amount" label="金额" width="110">
            <template #default="{ row }">¥{{ row.amount }}</template>
          </el-table-column>
          <el-table-column prop="note" label="备注" />
          <el-table-column label="" width="70">
            <template #default="{ row }">
              <el-button text type="danger" size="small" @click="delExpense(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <!-- 收入 -->
      <el-tab-pane label="收入" name="income">
        <div class="income-add">
          <el-input-number v-model="incForm.amount" :min="0.01" placeholder="金额" style="width: 140px" />
          <el-radio-group v-model="incForm.kind">
            <el-radio-button v-for="k in incomeKinds" :key="k" :value="k">{{ k }}</el-radio-button>
          </el-radio-group>
          <el-input v-model="incForm.note" placeholder="备注" style="width: 180px" />
          <el-date-picker v-model="incForm.date" type="date" value-format="YYYY-MM-DD" style="width: 140px" />
          <el-button type="primary" @click="addIncome">记入</el-button>
        </div>
        <el-table :data="incomes" size="small" max-height="380">
          <el-table-column prop="date" label="日期" width="110" />
          <el-table-column prop="kind" label="类型" width="100" />
          <el-table-column prop="amount" label="金额" width="120">
            <template #default="{ row }">+¥{{ row.amount }}</template>
          </el-table-column>
          <el-table-column prop="note" label="备注" />
          <el-table-column label="" width="70">
            <template #default="{ row }">
              <el-button text type="danger" size="small" @click="delIncome(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <!-- AA 分账 -->
      <el-tab-pane label="AA 分账" name="aa">
        <div class="aa-form">
          <el-input v-model="aaForm.title" placeholder="名目（如宿舍聚餐）" style="width: 200px" />
          <el-input-number v-model="aaForm.total" :min="0.01" placeholder="总金额" style="width: 140px" />
          <div v-for="(m, i) in aaForm.members" :key="i" class="aa-member">
            <el-input v-model="m.name" placeholder="姓名" style="width: 120px" />
            <el-input-number v-model="m.paid" :min="0" placeholder="已付" style="width: 130px" />
            <el-button text type="danger" @click="aaForm.members.splice(i, 1)">移除</el-button>
          </div>
          <el-button @click="aaForm.members.push({ name: '', paid: 0 })">+ 参与人</el-button>
          <el-button type="primary" @click="calcAA">计算分账</el-button>
        </div>
        <el-alert v-if="aaResult.length" type="success" :closable="false" style="margin: 12px 0; max-width: 480px">
          <div v-for="(s, i) in aaResult" :key="i">{{ s.from }} → 转给 {{ s.to }} ¥{{ s.amount }}</div>
        </el-alert>
        <el-table :data="aaList" size="small" style="margin-top: 14px">
          <el-table-column prop="title" label="名目" width="140" />
          <el-table-column prop="total" label="总额" width="100" />
          <el-table-column label="转账清单">
            <template #default="{ row }">
              <span v-for="(s, i) in row.settle" :key="i" class="aa-settle">{{ s.from }}→{{ s.to }} ¥{{ s.amount }}</span>
            </template>
          </el-table-column>
          <el-table-column label="" width="70">
            <template #default="{ row }">
              <el-button text type="danger" size="small" @click="delAA(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <!-- 订阅 -->
      <el-tab-pane label="订阅管理" name="sub">
        <div class="income-add">
          <el-input v-model="subForm.name" placeholder="名称" style="width: 140px" />
          <el-input-number v-model="subForm.monthly_fee" :min="0" placeholder="月费" style="width: 130px" />
          <el-date-picker v-model="subForm.next_charge_date" type="date" value-format="YYYY-MM-DD" placeholder="下次扣费" style="width: 150px" />
          <el-button type="primary" @click="addSub">添加</el-button>
        </div>
        <el-table :data="subs" size="small">
          <el-table-column prop="name" label="名称" width="140" />
          <el-table-column prop="monthly_fee" label="月费" width="100">
            <template #default="{ row }">¥{{ row.monthly_fee }}</template>
          </el-table-column>
          <el-table-column prop="next_charge_date" label="下次扣费" width="120" />
          <el-table-column label="倒计时" width="140">
            <template #default="{ row }">
              <el-tag v-if="row.expiring" type="danger" size="small">{{ row.daysUntilCharge }} 天后扣费</el-tag>
              <span v-else>{{ row.daysUntilCharge }} 天</span>
            </template>
          </el-table-column>
          <el-table-column label="" width="70">
            <template #default="{ row }">
              <el-button text type="danger" size="small" @click="delSub(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <!-- 月报 -->
      <el-tab-pane label="月度报表" name="report">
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
      </el-tab-pane>
    </el-tabs>

    <!-- 记一笔 -->
    <el-dialog v-model="addOpen" title="记一笔" width="400px">
      <div class="amount-input">
        <span>¥</span>
        <el-input-number v-model="newExp.amount" :min="0.01" :precision="2" size="large" style="width: 200px" />
      </div>
      <div class="cat-picker">
        <el-button v-for="c in categories" :key="c" :type="newExp.category === c ? 'primary' : 'default'" round @click="newExp.category = c">{{ c }}</el-button>
      </div>
      <el-input v-model="newExp.note" placeholder="备注（可选）" style="margin-top: 12px" />
      <el-date-picker v-model="newExp.date" type="date" value-format="YYYY-MM-DD" style="margin-top: 12px; width: 100%" />
      <template #footer>
        <el-button @click="addOpen = false">取消</el-button>
        <el-button type="primary" @click="saveExpense">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onUnmounted, nextTick, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import * as echarts from 'echarts'
import { get, post, put, del } from '../api'

const categories = ['吃饭', '交通', '日用', '社交', '学习', '游戏']
const incomeKinds = ['兼职', '奖学金', '家里打钱']

const month = ref(new Date().toISOString().slice(0, 7))
const tab = ref('list')
const budget = ref(null)
const expenses = ref([])
const incomes = ref([])
const subs = ref([])
const aaList = ref([])
const report = ref(null)

const addOpen = ref(false)
const newExp = reactive({ amount: null, category: '', note: '', date: new Date().toISOString().slice(0, 10) })
const incForm = reactive({ amount: null, kind: '兼职', note: '', date: new Date().toISOString().slice(0, 10) })
const subForm = reactive({ name: '', monthly_fee: null, next_charge_date: '' })
const aaForm = reactive({ title: '', total: null, members: [{ name: '', paid: 0 }] })
const aaResult = ref([])

const percentUsed = computed(() => {
  const t = budget.value?.total
  if (!t?.limit) return 0
  return Math.min(100, Math.round(t.spent / t.limit * 100))
})
const totalColor = computed(() => levelColor(budget.value?.total?.level))
function levelColor(level) {
  return { red: '#F56C6C', orange: '#E6A23C', normal: '#67C23A', none: '#909399' }[level] || '#909399'
}

let chart = null
const pieRef = ref(null)

async function loadAll() {
  budget.value = await get(`/api/finance/budgets`)
  expenses.value = await get(`/api/finance/expenses?month=${month.value}`)
  incomes.value = await get(`/api/finance/incomes?month=${month.value}`)
  subs.value = await get('/api/finance/subscriptions')
  aaList.value = await get('/api/finance/aa')
  report.value = await get(`/api/finance/report?month=${month.value}`)
  await nextTick()
  renderPie()
}

function renderPie() {
  if (!pieRef.value) return
  if (!chart) chart = echarts.init(pieRef.value)
  chart.setOption({
    tooltip: { trigger: 'item', formatter: '{b}: ¥{c} ({d}%)' },
    series: [{
      type: 'pie', radius: ['38%', '68%'],
      data: (report.value?.byCategory || []).map(c => ({ name: c.category, value: c.amount })),
      label: { formatter: '{b}\n¥{c}' }
    }]
  })
}

watch(month, loadAll)

async function saveExpense() {
  if (!newExp.amount || !newExp.category) return ElMessage.warning('请填写金额并点选分类')
  await post('/api/finance/expenses', { ...newExp })
  ElMessage.success('已记入')
  addOpen.value = false
  newExp.amount = null; newExp.note = ''
  loadAll()
}

async function delExpense(r) {
  await ElMessageBox.confirm(`删除这笔 ¥${r.amount}（${r.category}）？`, '确认', { type: 'warning' })
  await del(`/api/finance/expenses/${r.id}`)
  loadAll()
}

async function addIncome() {
  if (!incForm.amount) return ElMessage.warning('请填写金额')
  await post('/api/finance/incomes', { ...incForm })
  incForm.amount = null; incForm.note = ''
  loadAll()
}

async function delIncome(r) {
  await del(`/api/finance/incomes/${r.id}`)
  loadAll()
}

async function addSub() {
  if (!subForm.name) return ElMessage.warning('请填写名称')
  await post('/api/finance/subscriptions', { ...subForm })
  subForm.name = ''; subForm.monthly_fee = null; subForm.next_charge_date = ''
  loadAll()
}

async function delSub(r) {
  await ElMessageBox.confirm(`删除订阅「${r.name}」？`, '确认', { type: 'warning' })
  await del(`/api/finance/subscriptions/${r.id}`)
  loadAll()
}

async function calcAA() {
  const members = aaForm.members.filter(m => m.name)
  if (!aaForm.title || !aaForm.total || !members.length) return ElMessage.warning('请填写名目、总金额和至少一名参与人')
  const r = await post('/api/finance/aa', { title: aaForm.title, total: aaForm.total, members })
  aaResult.value = r.settle
  loadAll()
}

async function delAA(r) {
  await del(`/api/finance/aa/${r.id}`)
  loadAll()
}

function onResize() { chart?.resize() }
onMounted(() => { loadAll(); window.addEventListener('resize', onResize) })
onUnmounted(() => { window.removeEventListener('resize', onResize); chart?.dispose() })
</script>

<style scoped>
.fin-top { display: flex; gap: 10px; align-items: stretch; margin-bottom: 16px; flex-wrap: wrap; }
.total-box {
  border: 1px solid var(--el-border-color); border-radius: 10px; padding: 10px 16px; min-width: 220px;
}
.total-box.red { border-color: var(--el-color-danger); }
.total-box.orange { border-color: var(--el-color-warning); }
.total-label { font-size: 13px; color: var(--el-text-color-secondary); }
.total-num b { font-size: 20px; color: var(--el-color-danger); }
.cat-card {
  border: 1px solid var(--el-border-color); border-radius: 10px; padding: 8px 12px; min-width: 100px;
}
.cat-card.red { border-color: var(--el-color-danger); }
.cat-card.orange { border-color: var(--el-color-warning); }
.cat-name { font-weight: 600; }
.cat-spent { font-size: 18px; }
.cat-limit { font-size: 12px; color: var(--el-text-color-secondary); }
.add-btn { align-self: center; height: 56px; }
.income-add { display: flex; gap: 8px; align-items: center; margin-bottom: 12px; flex-wrap: wrap; }
.aa-form { display: flex; flex-direction: column; gap: 8px; max-width: 480px; }
.aa-member { display: flex; gap: 8px; }
.aa-settle { margin-right: 10px; background: var(--el-fill-color-light); padding: 2px 8px; border-radius: 4px; }
.report-wrap { display: flex; gap: 30px; align-items: flex-start; flex-wrap: wrap; }
.pie-chart { width: 320px; height: 300px; }
.report-sum { margin-bottom: 10px; font-size: 15px; }
.pos { color: var(--el-color-success); }
.neg { color: var(--el-color-danger); }
.income-kind { margin-top: 10px; color: var(--el-text-color-secondary); line-height: 1.8; }
.amount-input { display: flex; align-items: center; gap: 8px; font-size: 24px; margin-bottom: 14px; }
.cat-picker { display: flex; gap: 8px; flex-wrap: wrap; }
</style>