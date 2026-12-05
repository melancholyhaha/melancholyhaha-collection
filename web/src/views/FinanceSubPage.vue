<template>
  <div>
    <PageHeader title="订阅管理" subtitle="固定支出与下次扣费" />
    <div class="list-head">
      <span>共 {{ subs.length }} 个订阅</span>
      <el-button type="primary" size="small" @click="subOpen = true">添加订阅</el-button>
    </div>
    <el-table :data="subs" size="small">
      <el-table-column prop="name" label="名称" width="140" />
      <el-table-column prop="monthly_fee" label="月费" width="100">
        <template #default="{ row }">¥{{ row.monthly_fee }}</template>
      </el-table-column>
      <el-table-column prop="next_charge_date" label="下次扣费" width="120" />
      <el-table-column label="倒计时" width="140">
        <template #default="{ row }">
          <el-tag v-if="row.expiring" type="danger" size="small">{{ row.daysUntilCharge }} 天后扣费</el-tag>
          <span v-else>{{ row.daysUntilCharge }} 天</span>
        </template>
      </el-table-column>
      <el-table-column label="" width="70">
        <template #default="{ row }">
          <el-button text type="danger" size="small" @click="delSub(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-empty v-if="!subs.length" description="还没有订阅">
      <el-button type="primary" @click="subOpen = true">添加订阅</el-button>
    </el-empty>

    <el-dialog v-model="subOpen" title="添加订阅" width="420px">
      <el-form label-width="90px">
        <el-form-item label="名称"><el-input v-model="subForm.name" /></el-form-item>
        <el-form-item label="月费"><el-input-number v-model="subForm.monthly_fee" :min="0" style="width: 160px" /></el-form-item>
        <el-form-item label="下次扣费"><el-date-picker v-model="subForm.next_charge_date" type="date" value-format="YYYY-MM-DD" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="subOpen = false">取消</el-button>
        <el-button type="primary" @click="addSub">添加</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { get, post, del } from '../api'
import PageHeader from '../components/PageHeader.vue'

const subs = ref([])
const subOpen = ref(false)
const subForm = reactive({ name: '', monthly_fee: null, next_charge_date: '' })

async function loadPage() {
  subs.value = await get('/api/finance/subscriptions')
}

async function addSub() {
  if (!subForm.name) return ElMessage.warning('填写名称')
  await post('/api/finance/subscriptions', { ...subForm })
  subOpen.value = false
  subForm.name = ''; subForm.monthly_fee = null; subForm.next_charge_date = ''
  loadPage()
}

async function delSub(r) {
  await ElMessageBox.confirm(`删除订阅「${r.name}」？`, '确认', { type: 'warning' })
  await del(`/api/finance/subscriptions/${r.id}`)
  loadPage()
}

onMounted(loadPage)
</script>

<style scoped>
.list-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; font-weight: 600; }
</style>