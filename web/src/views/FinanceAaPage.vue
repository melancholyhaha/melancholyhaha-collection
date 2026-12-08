<template>
  <div>
    <PageHeader title="AA 分账" subtitle="聚餐出游，谁该转给谁一次算清" />

    <FinanceSearchBox />

    <!-- 新建分账 -->
    <div class="card aa-card">
      <div class="card-title">
        <span>新建分账</span>
        <span class="muted">金额平分，按各自已付结算</span>
      </div>

      <div class="aa-form">
        <div class="aa-head">
          <el-input v-model="aaForm.title" placeholder="名目（如宿舍聚餐）" />
          <el-input-number v-model="aaForm.total" :min="0.01" :controls="false" placeholder="总金额" />
        </div>

        <div class="card-list">
          <div v-for="(m, i) in aaForm.members" :key="i" class="card-list__item aa-member">
            <el-input v-model="m.name" placeholder="姓名" class="flex-1" />
            <el-input-number v-model="m.paid" :min="0" :controls="false" placeholder="已付" class="aa-paid" />
            <el-button text type="danger" :icon="Close" aria-label="移除参与人" @click="aaForm.members.splice(i, 1)" />
          </div>
        </div>

        <div class="row aa-actions">
          <el-button :icon="Plus" @click="aaForm.members.push({ name: '', paid: 0 })">参与人</el-button>
          <el-button type="primary" @click="calcAA">计算分账</el-button>
        </div>
      </div>
    </div>

    <!-- 本次结算 -->
    <div v-if="aaResult.length" class="card aa-card">
      <div class="card-title">
        <span>结算方案</span>
        <span class="pill pill--brand">{{ aaResult.length }} 笔转账</span>
      </div>
      <div v-for="(s, i) in aaResult" :key="i" class="line-item">
        <span class="aa-route">
          <b>{{ s.from }}</b><span class="muted"> 转给 </span><b>{{ s.to }}</b>
        </span>
        <span class="stat-num aa-amount">¥{{ s.amount }}</span>
      </div>
    </div>

    <!-- 历史分账 -->
    <div class="card">
      <div class="card-title">
        <span>历史分账</span>
        <span class="muted">共 {{ aaList.length }} 笔</span>
      </div>

      <EmptyState
        v-if="!aaList.length" icon="Share" title="还没有分账记录"
        description="算过一次，记录就留在这里"
      />

      <DataList v-else :rows="aaList" row-key="id" size="small" empty-text="还没有分账记录">
        <el-table-column prop="title" label="名目" width="140" />
        <el-table-column label="总额" width="100">
          <template #default="{ row }">¥{{ row.total }}</template>
        </el-table-column>
        <el-table-column label="转账清单">
          <template #default="{ row }">
            <div class="aa-settle-list">
              <span v-for="(s, i) in row.settle" :key="i" class="pill">{{ s.from }}→{{ s.to }} ¥{{ s.amount }}</span>
            </div>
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
            <span class="flex-1 truncate">{{ row.title }}</span>
            <b class="amount">¥{{ row.total }}</b>
          </div>
          <div class="row-between card-sub">
            <span class="muted">{{ (row.members || []).length }} 人 · {{ (row.created_at || '').slice(0, 10) }}</span>
            <div class="row">
              <span class="pill pill--brand">{{ (row.settle || []).length }} 笔转账</span>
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
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Close, MoreFilled, Delete } from '@element-plus/icons-vue'
import { get, post, del } from '../api'
import PageHeader from '../components/PageHeader.vue'
import FinanceSearchBox from '../components/FinanceSearchBox.vue'
import EmptyState from '../components/EmptyState.vue'
import DataList from '../components/DataList.vue'

const aaForm = reactive({ title: '', total: null, members: [{ name: '', paid: 0 }] })
const aaResult = ref([])
const aaList = ref([])

async function loadPage() {
  aaList.value = await get('/api/finance/aa')
}

async function calcAA() {
  const members = aaForm.members.filter(m => m.name)
  if (!aaForm.title || !aaForm.total || !members.length) return ElMessage.warning('请填写名目、总金额和至少一名参与人')
  const r = await post('/api/finance/aa', { title: aaForm.title, total: aaForm.total, members })
  aaResult.value = r.settle
  loadPage()
}

async function delAA(r) {
  await ElMessageBox.confirm(`删除「${r.title}」分账？`, '确认', { type: 'warning' })
  await del(`/api/finance/aa/${r.id}`)
  loadPage()
}

function onRowCommand(cmd, row) {
  if (cmd === 'delete') delAA(row)
}

onMounted(loadPage)
</script>

<style scoped>
.aa-card { margin-bottom: var(--s-4); }
.aa-form { display: flex; flex-direction: column; gap: var(--s-3); max-width: 720px; }
.aa-head { display: grid; grid-template-columns: 1fr 160px; gap: var(--s-3); }
.aa-member { display: flex; align-items: center; gap: var(--s-2); padding: var(--s-2) var(--s-3); }
.aa-paid { width: 120px; flex-shrink: 0; }
.aa-actions { gap: var(--s-2); flex-wrap: wrap; }
.aa-route { min-width: 0; }
.aa-amount { color: var(--text-1); }
.aa-settle-list { display: flex; flex-wrap: wrap; gap: var(--s-1); }
.amount { font-variant-numeric: tabular-nums; color: var(--text-1); }
.card-sub { margin-top: var(--s-2); }
@media (max-width: 767px) {
  .aa-head { grid-template-columns: 1fr; }
  .aa-paid { width: 92px; }
}
</style>