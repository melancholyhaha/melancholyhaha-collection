<template>
  <div>
    <div class="page-title">物品 · 证件 · 出行</div>
    <el-tabs v-model="tab">
      <!-- 证件 -->
      <el-tab-pane label="证件" name="docs">
        <div class="list-head">
          <span>共 {{ docs.length }} 件</span>
          <el-button type="primary" size="small" @click="docOpen = true">添加证件</el-button>
        </div>
        <el-row :gutter="12">
          <el-col v-for="d in docs" :key="d.id" :span="8" style="margin-bottom: 12px">
            <el-card shadow="never" :class="{ 'doc-danger': d.expiring, 'doc-expired': d.expired }">
              <div class="game-head">
                <b>{{ d.name }}</b>
                <el-tag size="small">{{ d.kind }}</el-tag>
              </div>
              <div class="doc-exp" :class="{ red: d.expiring }">
                {{ d.expired ? '已过期' : `剩 ${d.daysUntil} 天` }}（{{ d.expire_date || '无有效期' }}）
              </div>
              <div class="comp-note">{{ d.note }}</div>
              <el-button text type="danger" size="small" style="margin-top: 6px" @click="delDoc(d)">删除</el-button>
            </el-card>
          </el-col>
        </el-row>
      </el-tab-pane>

      <!-- 物品 -->
      <el-tab-pane label="物品清单" name="items">
        <div class="income-add">
          <el-input v-model="itemForm.name" placeholder="物品名" style="width: 160px" />
          <el-input v-model="itemForm.location" placeholder="放哪了（宿舍/家）" style="width: 160px" />
          <el-date-picker v-model="itemForm.warranty_until" type="date" value-format="YYYY-MM-DD" placeholder="保修到期" style="width: 150px" />
          <el-input v-model="itemForm.note" placeholder="备注（发票信息）" style="width: 180px" />
          <el-button type="primary" @click="addItem">添加</el-button>
        </div>
        <el-table :data="items" size="small">
          <el-table-column prop="name" label="物品" width="140" />
          <el-table-column prop="location" label="位置" width="140" />
          <el-table-column prop="warranty_until" label="保修到期" width="120" />
          <el-table-column prop="note" label="备注" />
          <el-table-column label="" width="70">
            <template #default="{ row }">
              <el-button text type="danger" size="small" @click="delItem(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <!-- 校园卡 -->
      <el-tab-pane label="校园卡" name="card">
        <div class="income-add">
          <el-input-number v-model="cardForm.amount" :min="0.01" placeholder="金额" style="width: 130px" />
          <el-radio-group v-model="cardForm.kind">
            <el-radio-button value="recharge">充值</el-radio-button>
            <el-radio-button value="consume">消费</el-radio-button>
          </el-radio-group>
          <el-input-number v-model="cardForm.balance" :min="0" placeholder="卡内余额(可选)" style="width: 150px" />
          <el-date-picker v-model="cardForm.date" type="date" value-format="YYYY-MM-DD" style="width: 140px" />
          <el-input v-model="cardForm.note" placeholder="备注" style="width: 140px" />
          <el-button type="primary" @click="addCard">记一笔</el-button>
        </div>
        <el-table :data="cardRows" size="small">
          <el-table-column prop="date" label="日期" width="110" />
          <el-table-column label="类型" width="90">
            <template #default="{ row }">
              <el-tag size="small" :type="row.kind === 'recharge' ? 'success' : 'warning'">{{ row.kind === 'recharge' ? '充值' : '消费' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="amount" label="金额" width="100">
            <template #default="{ row }">¥{{ row.amount }}</template>
          </el-table-column>
          <el-table-column prop="balance" label="余额" width="90" />
          <el-table-column prop="note" label="备注" />
          <el-table-column label="" width="70">
            <template #default="{ row }">
              <el-button text type="danger" size="small" @click="delCard(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <!-- 出行 -->
      <el-tab-pane label="出行清单" name="travel">
        <div class="lib-bar">
          <span class="tip">一键按模板生成待打包清单：</span>
          <el-button v-for="t in templates" :key="t.id" size="small" round @click="genPack(t)">{{ t.name }}（{{ t.items.length }}项）</el-button>
        </div>
        <el-row :gutter="12">
          <el-col v-for="p in packs" :key="p.id" :span="8" style="margin-bottom: 12px">
            <el-card shadow="never">
              <template #header>
                <div class="game-head">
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
        <div class="income-add">
          <el-select v-model="ticketForm.kind" style="width: 100px">
            <el-option label="火车票" value="train" />
            <el-option label="机票" value="flight" />
            <el-option label="汽车票" value="bus" />
          </el-select>
          <el-input v-model="ticketForm.info" placeholder="车次/航班、时间、座位" style="width: 280px" />
          <el-date-picker v-model="ticketForm.date" type="date" value-format="YYYY-MM-DD" style="width: 140px" />
          <DropUpload accept="image/*" @file="onTicketFile" style="min-width: 180px" />
          <el-button type="primary" @click="addTicket">归档</el-button>
        </div>
        <el-table :data="tickets" size="small">
          <el-table-column prop="date" label="日期" width="110" />
          <el-table-column label="类型" width="90">
            <template #default="{ row }">{{ { train: '火车', flight: '机票', bus: '汽车' }[row.kind] }}</template>
          </el-table-column>
          <el-table-column prop="info" label="信息" />
          <el-table-column label="截图" width="80">
            <template #default="{ row }">
              <el-image v-if="row.file" :src="`/${row.file}`" :preview-src-list="[`/${row.file}`]" style="width: 36px; height: 36px" fit="cover" />
              <span v-else class="tip">无</span>
            </template>
          </el-table-column>
          <el-table-column label="" width="70">
            <template #default="{ row }">
              <el-button text type="danger" size="small" @click="delTicket(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="docOpen" title="添加证件" width="400px">
      <el-form label-width="80px">
        <el-form-item label="类型">
          <el-select v-model="docForm.kind" style="width: 160px">
            <el-option v-for="k in ['身份证', '护照', '学生证', '驾照', '其他']" :key="k" :label="k" :value="k" />
          </el-select>
        </el-form-item>
        <el-form-item label="名称"><el-input v-model="docForm.name" /></el-form-item>
        <el-form-item label="有效期至"><el-date-picker v-model="docForm.expire_date" type="date" value-format="YYYY-MM-DD" /></el-form-item>
        <el-form-item label="备注"><el-input v-model="docForm.note" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="docOpen = false">取消</el-button>
        <el-button type="primary" @click="addDoc">添加</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { get, post, put, del } from '../api'
import DropUpload from '../components/DropUpload.vue'

const tab = ref('docs')
const docs = ref([])
const docOpen = ref(false)
const docForm = reactive({ kind: '身份证', name: '', expire_date: '', note: '' })
const items = ref([])
const itemForm = reactive({ name: '', location: '', warranty_until: '', note: '' })
const cardRows = ref([])
const cardForm = reactive({ amount: null, kind: 'recharge', balance: null, date: new Date().toISOString().slice(0, 10), note: '' })
const templates = ref([])
const packs = ref([])
const tickets = ref([])
const ticketForm = reactive({ kind: 'train', info: '', date: new Date().toISOString().slice(0, 10) })
let ticketDataUrl = null

async function loadAll() {
  docs.value = await get('/api/stuff/documents')
  items.value = await get('/api/stuff/items')
  cardRows.value = await get('/api/stuff/card')
  templates.value = await get('/api/stuff/travel/templates')
  packs.value = await get('/api/stuff/travel/packs')
  tickets.value = await get('/api/stuff/tickets')
}

async function addDoc() {
  if (!docForm.name) return ElMessage.warning('填写名称')
  await post('/api/stuff/documents', { ...docForm })
  docOpen.value = false
  docForm.name = ''; docForm.expire_date = ''; docForm.note = ''
  loadAll()
}

async function delDoc(d) {
  await ElMessageBox.confirm(`删除证件「${d.name}」？`, '确认', { type: 'warning' })
  await del(`/api/stuff/documents/${d.id}`)
  loadAll()
}

async function addItem() {
  if (!itemForm.name) return ElMessage.warning('填写物品名')
  await post('/api/stuff/items', { ...itemForm })
  itemForm.name = ''; itemForm.location = ''; itemForm.warranty_until = ''; itemForm.note = ''
  loadAll()
}

async function delItem(i) {
  await del(`/api/stuff/items/${i.id}`)
  loadAll()
}

async function addCard() {
  if (!cardForm.amount) return ElMessage.warning('填写金额')
  await post('/api/stuff/card', { ...cardForm })
  cardForm.amount = null; cardForm.note = ''
  loadAll()
}

async function delCard(r) {
  await del(`/api/stuff/card/${r.id}`)
  loadAll()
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
  loadAll()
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
  loadAll()
}

async function delTicket(t) {
  await del(`/api/stuff/tickets/${t.id}`)
  loadAll()
}

onMounted(loadAll)
</script>

<style scoped>
.doc-danger { border-color: var(--el-color-danger); }
.doc-expired { border-color: var(--el-border-color); opacity: .6; }
.doc-exp { color: var(--el-text-color-secondary); margin: 8px 0; }
.doc-exp.red { color: var(--el-color-danger); font-weight: 700; }
.packed { text-decoration: line-through; color: var(--el-text-color-secondary); }
.income-add { display: flex; gap: 8px; align-items: center; margin-bottom: 14px; flex-wrap: wrap; }
.lib-bar { display: flex; gap: 8px; align-items: center; margin-bottom: 12px; flex-wrap: wrap; }
.list-head { font-weight: 600; margin: 16px 0 8px; }
.game-head { display: flex; justify-content: space-between; align-items: center; }
.comp-note { color: var(--el-text-color-secondary); font-size: 12px; }
.tip { color: var(--el-text-color-secondary); font-size: 12px; }
</style>