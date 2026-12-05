<template>
  <div>
    <PageHeader title="物品清单" subtitle="记下放哪了，找的时候不翻箱倒柜">
      <el-button v-if="items.length" type="primary" size="small" @click="itemOpen = true">添加物品</el-button>
    </PageHeader>
    <DataList :data="items" size="small">
      <el-table-column prop="name" label="物品" width="140" />
      <el-table-column label="分类" width="100">
        <template #default="{ row }">{{ row.category || '—' }}</template>
      </el-table-column>
      <el-table-column prop="location" label="位置" width="140" />
      <el-table-column prop="warranty_until" label="保修到期" width="120" />
      <el-table-column prop="note" label="备注" />
      <el-table-column label="" width="70">
        <template #default="{ row }">
          <el-button text type="danger" size="small" @click="delItem(row)">删除</el-button>
        </template>
      </el-table-column>
    <template #card="{ row }">
        <div class="dl-row">
          <div class="dl-main">
            <div class="dl-title">{{ row.name }}</div>
            <div class="dl-sub">{{ row.category || '—' }} · {{ row.location || '未记录位置' }}</div>
            <div class="dl-sub" v-if="row.warranty_until">保修至 {{ row.warranty_until }}</div>
            <div class="dl-sub" v-if="row.note">{{ row.note }}</div>
          </div>
          <div class="dl-side">
            <el-button text type="danger" size="small" @click="delItem(row)">删除</el-button>
          </div>
        </div>
      </template>
    </DataList>
    <el-empty v-if="!items.length" description="还没有物品">
      <el-button type="primary" @click="itemOpen = true">添加物品</el-button>
    </el-empty>

    <el-dialog v-model="itemOpen" title="添加物品" width="420px">
      <el-form label-width="90px">
        <el-form-item label="物品名"><el-input v-model="itemForm.name" /></el-form-item>
        <el-form-item label="分类">
          <el-select v-model="itemForm.category" placeholder="选择或输入分类" style="width: 160px" filterable allow-create default-first-option clearable>
            <el-option v-for="c in CATEGORIES" :key="c" :label="c" :value="c" />
          </el-select>
        </el-form-item>
        <el-form-item label="位置"><el-input v-model="itemForm.location" placeholder="宿舍 / 家" /></el-form-item>
        <el-form-item label="保修到期"><el-date-picker v-model="itemForm.warranty_until" type="date" value-format="YYYY-MM-DD" /></el-form-item>
        <el-form-item label="备注"><el-input v-model="itemForm.note" placeholder="发票信息等" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="itemOpen = false">取消</el-button>
        <el-button type="primary" @click="addItem">添加</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { get, post, del } from '../api'
import PageHeader from '../components/PageHeader.vue'
import DataList from '../components/DataList.vue'

const items = ref([])
const itemOpen = ref(false)
const CATEGORIES = ['日用品', '电子产品', '衣物', '书籍', '其他']
const itemForm = reactive({ name: '', category: '', location: '', warranty_until: '', note: '' })

async function loadItems() {
  items.value = await get('/api/stuff/items')
}

async function addItem() {
  if (!itemForm.name) return ElMessage.warning('填写物品名')
  await post('/api/stuff/items', { ...itemForm })
  itemOpen.value = false
  itemForm.name = ''; itemForm.category = ''; itemForm.location = ''; itemForm.warranty_until = ''; itemForm.note = ''
  loadItems()
}

async function delItem(i) {
  await ElMessageBox.confirm(`删除物品「${i.name}」？`, '确认', { type: 'warning' })
  await del(`/api/stuff/items/${i.id}`)
  loadItems()
}

onMounted(loadItems)
</script>

<style scoped>
.list-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; font-weight: 600; }
</style>