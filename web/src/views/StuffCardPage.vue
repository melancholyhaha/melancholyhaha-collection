<template>
  <div>
    <div class="page-title">校园卡</div>
    <div class="list-head">
      <span>收支流水</span>
      <el-button v-if="cardRows.length" type="primary" size="small" @click="cardOpen = true">记一笔</el-button>
    </div>
    <DataList :data="cardRows" size="small">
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
        <div class="card-list__title">{{ row.kind === 'recharge' ? '充值' : '消费' }}<span class="card-list__amount">¥{{ row.amount }}</span></div>
        <div class="card-list__row"><span class="card-list__label">日期</span><span class="card-list__value">{{ row.date }}</span></div>
        <div class="card-list__row"><span class="card-list__label">余额</span><span class="card-list__value">{{ row.balance }}<el-tag v-if="row.manual" size="small" style="margin-left: 4px">修正</el-tag></span></div>
        <div class="card-list__row" v-if="row.note"><span class="card-list__label">备注</span><span class="card-list__value">{{ row.note }}</span></div>
        <div class="card-list__actions"><el-button text type="danger" size="small" @click="delCard(row)">删除</el-button></div>
      </template>
    </DataList>
    <el-empty v-if="!cardRows.length" description="还没有流水">
      <el-button type="primary" @click="cardOpen = true">记一笔</el-button>
    </el-empty>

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
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { get, post, del } from '../api'
import DataList from '../components/DataList.vue'

const cardRows = ref([])
const cardOpen = ref(false)
const cardForm = reactive({ amount: null, kind: 'recharge', balance: null, date: new Date().toISOString().slice(0, 10), note: '' })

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
.list-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; font-weight: 600; }
</style>