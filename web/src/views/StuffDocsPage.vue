<template>
  <div>
    <PageHeader title="证件" subtitle="有效期到了会提醒，别让证件过期">
      <el-button v-if="docs.length" type="primary" size="small" @click="docOpen = true">添加证件</el-button>
    </PageHeader>
    <el-row :gutter="12">
      <el-col v-for="d in docs" :key="d.id" :xs="24" :sm="12" :md="8" style="margin-bottom: 12px">
        <div class="card" :class="{ 'doc-danger': d.expiring, 'doc-expired': d.expired }">
          <div class="doc-head">
            <b>{{ d.name }}</b>
            <el-tag size="small">{{ d.kind }}</el-tag>
          </div>
          <div class="doc-exp" :class="{ red: d.expiring || d.expired }">
            <span v-if="!d.expire_date">长期有效</span>
            <span v-else-if="d.expired">已过期 {{ Math.abs(d.daysUntil) }} 天（{{ d.expire_date }}）</span>
            <span v-else>剩 {{ d.daysUntil }} 天（{{ d.expire_date }}）</span>
          </div>
          <div class="doc-note">{{ d.note }}</div>
          <el-button text type="danger" size="small" style="margin-top: 6px" @click="delDoc(d)">删除</el-button>
        </div>
      </el-col>
    </el-row>
    <el-empty v-if="!docs.length" description="还没有证件">
      <el-button type="primary" @click="docOpen = true">添加证件</el-button>
    </el-empty>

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
import { get, post, del } from '../api'
import PageHeader from '../components/PageHeader.vue'

const docs = ref([])
const docOpen = ref(false)
const docForm = reactive({ kind: '身份证', name: '', expire_date: '', note: '' })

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
.doc-danger { border-color: var(--danger-500); }
.doc-expired { opacity: .6; }
.doc-exp { color: var(--text-2); margin: 8px 0; }
.doc-exp.red { color: var(--danger-500); font-weight: 600; }
.doc-head { display: flex; justify-content: space-between; align-items: center; }
.doc-note { color: var(--text-3); font-size: 12px; }
</style>