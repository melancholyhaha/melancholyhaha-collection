<template>
  <div>
    <PageHeader title="收入" subtitle="兼职 / 奖学金 / 家里打钱的进账" />
    <div class="list-head">
      <el-date-picker v-model="month" type="month" value-format="YYYY-MM" :clearable="false" style="width: 140px" @change="loadPage" />
      <el-button type="primary" size="small" @click="incOpen = true">记一笔收入</el-button>
    </div>
    <el-table :data="incomes" size="small" max-height="420">
      <el-table-column prop="date" label="日期" width="110" />
      <el-table-column prop="kind" label="类型" width="100" />
      <el-table-column prop="amount" label="金额" width="120">
        <template #default="{ row }">+¥{{ row.amount }}</template>
      </el-table-column>
      <el-table-column prop="note" label="备注" />
      <el-table-column label="" width="70">
        <template #default="{ row }">
          <el-button text type="danger" size="small" @click="delIncome(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-empty v-if="!incomes.length" description="还没有收入记录">
      <el-button type="primary" @click="incOpen = true">记一笔收入</el-button>
    </el-empty>

    <el-dialog v-model="incOpen" title="记一笔收入" width="420px">
      <el-form label-width="90px">
        <el-form-item label="金额"><el-input-number v-model="incForm.amount" :min="0.01" style="width: 160px" /></el-form-item>
        <el-form-item label="类型">
          <el-radio-group v-model="incForm.kind">
            <el-radio-button v-for="k in incomeKinds" :key="k" :value="k">{{ k }}</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="备注"><el-input v-model="incForm.note" /></el-form-item>
        <el-form-item label="日期"><el-date-picker v-model="incForm.date" type="date" value-format="YYYY-MM-DD" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="incOpen = false">取消</el-button>
        <el-button type="primary" @click="addIncome">记入</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { get, post, del } from '../api'
import PageHeader from '../components/PageHeader.vue'

const incomeKinds = ['兼职', '奖学金', '家里打钱']
const month = ref(new Date().toISOString().slice(0, 7))
const incomes = ref([])
const incOpen = ref(false)
const incForm = reactive({ amount: null, kind: '兼职', note: '', date: new Date().toISOString().slice(0, 10) })

async function loadPage() {
  incomes.value = await get(`/api/finance/incomes?month=${month.value}`)
}

async function addIncome() {
  if (!incForm.amount) return ElMessage.warning('请填写金额')
  await post('/api/finance/incomes', { ...incForm })
  incOpen.value = false
  incForm.amount = null; incForm.note = ''
  loadPage()
}

async function delIncome(r) {
  await ElMessageBox.confirm(`删除这笔 ¥${r.amount}（${r.kind}）？`, '确认', { type: 'warning' })
  await del(`/api/finance/incomes/${r.id}`)
  loadPage()
}

onMounted(loadPage)
</script>

<style scoped>
.list-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; font-weight: 600; }
</style>