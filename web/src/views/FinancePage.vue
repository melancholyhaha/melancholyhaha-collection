<template>
  <div>
    <PageHeader title="财务">
      <el-date-picker
        v-model="month" type="month" value-format="YYYY-MM" :clearable="false"
        class="month-pick" @change="loadAll"
      />
      <el-button type="primary" :icon="Plus" @click="addOpen = true">记一笔</el-button>
      <el-button :icon="Setting" circle title="设置预算" aria-label="设置预算" @click="openBudget" />
    </PageHeader>

    <!-- 总预算 -->
    <div class="card total-box" :class="budget?.total?.level">
      <div class="total-top">
        <span class="total-month">
          <span class="total-month__date">{{ month }}</span>
          <span class="total-month__sep">·</span>
          <span class="total-month__label">总预算</span>
          <b v-if="budget?.total?.limit" class="total-month__num">¥{{ budget.total.limit }}</b>
          <span v-else class="total-month__num total-month__num--empty">未设置</span>
        </span>
        <div class="total-used">
          <span class="total-used__pct">{{ percentUsed }}%</span>
          <span class="total-used__txt">已用 · 已花 ¥{{ budget?.total?.spent ?? 0 }}</span>
        </div>
      </div>

      <div class="total-bar">
        <el-progress
          :percentage="percentUsed" :color="totalColor" :stroke-width="10"
          :show-text="false"
        />
        <span class="total-pill" :class="budget?.total?.level">{{ levelText }}</span>
      </div>

      <div class="total-foot">
        <div class="tf-item"><span class="tf-k">收入</span><span class="tf-v tf-v--in">¥{{ budget?.total?.totalIncome ?? 0 }}</span></div>
        <div class="tf-item"><span class="tf-k">结余</span><span class="tf-v">¥{{ budget?.total?.balance ?? 0 }}</span></div>
      </div>
    </div>

    <!-- 六类预算 -->
    <el-row class="cat-row" :gutter="12">
      <el-col v-for="c in budget?.categories || []" :key="c.category" :xs="12" :sm="8" :md="4">
        <div class="cat-card" :class="[c.level, { 'is-over': c.limit > 0 && c.spent > c.limit }]">
          <div class="cat-name">{{ c.category }}</div>
          <div class="cat-spent">¥{{ c.spent }}</div>
          <div class="cat-limit">额度 {{ c.limit || '未设' }}</div>
          <el-progress
            :percentage="catPercent(c)" :color="levelColor(c.level)"
            :stroke-width="3" :show-text="false"
          />
        </div>
      </el-col>
    </el-row>

    <!-- 收支流水 -->
    <div class="card">
      <div class="card-title">
        <span>收支流水</span>
        <span class="muted">{{ month }} · {{ expenses.length }} 笔</span>
      </div>
      <FinanceSearchBox />

      <EmptyState
        v-if="!expenses.length" icon="Wallet" title="本月还没有支出"
        description="记下第一笔，预算才有参照"
      >
        <el-button type="primary" :icon="Plus" @click="addOpen = true">记一笔</el-button>
      </EmptyState>

      <DataList v-else :rows="filteredExpenses" row-key="id" size="small" max-height="460" empty-text="本月还没有支出">
        <el-table-column prop="date" label="日期" width="110" />
        <el-table-column label="分类" width="90">
          <template #default="{ row }">{{ row.category || '未分类' }}</template>
        </el-table-column>
        <el-table-column label="金额" width="110">
          <template #default="{ row }">¥{{ row.amount }}</template>
        </el-table-column>
        <el-table-column prop="note" label="备注" />
        <el-table-column label="来源" width="70">
          <template #default="{ row }">
            <span v-if="row.source === 'aa'" class="card__badge card__badge--brand">AA</span>
          </template>
        </el-table-column>
        <el-table-column label="" width="56" align="right">
          <template #default="{ row }">
            <el-dropdown trigger="click" @command="c => onRowCommand(c, row)">
              <el-button text size="small" :icon="MoreFilled" aria-label="更多操作" />
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item command="delete" :icon="Delete">删除这笔</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </template>
        </el-table-column>

        <template #card="{ row }">
          <div class="row-between">
            <span class="flex-1 truncate fin-line">
              <b class="amount">¥{{ row.amount }}</b>
              <span class="fin-note">{{ row.note || '无备注' }}</span>
            </span>
            <el-dropdown trigger="click" @command="c => onRowCommand(c, row)">
              <el-button text size="small" :icon="MoreFilled" aria-label="更多操作" />
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item command="delete" :icon="Delete">删除这笔</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>
          <div class="card-sub muted fin-sub">
            {{ row.date }} · {{ row.category || '未分类' }}
            <span v-if="row.source === 'aa'" class="card__badge card__badge--brand">AA</span>
          </div>
        </template>
      </DataList>
    </div>

    <!-- 记一笔 -->
    <el-dialog v-model="addOpen" title="记一笔" width="min(400px, 92%)">
      <div class="amount-input">
        <span>¥</span>
        <el-input-number v-model="newExp.amount" :min="0.01" :precision="2" size="large" class="amt-field" />
      </div>
      <div class="cat-picker">
        <el-button :type="!newExp.category ? 'primary' : 'default'" round @click="newExp.category = ''">不分类</el-button>
        <el-button v-for="c in categories" :key="c" :type="newExp.category === c ? 'primary' : 'default'" round @click="newExp.category = c">{{ c }}</el-button>
      </div>
      <el-input v-model="newExp.note" placeholder="备注（可选）" class="mt-3" />
      <el-date-picker v-model="newExp.date" type="date" value-format="YYYY-MM-DD" class="mt-3 full" />
      <template #footer>
        <el-button @click="addOpen = false">取消</el-button>
        <el-button type="primary" @click="saveExpense">保存</el-button>
      </template>
    </el-dialog>

    <!-- 设置预算 -->
    <el-dialog v-model="budgetOpen" title="设置本月预算" width="min(420px, 92%)">
      <div class="budget-rows">
        <div v-for="c in categories" :key="c" class="budget-row">
          <span class="budget-cat">{{ c }}</span>
          <el-input-number v-model="budgetForm[c]" :min="0" :max="100000" :step="50" class="budget-num" />
          <span class="budget-unit">元/月</span>
        </div>
      </div>
      <template #footer>
        <el-button @click="budgetOpen = false">取消</el-button>
        <el-button type="primary" @click="saveBudget">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Setting, MoreFilled, Delete } from '@element-plus/icons-vue'
