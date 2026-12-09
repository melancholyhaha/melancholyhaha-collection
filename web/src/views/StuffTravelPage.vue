<template>
  <div>
    <PageHeader title="出行清单">
      <template #meta>
        <div class="row meta-row">
          <span class="pill">{{ packs.length }} 份清单</span>
          <span class="pill">{{ tickets.length }} 张票据</span>
        </div>
      </template>
    </PageHeader>

    <RemoteSearch v-if="packs.length || tickets.length" class="page-search" placeholder="搜索目的地、清单项或票据" scope="stuff_travel" />

    <div class="travel-layout">
      <section class="travel-col">
        <div class="sec-title">我的清单</div>

        <el-row v-if="packs.length" :gutter="12" class="grid-row">
          <el-col v-for="p in filteredPacks" :key="p.id" :xs="24" :sm="12">
            <div class="card pack-card">
              <div class="card-title">
                <span class="truncate">{{ p.template_name }}</span>
                <span class="pill" :class="tripPillClass(p)">{{ tripText(p) }}</span>
              </div>
              <div class="row-between pack-progress">
                <el-progress :percentage="pct(p)" :stroke-width="8" :show-text="false" />
                <span class="muted">{{ packDone(p) }}/{{ p.items.length }}</span>
              </div>
              <div class="pack-items">
                <div v-for="(it, i) in p.items" :key="i" class="line-item">
                  <el-checkbox :model-value="it.done" @change="togglePackItem(p, i)">
                    <span :class="{ packed: it.done }">{{ it.name }}</span>
                  </el-checkbox>
                  <span class="pill" :class="it.done ? 'pill--ok' : ''">{{ it.done ? '已装' : '待装' }}</span>
                </div>
              </div>
              <div class="row-between pack-foot">
                <span class="muted">创建 {{ (p.created_at || '').slice(0, 10) || '—' }}</span>
                <el-button text type="danger" size="small" @click="delPack(p)">删除清单</el-button>
              </div>
            </div>
          </el-col>
        </el-row>

        <EmptyState
          v-else
          icon="Suitcase"
          title="还没有打包清单"
          description="从右侧模板点一下，就会生成一份可勾选的清单。"
        />
      </section>

      <section class="travel-col">
        <div class="sec-title">快捷模板</div>

        <div class="card tpl-card">
          <div class="card-title">
            <span>点一下生成清单</span>
          </div>
          <div class="chips">
            <el-button v-for="t in templates" :key="t.id" size="small" round @click="genPack(t)">
              {{ t.name }}（{{ t.items.length }}项）
            </el-button>
          </div>
        </div>

        <div class="card tpl-card ticket-card">
          <div class="card-title">
            <span>车票 / 机票归档</span>
            <span class="muted">车次、座位、截图一处存</span>
          </div>
          <div class="ticket-add">
            <el-select v-model="ticketForm.kind" style="width: 100px">
              <el-option label="火车票" value="train" />
              <el-option label="机票" value="flight" />
              <el-option label="汽车票" value="bus" />
            </el-select>
            <el-input v-model="ticketForm.info" placeholder="车次/航班、时间、座位" style="width: 260px" />
            <el-date-picker v-model="ticketForm.date" type="date" value-format="YYYY-MM-DD" style="width: 140px" />
            <DropUpload accept="image/*" @file="onTicketFile" style="min-width: 180px" />
            <el-button type="primary" @click="addTicket">归档</el-button>
          </div>

          <DataList v-if="filteredTickets.length" :rows="filteredTickets" row-key="id" size="small">
        <el-table-column prop="date" label="日期" width="110" />
        <el-table-column label="类型" width="90">
          <template #default="{ row }">{{ KIND_TEXT[row.kind] || '其他' }}</template>
        </el-table-column>
        <el-table-column prop="info" label="信息" />
        <el-table-column label="截图" width="80">
          <template #default="{ row }">
            <el-image v-if="row.file" :src="`/${row.file}`" :preview-src-list="[`/${row.file}`]" preview-teleported style="width: 36px; height: 36px" fit="cover" />
            <span v-else class="muted">无</span>
          </template>
        </el-table-column>
        <el-table-column label="" width="70">
          <template #default="{ row }">
            <el-button text type="danger" size="small" @click="delTicket(row)">删除</el-button>
          </template>
        </el-table-column>

        <template #card="{ row }">
          <div class="row-between">
            <div class="flex-1">
              <div class="card-name truncate">{{ row.info || '未填信息' }}</div>
              <div class="muted card-line">{{ row.date }} · {{ KIND_TEXT[row.kind] || '其他' }}</div>
              <div class="muted card-line">{{ row.file ? '已存截图' : '无截图' }}</div>
            </div>
            <span class="pill pill--brand">{{ KIND_TEXT[row.kind] || '其他' }}</span>
          </div>
        </template>
      </DataList>

      <EmptyState
        v-else
        icon="Tickets"
        title="还没有票据"
        description="把车次、座位和截图存进来，报销和查票都方便。"
      />
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { get, post, put, del } from '../api'
import DropUpload from '../components/DropUpload.vue'
import PageHeader from '../components/PageHeader.vue'
import RemoteSearch from '../components/RemoteSearch.vue'
import { matchKeyword } from '../utils/filter.js'
import EmptyState from '../components/EmptyState.vue'
import DataList from '../components/DataList.vue'
import { todayLocal } from '../utils/date'

