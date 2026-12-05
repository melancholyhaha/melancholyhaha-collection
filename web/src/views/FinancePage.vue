<template>
  <div>
    <div class="page-title">财务</div>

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
      <el-col v-for="c in budget?.categories || []" :key="c.category" :xs="12" :sm="8" :md="6" :lg="4">
        <div class="cat-card" :class="c.level">
          <div class="cat-name">{{ c.category }}</div>
          <div class="cat-spent" :class="{ over: c.level === 'red' }">¥{{ c.spent }}</div>
          <div class="cat-limit">/ {{ c.limit }}</div>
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
      <el-table-column label="" width="56">
        <template #default="{ row }">
          <el-dropdown trigger="click" @command="cmd => cmd === 'del' && delExpense(row)">
            <span class="row-more" title="更多操作"><el-icon><MoreFilled /></el-icon></span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="del">删除这条支出</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </template>
      </el-table-column>
      <template #card="{ row }">
        <div class="card-list__title">{{ row.category || '未分类' }}<span class="card-list__amount">¥{{ row.amount }}</span></div>
        <div class="card-list__row"><span class="card-list__label">日期</span><span class="card-list__value">{{ row.date }}</span></div>
        <div class="card-list__row" v-if="row.note"><span class="card-list__label">备注</span><span class="card-list__value">{{ row.note }}</span></div>
        <div class="card-list__actions">
          <el-dropdown trigger="click" @command="cmd => cmd === 'del' && delExpense(row)">
            <span class="row-more"><el-icon><MoreFilled /></el-icon></span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="del">删除这条支出</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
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
  return { red: '#F56C6C', orange: '#E6A23C', normal: '#67C23A', none: '#909399' }[level] || '#909399'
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
.fin-top { display: flex; gap: 10px; align-items: stretch; margin-bottom: 16px; flex-wrap: wrap; }
.total-box {
  position: relative; border: 1px solid var(--el-border-color); border-radius: 10px; padding: 10px 16px; min-width: 300px;
}
.total-actions { position: absolute; top: 8px; right: 10px; }
.cat-row { margin-bottom: 12px; }
.total-box.red { border-color: var(--el-color-danger); }
.total-box.orange { border-color: var(--el-color-warning); }
.total-label { font-size: 13px; color: var(--el-text-color-secondary); }
.total-num b { font-size: 20px; color: var(--el-color-danger); }
.income-line { font-size: 13px; margin-top: 6px; }
.income-line .pos { color: var(--el-color-success); }
.income-line .neg { color: var(--el-color-danger); }
.cat-card {
  border: 1px solid var(--el-border-color); border-radius: 10px; padding: 8px 12px; width: 100%; box-sizing: border-box; margin-bottom: 8px;
}
.cat-card.red { border-color: var(--el-color-danger); }
.cat-card.orange { border-color: var(--el-color-warning); }
.cat-name { font-weight: 600; }
.cat-spent { font-size: 18px; font-variant-numeric: tabular-nums; }
.cat-spent.over { color: var(--danger-500); font-weight: 700; }
.row-more { cursor: pointer; color: var(--text-3); display: inline-flex; padding: 4px; border-radius: 6px; }
.row-more:hover { color: var(--danger-500); background: var(--bg-subtle); }
.cat-limit { font-size: 12px; color: var(--el-text-color-secondary); }

.list-head { font-weight: 600; margin: 14px 0 10px; }
.amount-input { display: flex; align-items: center; gap: 8px; font-size: 24px; margin-bottom: 14px; }
.cat-picker { display: flex; gap: 8px; flex-wrap: wrap; }
.budget-rows { display: flex; flex-direction: column; gap: 10px; }
.budget-row { display: flex; align-items: center; gap: 10px; }
.budget-cat { width: 60px; font-weight: 600; }
.budget-unit { color: var(--el-text-color-secondary); font-size: 12px; }
</style>