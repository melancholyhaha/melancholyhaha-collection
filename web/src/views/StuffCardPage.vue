<template>
  <div>
    <PageHeader title="校园卡" subtitle="余额和每一笔消费都留个底">
      <template #default>
        <el-button v-if="cardRows.length" type="primary" @click="openCard('recharge')">充值</el-button>
        <el-button v-if="cardRows.length" @click="openCard('')">记一笔</el-button>
      </template>
    </PageHeader>

    <RemoteSearch v-if="cardRows.length" class="page-search" placeholder="搜索卡名、备注或日期" scope="stuff_card" hint="只搜索校园卡流水" />

    <el-row :gutter="12" class="grid-row">
      <el-col :xs="24" :sm="12" :md="8">
        <div class="card">
          <div class="card-title">
            <span>卡内余额</span>
            <span class="pill" :class="lowBalance ? 'pill--warn' : 'pill--ok'">{{ lowBalance ? '余额偏低' : '正常' }}</span>
          </div>
          <div class="stat-num">{{ balanceText }}<span class="unit">元</span></div>
          <div class="stat-label stat-sub">最近一笔 {{ lastDate || '—' }}</div>
        </div>
      </el-col>
      <el-col :xs="24" :sm="12" :md="8">
        <div class="card">
          <div class="card-title"><span>本月消费</span></div>
          <div class="stat-num">{{ monthSpend }}<span class="unit">元</span></div>
          <div class="stat-label stat-sub">共 {{ monthCount }} 笔</div>
        </div>
      </el-col>
      <el-col :xs="24" :sm="24" :md="8">
        <div class="card">
          <div class="card-title"><span>本月充值</span></div>
          <div class="stat-num">{{ monthRecharge }}<span class="unit">元</span></div>
          <div class="stat-label stat-sub">本月累计</div>
        </div>
      </el-col>
    </el-row>

    <div class="card">
      <div class="card-title">
        <span>收支流水</span>
        <span class="muted">{{ cardRows.length }} 条</span>
      </div>

      <DataList v-if="filteredCardRows.length" :rows="filteredCardRows" row-key="id" size="small">
        <el-table-column prop="date" label="日期" width="110" />
        <el-table-column label="类型" width="90">
          <template #default="{ row }">
            <el-tag size="small" :type="row.kind === 'recharge' ? 'success' : 'warning'">{{ row.kind === 'recharge' ? '充值' : '消费' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="amount" label="金额" width="100">
          <template #default="{ row }">¥{{ row.amount }}</template>
        </el-table-column>
        <el-table-column label="余额" width="120">
          <template #default="{ row }">{{ row.balance }}<el-tag v-if="row.manual" size="small" style="margin-left: 4px">修正</el-tag></template>
        </el-table-column>
        <el-table-column prop="note" label="备注" />
        <el-table-column label="" width="70">
          <template #default="{ row }">
            <el-button text type="danger" size="small" @click="delCard(row)">删除</el-button>
          </template>
        </el-table-column>

        <template #card="{ row }">
          <div class="row-between">
            <div class="flex-1">
              <div class="card-name truncate">{{ row.note || (row.kind === 'recharge' ? '校园卡充值' : '校园卡消费') }}</div>
              <div class="muted card-line">{{ row.date }} · ¥{{ row.amount }}</div>
              <div class="muted card-line">余额 {{ row.balance }}{{ row.manual ? '（手动修正）' : '' }}</div>
            </div>
            <span class="pill" :class="row.kind === 'recharge' ? 'pill--ok' : ''">{{ row.kind === 'recharge' ? '充值' : '消费' }}</span>
          </div>
        </template>
      </DataList>

      <EmptyState
        v-else
        icon="Wallet"
        title="还没有流水"
        description="充值或刷卡后记一笔，余额会自动按上一笔推算。"
      >
        <el-button type="primary" @click="openCard('')">记一笔</el-button>
      </EmptyState>
    </div>

    <el-dialog v-model="cardOpen" title="校园卡记一笔" width="420px">
      <el-form label-width="90px">
        <el-form-item label="金额"><el-input-number v-model="cardForm.amount" :min="0.01" style="width: 160px" /></el-form-item>
        <el-form-item label="类型">
          <el-radio-group v-model="cardForm.kind">
            <el-radio-button value="recharge">充值</el-radio-button>
            <el-radio-button value="consume">消费</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="卡内余额"><el-input-number v-model="cardForm.balance" :min="0" style="width: 160px" /><span class="tip">留空自动计算；手填=手动修正</span></el-form-item>
        <el-form-item label="日期"><el-date-picker v-model="cardForm.date" type="date" value-format="YYYY-MM-DD" /></el-form-item>
        <el-form-item label="备注"><el-input v-model="cardForm.note" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="cardOpen = false">取消</el-button>
        <el-button type="primary" @click="addCard">记入</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { get, post, del } from '../api'
import PageHeader from '../components/PageHeader.vue'
import RemoteSearch from '../components/RemoteSearch.vue'
import { matchKeyword } from '../utils/filter.js'
import EmptyState from '../components/EmptyState.vue'
import DataList from '../components/DataList.vue'
import { todayLocal } from '../utils/date'

const cardRows = ref([])
const kw = ref('')
const filteredCardRows = computed(() => cardRows.value.filter(r => matchKeyword(r, kw.value, ['kind', 'note', 'date'])))
const cardOpen = ref(false)
const cardForm = reactive({ amount: null, kind: 'recharge', balance: null, date: todayLocal(), note: '' })

// 展示阈值与派生汇总（不改接口）
const LOW_BALANCE = 20
const today = todayLocal()
const thisMonth = today.slice(0, 7)

const latest = computed(() => cardRows.value[0] || null)
const balance = computed(() => (latest.value ? Number(latest.value.balance) || 0 : 0))
const balanceText = computed(() => balance.value.toFixed(2))
const lastDate = computed(() => (latest.value ? latest.value.date : ''))
const lowBalance = computed(() => cardRows.value.length > 0 && balance.value < LOW_BALANCE)

const monthRows = computed(() => cardRows.value.filter(r => String(r.date || '').startsWith(thisMonth)))
const monthSpend = computed(() =>
  monthRows.value.filter(r => r.kind === 'consume').reduce((s, r) => s + Number(r.amount || 0), 0).toFixed(2)
)
const monthRecharge = computed(() =>
  monthRows.value.filter(r => r.kind === 'recharge').reduce((s, r) => s + Number(r.amount || 0), 0).toFixed(2)
)
const monthCount = computed(() => monthRows.value.filter(r => r.kind === 'consume').length)

function openCard(kind) {
  if (kind) cardForm.kind = kind
  cardOpen.value = true
}

async function loadCard() {
  cardRows.value = await get('/api/stuff/card')
}

async function addCard() {
  if (!cardForm.amount) return ElMessage.warning('填写金额')
  await post('/api/stuff/card', { ...cardForm })
  cardOpen.value = false
  cardForm.amount = null; cardForm.note = ''
  loadCard()
}

async function delCard(r) {
  await ElMessageBox.confirm(`删除这笔 ¥${r.amount}（${r.kind === 'recharge' ? '充值' : '消费'}）？`, '确认', { type: 'warning' })
  await del(`/api/stuff/card/${r.id}`)
  loadCard()
}

onMounted(loadCard)
</script>

<style scoped>
.grid-row { row-gap: var(--s-3); margin-bottom: var(--s-4); }
.stat-sub { margin-top: var(--s-1); }
.card-name { font-weight: 600; color: var(--text-1); }
.card-line { margin-top: var(--s-1); }
.tip { color: var(--text-3); font-size: var(--fs-12); margin-left: var(--s-2); }
</style>