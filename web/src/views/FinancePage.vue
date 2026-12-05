<template>
  <div>
    <PageHeader title="财务" subtitle="本月预算、六类支出与流水汇总" />

    <!-- 顶部：月份 + 总览 + 六类 -->
    <div class="fin-top">
      <el-date-picker v-model="month" type="month" value-format="YYYY-MM" :clearable="false" style="width: 140px" @change="loadAll" />
      <div class="total-box" :class="budget?.total?.level">
        <div class="total-actions">
          <el-button type="primary" size="small" :icon="Plus" @click="addOpen = true">记一笔</el-button>
          <el-button size="small" :icon="Setting" @click="openBudget">设置预算</el-button>
        </div>
        <div class="total-label">{{ month }} 总预算</div>
        <div class="total-num" v-if="budget?.total?.limit">
          剩 <b>{{ budget.total.remaining }}</b> / {{ budget.total.limit }} · 已用 {{ percentUsed }}%
        </div>
        <div class="total-num" v-else>
          未设预算 <span style="font-size: 13px; color: var(--el-text-color-secondary)">本月已花 ¥{{ budget?.total?.spent ?? 0 }}</span>
        </div>
        <el-progress :percentage="percentUsed" :color="totalColor" :stroke-width="12" style="margin-top: 6px" />
        <div class="income-line">
          本月收入 <b class="pos">¥{{ budget?.total?.totalIncome ?? 0 }}</b> ·
          结余 <b :class="(budget?.total?.balance ?? 0) >= 0 ? 'pos' : 'neg'">¥{{ budget?.total?.balance ?? 0 }}</b>
        </div>
        <el-tag v-if="budget?.total?.level === 'red'" type="danger" style="margin-top: 6px">⚠ 预算剩余不足 10%！</el-tag>
        <el-tag v-else-if="budget?.total?.level === 'orange'" type="warning" style="margin-top: 6px">剩余不足 20%</el-tag>
      </div>
    </div>

    <el-row class="cat-row" :gutter="10">
      <el-col v-for="c in budget?.categories || []" :key="c.category" :xs="12" :sm="8" :md="8" :lg="8">
        <div class="cat-card" :class="c.level">
          <div class="cat-head">
            <span class="cat-name">{{ c.category }}</span>
            <span class="cat-ratio" :class="{ over: c.limit && c.spent > c.limit }">
              {{ c.spent }}<span class="cat-limit"> / {{ c.limit || '—' }}</span>
            </span>
          </div>
          <el-progress :percentage="c.limit ? Math.min(100, Math.round(c.spent / c.limit * 100)) : 0" :color="levelColor(c.level)" :stroke-width="4" :show-text="false" />
        </div>
      </el-col>
    </el-row>

    <!-- 收支流水 -->
    <div class="list-head">收支流水（{{ month }}）</div>
    <DataList :data="expenses" size="small" max-height="460">
      <el-table-column prop="date" label="日期" width="110" />
      <el-table-column prop="category" label="分类" width="90">
        <template #default="{ row }">{{ row.category || '未分类' }}</template>
      </el-table-column>
      <el-table-column prop="amount" label="金额" width="110">
        <template #default="{ row }">¥{{ row.amount }}</template>
      </el-table-column>
      <el-table-column prop="note" label="备注" />
      <el-table-column label="" width="56" align="center">
        <template #default="{ row }">
          <el-dropdown trigger="click" @command="cmd => onRowCommand(cmd, row)">
            <el-button text class="row-more" :icon="MoreFilled" @click.stop />
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="del">删除</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </template>
      </el-table-column>
    <template #card="{ row }">
        <div class="dl-row">
          <div class="dl-main">
            <div class="dl-title">{{ row.note || row.category || '未分类' }}</div>
            <div class="dl-sub">{{ row.date }} · {{ row.category || '未分类' }}</div>
          </div>
          <div class="dl-side">
            <b>¥{{ row.amount }}</b>
            <el-button text type="danger" size="small" @click="onRowCommand('del', row)">删除</el-button>
          </div>
        </div>
      </template>
    </DataList>
    <el-empty v-if="!expenses.length" description="本月还没有支出">
      <el-button type="primary" @click="addOpen = true">记一笔</el-button>
    </el-empty>

    <!-- 记一笔 -->
    <el-dialog v-model="addOpen" title="记一笔" width="400px">
      <div class="amount-input">
        <span>¥</span>
        <el-input-number v-model="newExp.amount" :min="0.01" :precision="2" size="large" style="width: 200px" />
      </div>
      <div class="cat-picker">
        <el-button :type="!newExp.category ? 'primary' : 'default'" round @click="newExp.category = ''">不分类</el-button>
        <el-button v-for="c in categories" :key="c" :type="newExp.category === c ? 'primary' : 'default'" round @click="newExp.category = c">{{ c }}</el-button>
      </div>
      <el-input v-model="newExp.note" placeholder="备注（可选）" style="margin-top: 12px" />
      <el-date-picker v-model="newExp.date" type="date" value-format="YYYY-MM-DD" style="margin-top: 12px; width: 100%" />
      <template #footer>
        <el-button @click="addOpen = false">取消</el-button>
        <el-button type="primary" @click="saveExpense">保存</el-button>
      </template>
    </el-dialog>

    <!-- 设置预算 -->
    <el-dialog v-model="budgetOpen" title="设置本月预算" width="420px">
      <div class="budget-rows">
        <div v-for="c in categories" :key="c" class="budget-row">
          <span class="budget-cat">{{ c }}</span>
          <el-input-number v-model="budgetForm[c]" :min="0" :max="100000" :step="50" style="width: 160px" />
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
import { Plus, Setting, MoreFilled } from '@element-plus/icons-vue'
import { get, post, put, del } from '../api'
import PageHeader from '../components/PageHeader.vue'
import DataList from '../components/DataList.vue'

