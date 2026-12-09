<template>
  <div>
    <PageHeader title="AA 分账" />

    <FinanceSearchBox />

    <!-- 新建分账 -->
    <div class="card aa-card">
      <div class="aa-new">
        <div class="aa-new__title">新建一笔分账</div>
        <div class="aa-new__desc">总额 ÷ 人数，系统自动算出谁该转给谁</div>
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
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <span class="pill" :class="row.settle?.length ? 'pill--ok' : ''">{{ row.settle?.length ? '已结清' : '待结算' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="" width="72" align="right">
          <template #default="{ row }">
            <el-button text type="primary" size="small" @click="openDetail(row)">详情</el-button>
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
              <span class="pill" :class="row.settle?.length ? 'pill--ok' : ''">{{ row.settle?.length ? '已结清' : '待结算' }}</span>
              <el-button text type="primary" size="small" @click="openDetail(row)">详情</el-button>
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

    <el-dialog v-model="detailOpen" :title="detail.title" width="460px">
      <div class="aa-detail">
        <div class="aa-detail__row"><span>总额</span><b>¥{{ detail.total }}</b></div>
        <div class="aa-detail__row"><span>垫付人</span><b>{{ detail.paid_by || '—' }}</b></div>
        <div class="aa-detail__row"><span>我的份额</span><b>¥{{ detail.my_share ?? 0 }}</b></div>
        <div class="aa-detail__row"><span>时间</span><b>{{ (detail.created_at || '').slice(0, 16).replace('T', ' ') }}</b></div>

        <div class="aa-detail__sub">参与人（{{ detail.members.length }}）</div>
        <div class="aa-members">
          <span v-for="m in detail.members" :key="m" class="pill">{{ m }}</span>
        </div>

        <div class="aa-detail__sub">谁转给谁</div>
        <div v-if="!detail.settle.length" class="muted">没有需要转账的项，已平账</div>
        <div v-for="(s, i) in detail.settle" :key="i" class="aa-settle">
          <span class="aa-settle__from">{{ s.from }}</span>
          <el-icon><Right /></el-icon>
          <span class="aa-settle__to">{{ s.to }}</span>
          <span class="aa-settle__amt">¥{{ s.amount }}</span>
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Close, MoreFilled, Delete, Right } from '@element-plus/icons-vue'
import { get, post, del } from '../api'
import PageHeader from '../components/PageHeader.vue'
import FinanceSearchBox from '../components/FinanceSearchBox.vue'
import EmptyState from '../components/EmptyState.vue'
import DataList from '../components/DataList.vue'

const aaForm = reactive({ title: '', total: null, members: [{ name: '', paid: 0 }] })
const aaResult = ref([])
const aaList = ref([])
const detailOpen = ref(false)
const detail = ref({ title: '', total: 0, paid_by: '', my_share: 0, created_at: '', members: [], settle: [] })

function openDetail(row) {
  detail.value = {
    ...row,
    members: typeof row.members === 'string' ? JSON.parse(row.members || '[]') : (row.members || []),
    settle: row.settle || []
  }
  detailOpen.value = true
}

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
.aa-new { display: flex; flex-direction: column; gap: 4px; margin-bottom: var(--s-3); }
.aa-new__title { font-size: 15px; font-weight: 600; color: var(--text-1); }
.aa-new__desc { font-size: 12.5px; line-height: 1.6; color: var(--text-2); }
.aa-form { display: flex; flex-direction: column; gap: var(--s-3); max-width: 720px; }
.aa-head { display: grid; grid-template-columns: 1fr 160px; gap: var(--s-3); }
.aa-member { display: flex; align-items: center; gap: var(--s-2); padding: var(--s-2) var(--s-3); }
.aa-paid { width: 120px; flex-shrink: 0; }
.aa-actions { gap: var(--s-2); flex-wrap: wrap; }
.aa-route { min-width: 0; }
.aa-amount { color: var(--text-1); }
.amount { font-variant-numeric: tabular-nums; color: var(--text-1); }
.card-sub { margin-top: var(--s-2); }
.aa-detail { display: flex; flex-direction: column; gap: 8px; }
.aa-detail__row { display: flex; align-items: baseline; justify-content: space-between; font-size: 13px; color: var(--text-2); }
.aa-detail__row b { color: var(--text-1); font-weight: 600; font-variant-numeric: tabular-nums; }
.aa-detail__sub { margin-top: 8px; font-size: 12px; font-weight: 600; color: var(--text-3); }
.aa-members { display: flex; flex-wrap: wrap; gap: 6px; }
.aa-settle { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--text-1); }
.aa-settle__amt { margin-left: auto; font-weight: 600; color: var(--ok-500); font-variant-numeric: tabular-nums; }
@media (max-width: 767px) {
  .aa-head { grid-template-columns: 1fr; }
  .aa-paid { width: 92px; }
}
</style>