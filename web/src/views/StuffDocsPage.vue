<template>
  <div>
    <PageHeader title="证件">
      <el-button v-if="docs.length" type="primary" @click="openAdd">添加证件</el-button>
      <template #meta>
        <div class="row meta-row">
          <span class="pill">{{ docs.length }} 件在册</span>
          <span v-if="expiredCount" class="pill pill--danger">已过期 {{ expiredCount }}</span>
          <span v-if="soonCount" class="pill pill--warn">30 天内 {{ soonCount }}</span>
        </div>
      </template>
    </PageHeader>

    <RemoteSearch v-if="docs.length" class="page-search" placeholder="搜索证件名、号码或有效期" scope="stuff_docs" />

    <el-row v-if="docs.length" :gutter="12" class="grid-row">
      <el-col v-for="d in filteredDocs" :key="d.id" :xs="24" :sm="12" :md="8">
        <div class="card card-hover doc-card" @contextmenu.prevent="openCtx($event, d)">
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
            <span class="pill">{{ typeText(d.kind) }}</span>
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
      <el-button type="primary" @click="openAdd">添加证件</el-button>
    </EmptyState>

    <el-dialog v-model="docOpen" :title="editing ? '编辑证件' : '添加证件'" width="420px">
      <el-form label-width="80px">
        <el-form-item label="类型">
          <el-select v-model="typePick" style="width: 140px" @change="onTypePick">
            <el-option v-for="k in PRESETS" :key="k" :label="k" :value="k" />
            <el-option label="自定义…" value="__custom" />
          </el-select>
          <el-input
            v-if="typePick === '__custom'"
            v-model="docForm.kind"
            placeholder="比如：港澳通行证"
            style="width: 180px; margin-left: 8px"
            maxlength="12"
          />
        </el-form-item>
        <el-form-item label="名称"><el-input v-model="docForm.name" /></el-form-item>
        <el-form-item label="有效期至"><el-date-picker v-model="docForm.expire_date" type="date" value-format="YYYY-MM-DD" /></el-form-item>
        <el-form-item label="备注"><el-input v-model="docForm.note" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="docOpen = false">取消</el-button>
        <el-button type="primary" @click="saveDoc">{{ editing ? '保存' : '添加' }}</el-button>
      </template>
    </el-dialog>

    <Teleport to="body">
      <div v-if="ctx.open" class="ctx-menu" :style="{ left: ctx.x + 'px', top: ctx.y + 'px' }" @click.stop>
        <button @click="editDoc(ctx.doc)">修改</button>
        <button class="danger" @click="delDoc(ctx.doc)">删除</button>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { get, post, put, del } from '../api'
import PageHeader from '../components/PageHeader.vue'
import RemoteSearch from '../components/RemoteSearch.vue'
import { matchKeyword } from '../utils/filter.js'
import EmptyState from '../components/EmptyState.vue'

const docs = ref([])
const kw = ref('')
const filteredDocs = computed(() => docs.value.filter(d => matchKeyword(d, kw.value, ['name', 'number', 'expire_date', 'note'])))
const docOpen = ref(false)
const docForm = reactive({ kind: '身份证', name: '', expire_date: '', note: '' })
const editing = ref(null)

const TYPE_LABEL = {
  id: '身份证',
  passport: '护照',
  student: '学生证',
  license: '驾照',
  cert: '证书',
  other: '其他'
}
const typeText = v => TYPE_LABEL[v] || v || '其他'

const PRESETS = ['身份证', '护照', '学生证', '驾照', '其他']
const typePick = ref('身份证')
const ctx = reactive({ open: false, x: 0, y: 0, doc: null })

function onTypePick(v) {
  docForm.kind = v === '__custom' ? '' : v
}

function openAdd() {
  editing.value = null
  typePick.value = '身份证'
  Object.assign(docForm, { kind: '身份证', name: '', expire_date: '', note: '' })
  docOpen.value = true
}

function editDoc(d) {
  if (!d) return
  ctx.open = false
  editing.value = d
  Object.assign(docForm, {
    kind: d.kind || '其他',
    name: d.name || '',
    expire_date: d.expire_date || '',
    note: d.note || ''
  })
  typePick.value = PRESETS.includes(docForm.kind) ? docForm.kind : '__custom'
  docOpen.value = true
}

function openCtx(e, d) {
  ctx.doc = d
  ctx.x = Math.min(e.clientX, window.innerWidth - 140)
  ctx.y = Math.min(e.clientY, window.innerHeight - 90)
  ctx.open = true
}
function closeCtx() { ctx.open = false }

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

async function saveDoc() {
  const kind = String(docForm.kind || '').trim() || '其他'
  const name = String(docForm.name || '').trim()
  if (!name) return ElMessage.warning('填写名称')
  const isEdit = !!editing.value
  const body = { ...docForm, kind, name }
  if (isEdit) await put(`/api/stuff/documents/${editing.value.id}`, body)
  else await post('/api/stuff/documents', body)
  docOpen.value = false
  editing.value = null
  ElMessage.success(isEdit ? '已保存' : '已添加')
  loadDocs()
}

async function delDoc(d) {
  ctx.open = false
  if (!d) return
  try {
    await ElMessageBox.confirm(`删除证件「${d.name}」？`, '确认', { type: 'warning' })
  } catch { return }
  await del(`/api/stuff/documents/${d.id}`)
  loadDocs()
}

onMounted(() => {
  loadDocs()
  document.addEventListener('click', closeCtx)
})
onUnmounted(() => document.removeEventListener('click', closeCtx))
</script>

<style scoped>
.grid-row { row-gap: var(--s-3); }
.meta-row { margin-top: var(--s-2); flex-wrap: wrap; }
.doc-card { display: flex; flex-direction: column; gap: var(--s-2); height: 100%; }
.doc-days { margin: var(--s-1) 0; }
.doc-days.is-danger { color: var(--danger-500); }
.doc-note { margin: 0; }
.doc-foot { margin-top: auto; padding-top: var(--s-3); border-top: 1px solid var(--border); }
.ctx-menu {
  position: fixed; z-index: 4000; min-width: 120px;
  background: var(--bg-card); border: 1px solid var(--border);
  border-radius: 10px; padding: 4px;
  box-shadow: 0 16px 40px -18px rgba(15, 25, 50, .45);
}
.ctx-menu button {
  display: block; width: 100%; text-align: left;
  border: 0; background: transparent; padding: 8px 10px;
  border-radius: 7px; font-size: 13px; color: var(--text-1); cursor: pointer;
}
.ctx-menu button:hover { background: var(--bg-subtle); }
.ctx-menu button.danger { color: var(--danger-500); }
</style>