const categories = ['吃饭', '交通', '日用', '社交', '学习', '游戏']

const month = ref(new Date().toISOString().slice(0, 7))
const budget = ref(null)
const expenses = ref([])

const addOpen = ref(false)
const newExp = reactive({ amount: null, category: '', note: '', date: new Date().toISOString().slice(0, 10) })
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
function levelColor(level) {
  return { red: 'var(--danger-500)', orange: 'var(--warn-500)', normal: 'var(--ok-500)', none: 'var(--info-500)' }[level] || 'var(--info-500)'
}

function onRowCommand(cmd, row) {
  if (cmd === 'del') delExpense(row)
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
.fin-top { display: flex; gap: var(--s-3); align-items: stretch; margin-bottom: var(--s-4); flex-wrap: wrap; }
.total-box {
  position: relative; border: 1px solid var(--border); border-radius: var(--r-md); padding: var(--s-4) var(--s-5); min-width: 300px;
  background: var(--bg-card); box-shadow: var(--sh-card); flex: 1;
}
.total-actions { position: absolute; top: 10px; right: 12px; }
.cat-row { margin-bottom: var(--s-3); }
.total-box.red { border-color: var(--danger-500); }
.total-box.orange { border-color: var(--warn-500); }
.total-label { font-size: 13px; color: var(--text-3); }
.total-num b { font-size: 28px; color: var(--danger-500); font-variant-numeric: tabular-nums; }
.income-line { font-size: 13px; margin-top: 6px; color: var(--text-2); }
.income-line .pos { color: var(--ok-500); }
.income-line .neg { color: var(--danger-500); }
.cat-card {
  border: 1px solid var(--border); border-radius: var(--r-sm); padding: 10px 12px; width: 100%; box-sizing: border-box; margin-bottom: var(--s-2);
  background: var(--bg-card);
}
.cat-card.red { border-color: var(--danger-500); }
.cat-card.orange { border-color: var(--warn-500); }
.cat-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
.cat-name { font-weight: 600; font-size: 13px; color: var(--text-1); }
.cat-ratio { font-size: 13px; color: var(--text-2); font-variant-numeric: tabular-nums; }
.cat-ratio.over { color: var(--danger-500); font-weight: 700; }
.cat-limit { font-size: 12px; color: var(--text-3); }

.list-head { font-weight: 600; margin: 18px 0 10px; color: var(--text-1); }
.row-more { color: var(--text-3); }
.amount-input { display: flex; align-items: center; gap: 8px; font-size: 24px; margin-bottom: 14px; }
.cat-picker { display: flex; gap: 8px; flex-wrap: wrap; }
.budget-rows { display: flex; flex-direction: column; gap: 10px; }
.budget-row { display: flex; align-items: center; gap: 10px; }
.budget-cat { width: 60px; font-weight: 600; }
.budget-unit { color: var(--text-3); font-size: 12px; }
</style>