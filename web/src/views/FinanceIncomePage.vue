<template>
  <div>
    <PageHeader title="收入" subtitle="兼职、奖学金、家里打钱，都记在这一页">
      <el-date-picker
        v-model="month" type="month" value-format="YYYY-MM" :clearable="false"
        class="month-pick" @change="loadPage"
      />
      <el-button type="primary" :icon="Plus" @click="incOpen = true">记一笔收入</el-button>
    </PageHeader>

    <FinanceSearchBox />

    <div class="card">
      <div class="card-title">
        <span>收入流水</span>
        <span class="muted">{{ month }} · 共 {{ incomes.length }} 笔</span>
      </div>

      <EmptyState
        v-if="!incomes.length" icon="Money" title="还没有收入记录"
        description="第一笔进账，值得记下来"
      >
        <el-button type="primary" :icon="Plus" @click="incOpen = true">记一笔收入</el-button>
      </EmptyState>

      <DataList v-else :rows="incomes" row-key="id" size="small" max-height="420" empty-text="还没有收入记录">
        <el-table-column prop="date" label="日期" width="110" />
        <el-table-column prop="kind" label="类型" width="100" />
        <el-table-column label="金额" width="120">
          <template #default="{ row }"><span class="pos">+¥{{ row.amount }}</span></template>
        </el-table-column>
        <el-table-column prop="note" label="备注" />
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
            <span class="flex-1 truncate">{{ row.note || row.kind }}</span>
            <b class="amount">+¥{{ row.amount }}</b>
          </div>
          <div class="row-between card-sub">
            <span class="muted">{{ row.date }}</span>
            <div class="row">
              <span class="pill pill--ok">{{ row.kind }}</span>
              <el-dropdown trigger="click" @command="c => onRowCommand(c, row)">
                <el-button text size="small" :icon="MoreFilled" aria-label="更多操作" />
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item command="delete" :icon="Delete">删除这笔</el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </div>
          </div>
        </template>
      </DataList>
    </div>

    <el-dialog v-model="incOpen" title="记一笔收入" width="min(420px, 92%)">
      <el-form label-width="90px">
        <el-form-item label="金额"><el-input-number v-model="incForm.amount" :min="0.01" class="num-field" /></el-form-item>
        <el-form-item label="类型">
          <el-radio-group v-model="incForm.kind">
            <el-radio-button v-for="k in incomeKinds" :key="k" :value="k">{{ k }}</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="备注"><el-input v-model="incForm.note" /></el-form-item>
        <el-form-item label="日期"><el-date-picker v-model="incForm.date" type="date" value-format="YYYY-MM-DD" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="incOpen = false">取消</el-button>
        <el-button type="primary" @click="addIncome">记入</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, MoreFilled, Delete } from '@element-plus/icons-vue'
import { get, post, del } from '../api'
import PageHeader from '../components/PageHeader.vue'
import FinanceSearchBox from '../components/FinanceSearchBox.vue'
import EmptyState from '../components/EmptyState.vue'
import DataList from '../components/DataList.vue'
import { todayLocal, monthLocal } from '../utils/date'

const incomeKinds = ['兼职', '奖学金', '家里打钱']
const month = ref(monthLocal())
const incomes = ref([])
const incOpen = ref(false)
const incForm = reactive({ amount: null, kind: '兼职', note: '', date: todayLocal() })

async function loadPage() {
  incomes.value = await get(`/api/finance/incomes?month=${month.value}`)
}

async function addIncome() {
  if (!incForm.amount) return ElMessage.warning('请填写金额')
  await post('/api/finance/incomes', { ...incForm })
  incOpen.value = false
  incForm.amount = null; incForm.note = ''
  loadPage()
}

async function delIncome(r) {
  await ElMessageBox.confirm(`删除这笔 ¥${r.amount}（${r.kind}）？`, '确认', { type: 'warning' })
  await del(`/api/finance/incomes/${r.id}`)
  loadPage()
}

function onRowCommand(cmd, row) {
  if (cmd === 'delete') delIncome(row)
}

onMounted(loadPage)
</script>

<style scoped>
.month-pick { width: 140px; }
.num-field { width: 160px; }
.pos { color: var(--ok-500); }
.amount { font-variant-numeric: tabular-nums; color: var(--ok-500); }
.card-sub { margin-top: var(--s-2); }
@media (max-width: 767px) {
  .month-pick { width: 100%; }
}
</style>