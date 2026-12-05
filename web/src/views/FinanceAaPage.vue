<template>
  <div>
    <PageHeader title="AA 分账" subtitle="聚餐、房租等多人分摊，自动算转账" />
    <div class="aa-form">
      <el-input v-model="aaForm.title" placeholder="名目（如宿舍聚餐）" style="width: 220px" />
      <el-input-number v-model="aaForm.total" :min="0.01" placeholder="总金额" style="width: 160px" />
      <div v-for="(m, i) in aaForm.members" :key="i" class="aa-member">
        <el-input v-model="m.name" placeholder="姓名" style="width: 130px" />
        <el-input-number v-model="m.paid" :min="0" placeholder="已付" style="width: 140px" />
        <el-button text type="danger" @click="aaForm.members.splice(i, 1)">移除</el-button>
      </div>
      <el-button @click="aaForm.members.push({ name: '', paid: 0 })">+ 参与人</el-button>
      <el-button type="primary" @click="calcAA">计算分账</el-button>
    </div>
    <el-alert v-if="aaResult.length" type="success" :closable="false" style="margin: 14px 0; max-width: 480px">
      <div v-for="(s, i) in aaResult" :key="i">{{ s.from }} → 转给 {{ s.to }} ¥{{ s.amount }}</div>
    </el-alert>
    <div class="list-head">历史分账</div>
    <el-table :data="aaList" size="small">
      <el-table-column prop="title" label="名目" width="140" />
      <el-table-column prop="total" label="总额" width="100" />
      <el-table-column label="转账清单">
        <template #default="{ row }">
          <span v-for="(s, i) in row.settle" :key="i" class="aa-settle">{{ s.from }}→{{ s.to }} ¥{{ s.amount }}</span>
        </template>
      </el-table-column>
      <el-table-column label="" width="70">
        <template #default="{ row }">
          <el-button text type="danger" size="small" @click="delAA(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { get, post, del } from '../api'
import PageHeader from '../components/PageHeader.vue'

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

onMounted(loadPage)
</script>

<style scoped>
.aa-form { display: flex; flex-direction: column; gap: 8px; max-width: 480px; }
.aa-member { display: flex; gap: 8px; }
.aa-settle { margin-right: 10px; background: var(--el-fill-color-light); padding: 2px 8px; border-radius: 4px; }
.list-head { font-weight: 600; margin: 16px 0 8px; }
</style>