const KIND_TEXT = { train: '火车', flight: '机票', bus: '汽车' }

const templates = ref([])
const packs = ref([])
const tickets = ref([])
const kw = ref('')
const filteredPacks = computed(() => packs.value.filter(p => matchKeyword(p, kw.value, ['destination', 'name', 'note'])))
const filteredTickets = computed(() => tickets.value.filter(t => matchKeyword(t, kw.value, ['title', 'note', 'date'])))
const ticketForm = reactive({ kind: 'train', info: '', date: todayLocal() })
let ticketDataUrl = null

// 倒计时：接口没有出发日期字段，按"创建日 + 7 天打包窗口"估计划（纯展示）
const TRIP_WINDOW_DAYS = 7

function tripDays(p) {
  const t = Date.parse(p.created_at || '')
  if (!Number.isFinite(t)) return null
  return TRIP_WINDOW_DAYS - Math.floor((Date.now() - t) / 86400000)
}

function tripText(p) {
  const d = tripDays(p)
  if (d === null) return '日期待定'
  if (d > 0) return `还剩 ${d} 天`
  if (d === 0) return '今天出发'
  return '行程已结束'
}

function tripPillClass(p) {
  const d = tripDays(p)
  return d !== null && d >= 0 ? 'pill--brand' : ''
}

function pct(p) {
  return p.items.length ? Math.round(packDone(p) / p.items.length * 100) : 0
}

async function loadTravel() {
  templates.value = await get('/api/stuff/travel/templates')
  packs.value = await get('/api/stuff/travel/packs')
  tickets.value = await get('/api/stuff/tickets')
}

async function genPack(t) {
  await post('/api/stuff/travel/pack', { template_id: t.id })
  packs.value = await get('/api/stuff/travel/packs')
  ElMessage.success(`已生成「${t.name}」打包清单`)
}

function packDone(p) { return p.items.filter(i => i.done).length }

async function togglePackItem(p, idx) {
  p.items[idx].done = !p.items[idx].done
  await put(`/api/stuff/travel/packs/${p.id}`, { items: p.items })
  packs.value = await get('/api/stuff/travel/packs')
}

async function delPack(p) {
  await del(`/api/stuff/travel/packs/${p.id}`)
  loadTravel()
}

function onTicketFile(file) {
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => { ticketDataUrl = reader.result }
  reader.readAsDataURL(file)
}

async function addTicket() {
  if (!ticketForm.info) return ElMessage.warning('填写车票信息')
  await post('/api/stuff/tickets', { ...ticketForm, dataUrl: ticketDataUrl })
  ticketForm.info = ''; ticketDataUrl = null
  loadTravel()
}

async function delTicket(t) {
  await del(`/api/stuff/tickets/${t.id}`)
  loadTravel()
}

onMounted(loadTravel)
</script>

<style scoped>
.travel-layout { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(300px, .95fr); gap: var(--s-4); align-items: start; }
.travel-col { min-width: 0; }
.sec-title { font-size: 12.5px; color: var(--text-3); margin-bottom: var(--s-2); }
@media (max-width: 980px) { .travel-layout { grid-template-columns: 1fr; } }
.grid-row { row-gap: var(--s-3); margin-bottom: var(--s-4); }
.meta-row { margin-top: var(--s-2); flex-wrap: wrap; }
.tpl-card { margin-bottom: var(--s-4); }
.chips { display: flex; flex-wrap: wrap; gap: var(--s-2); }
.ticket-add { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-2); margin-bottom: var(--s-4); }
.pack-card { display: flex; flex-direction: column; gap: var(--s-2); height: auto; }
.pack-progress { gap: var(--s-3); }
.pack-progress :deep(.el-progress) { flex: 1; }
.pack-items { margin-top: var(--s-1); }
.pack-foot { margin-top: auto; padding-top: var(--s-2); border-top: 1px solid var(--border); }
.packed { text-decoration: line-through; color: var(--text-3); }
.card-name { font-weight: 600; color: var(--text-1); }
.card-line { margin-top: var(--s-1); }
</style>