<template>
  <div>
    <div class="page-title">出行清单</div>

    <div class="travel-bar">
      <span class="tip">一键按模板生成待打包清单：</span>
      <el-button v-for="t in templates" :key="t.id" size="small" round @click="genPack(t)">{{ t.name }}（{{ t.items.length }}项）</el-button>
    </div>
    <el-row :gutter="12">
      <el-col v-for="p in packs" :key="p.id" :span="8" style="margin-bottom: 12px">
        <el-card shadow="never">
          <template #header>
            <div class="pack-head">
              <b>{{ p.template_name }}</b>
              <el-tag size="small" :type="packDone(p) === p.items.length ? 'success' : 'info'">{{ packDone(p) }}/{{ p.items.length }}</el-tag>
            </div>
          </template>
          <el-progress :percentage="Math.round(packDone(p) / p.items.length * 100)" :stroke-width="8" style="margin-bottom: 8px" />
          <el-checkbox v-for="(it, i) in p.items" :key="i" :model-value="it.done" @change="togglePackItem(p, i)">
            <span :class="{ packed: it.done }">{{ it.name }}</span>
          </el-checkbox>
          <div style="margin-top: 8px">
            <el-button text type="danger" size="small" @click="delPack(p)">删除清单</el-button>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <div class="list-head">车票 / 机票订单归档</div>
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
    <DataList :data="tickets" size="small">
      <el-table-column prop="date" label="日期" width="110" />
      <el-table-column label="类型" width="90">
        <template #default="{ row }">{{ { train: '火车', flight: '机票', bus: '汽车' }[row.kind] }}</template>
      </el-table-column>
      <el-table-column prop="info" label="信息" />
      <el-table-column label="截图" width="80">
        <template #default="{ row }">
          <el-image v-if="row.file" :src="`/${row.file}`" :preview-src-list="[`/${row.file}`]" preview-teleported style="width: 36px; height: 36px" fit="cover" />
          <span v-else class="tip">无</span>
        </template>
      </el-table-column>
      <el-table-column label="" width="70">
        <template #default="{ row }">
          <el-button text type="danger" size="small" @click="delTicket(row)">删除</el-button>
        </template>
      </el-table-column>
      <template #card="{ row }">
        <div class="card-list__title">{{ { train: '火车', flight: '机票', bus: '汽车' }[row.kind] }}</div>
        <div class="card-list__row"><span class="card-list__label">日期</span><span class="card-list__value">{{ row.date }}</span></div>
        <div class="card-list__row" v-if="row.info"><span class="card-list__label">信息</span><span class="card-list__value">{{ row.info }}</span></div>
        <div class="card-list__row" v-if="row.file"><span class="card-list__label">截图</span><span class="card-list__value"><el-image :src="`/${row.file}`" :preview-src-list="[`/${row.file}`]" preview-teleported style="width: 36px; height: 36px" fit="cover" /></span></div>
        <div class="card-list__actions"><el-button text type="danger" size="small" @click="delTicket(row)">删除</el-button></div>
      </template>
    </DataList>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { get, post, put, del } from '../api'
import DataList from '../components/DataList.vue'
import DropUpload from '../components/DropUpload.vue'

const templates = ref([])
const packs = ref([])
const tickets = ref([])
const ticketForm = reactive({ kind: 'train', info: '', date: new Date().toISOString().slice(0, 10) })
let ticketDataUrl = null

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
.travel-bar { display: flex; gap: 8px; align-items: center; margin-bottom: 12px; flex-wrap: wrap; }
.pack-head { display: flex; justify-content: space-between; align-items: center; }
.packed { text-decoration: line-through; color: var(--el-text-color-secondary); }
.ticket-add { display: flex; gap: 8px; align-items: center; margin-bottom: 14px; flex-wrap: wrap; }
.list-head { font-weight: 600; margin: 16px 0 8px; }
.tip { color: var(--el-text-color-secondary); font-size: 12px; }
</style>