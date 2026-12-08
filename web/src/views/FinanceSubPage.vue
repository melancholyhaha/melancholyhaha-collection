<template>
  <div>
    <PageHeader title="订阅管理" subtitle="别让自动续费悄悄吃掉零花钱">
      <el-button type="primary" :icon="Plus" @click="subOpen = true">添加订阅</el-button>
    </PageHeader>

    <FinanceSearchBox />

    <div class="card">
      <div class="card-title">
        <span>我的订阅</span>
        <span class="muted">共 {{ subs.length }} 个</span>
      </div>

      <EmptyState
        v-if="!subs.length" icon="AlarmClock" title="还没有订阅"
        description="把自动续费都记上，扣费前心里有数"
      >
        <el-button type="primary" :icon="Plus" @click="subOpen = true">添加订阅</el-button>
      </EmptyState>

      <DataList v-else :rows="subs" row-key="id" size="small" empty-text="还没有订阅">
        <el-table-column prop="name" label="名称" width="140" />
        <el-table-column label="月费" width="100">
          <template #default="{ row }">¥{{ row.monthly_fee }}</template>
        </el-table-column>
        <el-table-column prop="next_charge_date" label="下次扣费" width="120" />
        <el-table-column label="倒计时" width="140">
          <template #default="{ row }">
            <span v-if="row.expiring" class="pill pill--danger">{{ row.daysUntilCharge }} 天后扣费</span>
            <span v-else class="muted">{{ row.daysUntilCharge ?? '—' }} 天</span>
          </template>
        </el-table-column>
        <el-table-column label="" width="56" align="right">
          <template #default="{ row }">
            <el-dropdown trigger="click" @command="c => onRowCommand(c, row)">
              <el-button text size="small" :icon="MoreFilled" aria-label="更多操作" />
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item command="delete" :icon="Delete">删除订阅</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </template>
        </el-table-column>

        <template #card="{ row }">
          <div class="row-between">
            <span class="flex-1 truncate">{{ row.name }}</span>
            <b class="amount">¥{{ row.monthly_fee }}<span class="muted">/月</span></b>
          </div>
          <div class="row-between card-sub">
            <span class="muted">下次 {{ row.next_charge_date || '未设置' }}</span>
            <div class="row">
              <span class="pill" :class="row.expiring ? 'pill--danger' : 'pill--ok'">
                {{ row.daysUntilCharge ?? '—' }} 天后扣费
              </span>
              <el-dropdown trigger="click" @command="c => onRowCommand(c, row)">
                <el-button text size="small" :icon="MoreFilled" aria-label="更多操作" />
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item command="delete" :icon="Delete">删除订阅</el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </div>
          </div>
        </template>
      </DataList>
    </div>

    <el-dialog v-model="subOpen" title="添加订阅" width="min(420px, 92%)">
      <el-form label-width="90px">
        <el-form-item label="名称"><el-input v-model="subForm.name" /></el-form-item>
        <el-form-item label="月费"><el-input-number v-model="subForm.monthly_fee" :min="0" class="num-field" /></el-form-item>
        <el-form-item label="下次扣费"><el-date-picker v-model="subForm.next_charge_date" type="date" value-format="YYYY-MM-DD" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="subOpen = false">取消</el-button>
        <el-button type="primary" @click="addSub">添加</el-button>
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

const subs = ref([])
const subOpen = ref(false)
const subForm = reactive({ name: '', monthly_fee: null, next_charge_date: '' })

async function loadPage() {
  subs.value = await get('/api/finance/subscriptions')
}

async function addSub() {
  if (!subForm.name) return ElMessage.warning('填写名称')
  await post('/api/finance/subscriptions', { ...subForm })
  subOpen.value = false
  subForm.name = ''; subForm.monthly_fee = null; subForm.next_charge_date = ''
  loadPage()
}

async function delSub(r) {
  await ElMessageBox.confirm(`删除订阅「${r.name}」？`, '确认', { type: 'warning' })
  await del(`/api/finance/subscriptions/${r.id}`)
  loadPage()
}

function onRowCommand(cmd, row) {
  if (cmd === 'delete') delSub(row)
}

onMounted(loadPage)
</script>

<style scoped>
.amount { font-variant-numeric: tabular-nums; color: var(--text-1); }
.amount .muted { font-weight: 400; }
.card-sub { margin-top: var(--s-2); }
.num-field { width: 160px; }
</style>