import { get, post, put, del } from '../api'
import PageHeader from '../components/PageHeader.vue'
import EmptyState from '../components/EmptyState.vue'
import DataList from '../components/DataList.vue'
import { todayLocal, monthLocal } from '../utils/date'
import FinanceSearchBox from '../components/FinanceSearchBox.vue'

const categories = ['吃饭', '交通', '日用', '社交', '学习', '游戏']

const month = ref(monthLocal())
const budget = ref(null)
const expenses = ref([])
const kw = ref('')
const filteredExpenses = computed(() => {
  const k = kw.value
  if (!k) return expenses.value
  return expenses.value.filter(e => String(e.note || '').includes(k) || String(e.category || '').includes(k))
})

const addOpen = ref(false)
const newExp = reactive({ amount: null, category: '', note: '', date: todayLocal() })
const budgetOpen = ref(false)
const budgetForm = reactive({})

function openBudget() {
  for (const c of categories) budgetForm[c] = budget.value?.categories?.find(x => x.category === c)?.limit || 0
  budgetOpen.value = true
}

async function saveBudget() {
  const body = {}
  for (const c of categories) body[c] = budgetForm[c] || 0
  await put('/api/finance/budgets', body)
  ElMessage.success('预算已保存')
  budgetOpen.value = false
  loadAll()
}

const percentUsed = computed(() => {
  const t = budget.value?.total
  if (!t?.limit) return 0
  return Math.min(100, Math.round(t.spent / t.limit * 100))
})
const totalColor = computed(() => levelColor(budget.value?.total?.level))
const levelText = computed(() => {
  const t = budget.value?.total
  if (!t?.limit) return '未设预算'
  if (t.level === 'red') return '剩余不足 10%'
  if (t.level === 'orange') return '剩余不足 20%'
  return '节奏正常'
})
function levelColor(level) {
  return { red: 'var(--danger-500)', orange: 'var(--warn-500)', normal: 'var(--ok-500)', none: 'var(--brand-500)' }[level] || 'var(--brand-500)'
}
function catPercent(c) {
  return c.limit ? Math.min(100, Math.round(c.spent / c.limit * 100)) : 0
}
function onRowCommand(cmd, row) {
  if (cmd === 'delete') delExpense(row)
}

async function loadAll() {
  budget.value = await get('/api/finance/budgets')
  expenses.value = await get(`/api/finance/expenses?month=${month.value}`)
}

async function saveExpense() {
  if (!newExp.amount) return ElMessage.warning('请填写金额')
  await post('/api/finance/expenses', { ...newExp })
  ElMessage.success('已记入')
  addOpen.value = false
  newExp.amount = null; newExp.note = ''; newExp.category = ''
  loadAll()
}

