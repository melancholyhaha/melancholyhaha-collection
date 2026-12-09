<template>
  <div>
    <PageHeader title="证件" subtitle="到期日记在一处，提前 30 天心里就有数">
      <el-button v-if="docs.length" type="primary" @click="docOpen = true">添加证件</el-button>
      <template #meta>
        <div class="row meta-row">
          <span class="pill">{{ docs.length }} 件在册</span>
          <span v-if="expiredCount" class="pill pill--danger">已过期 {{ expiredCount }}</span>
          <span v-if="soonCount" class="pill pill--warn">30 天内 {{ soonCount }}</span>
        </div>
      </template>
    </PageHeader>

    <RemoteSearch v-if="docs.length" class="page-search" placeholder="搜索证件名、号码或有效期" scope="stuff_docs" hint="只搜索证件" />

    <el-row v-if="docs.length" :gutter="12" class="grid-row">
      <el-col v-for="d in filteredDocs" :key="d.id" :xs="24" :sm="12" :md="8">
        <div class="card card-hover doc-card">
          <div class="card-title">
            <span class="truncate">{{ d.name }}</span>
            <span class="pill" :class="statusClass(d)">{{ statusText(d) }}</span>
          </div>
          <div v-if="d.expire_date" class="muted">有效期至 {{ d.expire_date }}</div>
          <div class="stat-num doc-days" :class="{ 'is-danger': d.expired }">
            {{ d.expire_date ? Math.abs(d.daysUntil) : '∞' }}<span class="unit">{{
              d.expire_date ? (d.expired ? '天前已过期' : '天后到期') : '长期有效'
            }}</span>
          </div>
          <p v-if="d.note" class="muted clamp-2 doc-note">{{ d.note }}</p>
          <div class="row-between doc-foot">
            <span class="pill">{{ d.kind }}</span>
            <el-button text type="danger" size="small" @click="delDoc(d)">删除</el-button>
          </div>
        </div>
      </el-col>
    </el-row>

    <EmptyState
      v-else
      icon="Postcard"
      title="还没有证件"
      description="把身份证、护照、学生证的到期日记进来，快到期的会被标出来。"
    >
      <el-button type="primary" @click="docOpen = true">添加证件</el-button>
    </EmptyState>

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
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { get, post, del } from '../api'
import PageHeader from '../components/PageHeader.vue'
import RemoteSearch from '../components/RemoteSearch.vue'
import { matchKeyword } from '../utils/filter.js'
import EmptyState from '../components/EmptyState.vue'

const docs = ref([])
const kw = ref('')
const filteredDocs = computed(() => docs.value.filter(d => matchKeyword(d, kw.value, ['name', 'number', 'expire_date', 'note'])))
const docOpen = ref(false)
const docForm = reactive({ kind: '身份证', name: '', expire_date: '', note: '' })

// 只看数据、不改数据的展示派生
const expiredCount = computed(() => docs.value.filter(d => d.expired).length)
const soonCount = computed(() => docs.value.filter(d => d.expiring && !d.expired).length)

function statusText(d) {
  if (!d.expire_date) return '长期'
  if (d.expired) return '已过期'
  if (d.expiring) return '30 天内'
  return '正常'
}

function statusClass(d) {
  if (!d.expire_date) return 'pill--ok'
  if (d.expired) return 'pill--danger'
  if (d.expiring) return 'pill--warn'
  return 'pill--ok'
}

async function loadDocs() {
  docs.value = await get('/api/stuff/documents')
}

async function addDoc() {
  if (!docForm.name) return ElMessage.warning('填写名称')
  await post('/api/stuff/documents', { ...docForm })
  docOpen.value = false
  docForm.name = ''; docForm.expire_date = ''; docForm.note = ''
  loadDocs()
}

async function delDoc(d) {
  await ElMessageBox.confirm(`删除证件「${d.name}」？`, '确认', { type: 'warning' })
  await del(`/api/stuff/documents/${d.id}`)
  loadDocs()
}

onMounted(loadDocs)
</script>

<style scoped>
.grid-row { row-gap: var(--s-3); }
.meta-row { margin-top: var(--s-2); flex-wrap: wrap; }
.doc-card { display: flex; flex-direction: column; gap: var(--s-2); height: 100%; }
.doc-days { margin: var(--s-1) 0; }
.doc-days.is-danger { color: var(--danger-500); }
.doc-note { margin: 0; }
.doc-foot { margin-top: auto; padding-top: var(--s-3); border-top: 1px solid var(--border); }
</style>