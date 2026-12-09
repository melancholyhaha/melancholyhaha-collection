<template>
  <div>
    <PageHeader title="物品清单" subtitle="东西记清楚，保修期不会悄悄过期">
      <el-button v-if="items.length" type="primary" @click="itemOpen = true">添加物品</el-button>
    </PageHeader>

    <RemoteSearch v-if="items.length" class="page-search" placeholder="搜索物品名、位置或备注" scope="stuff_items" hint="只搜索物品清单" />

    <div v-if="items.length" class="stat-row">
      <div class="card stat-card">
        <div class="stat-label">在册物品</div>
        <div class="stat-num">{{ items.length }}<span class="unit">件</span></div>
      </div>
      <div class="card stat-card">
        <div class="stat-label">分类</div>
        <div class="stat-num">{{ categories.length }}<span class="unit">类</span></div>
      </div>
      <div class="card stat-card">
        <div class="stat-label">保修期内</div>
        <div class="stat-num">{{ inWarranty }}<span class="unit">件</span></div>
      </div>
    </div>

    <div v-if="items.length" class="chips">
      <button
        v-for="c in chips"
        :key="c.value"
        type="button"
        class="pill chip"
        :class="{ 'pill--brand': activeCat === c.value }"
        @click="activeCat = c.value"
      >
        {{ c.label }}
      </button>
    </div>

    <DataList v-if="filteredItems.length" :rows="filteredItems" row-key="id" size="small">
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
        <div class="row-between">
          <div class="flex-1">
            <div class="card-name truncate">{{ row.name }}</div>
            <div class="muted card-line">{{ row.category || '未分类' }} · {{ row.location || '位置未记' }}</div>
            <div class="muted card-line">保修至 {{ row.warranty_until || '—' }}</div>
          </div>
          <span class="pill pill--brand">{{ row.category || '其他' }}</span>
        </div>
      </template>
    </DataList>

    <EmptyState
      v-else-if="!items.length"
      icon="Box"
      title="还没有物品"
      description="把宿舍和家里的东西记一笔，找东西、查保修都快。"
    >
      <el-button type="primary" @click="itemOpen = true">添加物品</el-button>
    </EmptyState>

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
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { get, post, del } from '../api'
import PageHeader from '../components/PageHeader.vue'
import RemoteSearch from '../components/RemoteSearch.vue'
import { matchKeyword } from '../utils/filter.js'
import EmptyState from '../components/EmptyState.vue'
import DataList from '../components/DataList.vue'
import { todayLocal } from '../utils/date'

const items = ref([])
const kw = ref('')
const itemOpen = ref(false)
const CATEGORIES = ['日用品', '电子产品', '衣物', '书籍', '其他']
const itemForm = reactive({ name: '', category: '', location: '', warranty_until: '', note: '' })

// 筛选与计数都是展示派生，不碰接口
const activeCat = ref('')

const categories = computed(() => [...new Set(items.value.map(i => i.category).filter(Boolean))])

const chips = computed(() => [
  { value: '', label: `全部 ${items.value.length}` },
  ...categories.value.map(c => ({ value: c, label: c }))
])

const filteredItems = computed(() => {
  const arr = activeCat.value ? items.value.filter(i => i.category === activeCat.value) : items.value
  return arr.filter(i => matchKeyword(i, kw.value, ['name', 'location', 'note', 'category']))
})

const inWarranty = computed(() => {
  const today = todayLocal()
  return items.value.filter(i => i.warranty_until && i.warranty_until >= today).length
})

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
.stat-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--s-3); margin-bottom: var(--s-4); }
.stat-card { padding: var(--s-4); }
.stat-card .stat-num { margin-top: var(--s-1); }
.chips { display: flex; flex-wrap: wrap; gap: var(--s-2); margin-bottom: var(--s-4); }
.chip { border: 0; cursor: pointer; font-family: inherit; }
.card-name { font-weight: 600; color: var(--text-1); }
.card-line { margin-top: var(--s-1); }
@media (max-width: 767px) {
  .stat-row { gap: var(--s-2); }
  .stat-card { padding: var(--s-3); }
}
</style>