async function delExpense(r) {
  await ElMessageBox.confirm(`删除这笔 ¥${r.amount}（${r.category || '未分类'}）？`, '确认', { type: 'warning' })
  await del(`/api/finance/expenses/${r.id}`)
  loadAll()
}

onMounted(loadAll)
</script>

<style scoped>
.month-pick { width: 140px; }
.total-box { margin-bottom: var(--s-4); }
.total-box.red { border-color: var(--danger-500); }
.total-box.orange { border-color: var(--warn-500); }
.total-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; }
.total-month {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  padding-top: 6px;
  font-size: 12.5px;
  color: var(--text-3);
}
.total-month__date { color: var(--text-3); }
.total-month__sep { color: var(--text-3); opacity: .7; }
.total-month__label { color: var(--text-2); }
.total-month__num {
  font-size: 16px;
  font-weight: 700;
  color: var(--text-1);
  font-variant-numeric: tabular-nums;
  letter-spacing: -.01em;
}
.total-month__num--empty { font-size: 13px; font-weight: 600; color: var(--text-3); }
.total-used { text-align: right; line-height: 1.15; }
.total-used__pct {
  display: block; font-size: 28px; font-weight: 700; color: var(--text-1);
  font-variant-numeric: tabular-nums; letter-spacing: -.02em;
}
.total-used__txt { font-size: 11.5px; color: var(--text-3); }
.total-bar { display: flex; align-items: center; gap: 10px; margin-top: 6px; }
.total-bar :deep(.el-progress) { flex: 1; }
.total-pill {
  flex: 0 0 auto; font-size: 11.5px; padding: 3px 9px; border-radius: 999px;
  background: color-mix(in srgb, var(--ok-500) 14%, transparent);
  color: var(--ok-500); font-weight: 600;
}
.total-pill.orange { background: color-mix(in srgb, var(--warn-500) 16%, transparent); color: var(--warn-500); }
.total-pill.red { background: color-mix(in srgb, var(--danger-500) 14%, transparent); color: var(--danger-500); }
.total-foot { display: flex; gap: 28px; margin-top: 10px; }
.tf-item { display: flex; align-items: baseline; gap: 6px; }
.tf-k { font-size: 11.5px; color: var(--text-3); }
.tf-v { font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums; }
.tf-v--in { color: var(--ok-500); }
.pos { color: var(--ok-500); }
.neg { color: var(--danger-500); }

.cat-row { margin-bottom: var(--s-1); }
.cat-card {
  height: 100%; margin-bottom: var(--s-3);
  padding: var(--s-3); border: 1px solid var(--border);
  border-radius: var(--r-md); background: var(--bg-card);
}
.cat-card.orange { border-color: var(--warn-500); }
.cat-card.red, .cat-card.is-over { border-color: var(--danger-500); }
.cat-name { font-size: var(--fs-12); color: var(--text-2); }
.cat-spent {
  font-size: var(--fs-18); font-weight: 600; color: var(--text-1);
  font-variant-numeric: tabular-nums; line-height: 1.25;
}
.cat-limit { font-size: var(--fs-11); color: var(--text-3); margin-bottom: var(--s-2); }

.amount { font-variant-numeric: tabular-nums; color: var(--text-1); }
.card-sub { margin-top: var(--s-2); }
.fin-line { display: inline-flex; align-items: baseline; gap: var(--s-2); min-width: 0; }
.fin-note { font-size: var(--fs-12); color: var(--text-3); }
.fin-sub { font-size: var(--fs-12); }

.amount-input { display: flex; align-items: center; gap: var(--s-2); font-size: var(--fs-22); margin-bottom: var(--s-3); }
.amt-field { width: 200px; }
.mt-3 { margin-top: var(--s-3); }
.full { width: 100%; }
.cat-picker { display: flex; gap: var(--s-2); flex-wrap: wrap; }
.budget-rows { display: flex; flex-direction: column; gap: var(--s-3); }
.budget-row { display: flex; align-items: center; gap: var(--s-3); }
.budget-num { width: 160px; }
.budget-cat { width: 60px; font-weight: 600; }
.budget-unit { color: var(--text-3); font-size: var(--fs-12); }

@media (max-width: 767px) {
  :deep(.month-pick) { flex: 1 1 0 !important; width: 0 !important; min-width: 0 !important; }
  :deep(.month-pick .el-input__wrapper) { min-width: 0 !important; }
  .cat-card { height: 132px; }
}
</style>