<template>
  <div>
    <PageHeader title="习惯打卡" subtitle="不勾选任何天 = 每天，非计划日不算断">
      <el-button v-if="habits.length" type="primary" @click="openAddHabit">＋ 添加习惯</el-button>
    </PageHeader>

    <div v-for="h in habits" :key="h.id" class="habit-row">
      <div class="flex-1">
        <span class="habit-name">{{ h.name }}</span>
        <el-tag size="small" type="info">{{ schedLabel(h.schedule) }}</el-tag>
        <el-tag size="small" v-if="h.start_date || h.end_date">{{ (h.start_date || '…') + ' ~ ' + (h.end_date || '至今') }}</el-tag>
        <el-tag type="danger" size="small" v-if="h.streak > 0">连续 {{ h.streak }} 天</el-tag>
        <span class="dot-week">
          <span v-for="(c, i) in last7(h)" :key="i" class="dot-cell">
            <span class="dot-label">{{ c.label }}</span>
            <span class="dot" :class="{ on: c.checked, today: c.today }" :title="`${c.label} ${c.checked ? '已打卡' : '未打卡'}`" />
          </span>
        </span>
      </div>
      <div class="habit-actions">
        <el-button :type="h.checkedToday ? 'success' : 'default'" round :disabled="!isPlannedToday(h) && !h.checkedToday" @click="toggleHabit(h)">
          {{ h.checkedToday ? '✓ 今日已打卡' : (isPlannedToday(h) ? '今日打卡' : '今日无需打卡') }}
        </el-button>
        <el-button text size="small" @click="editHabit(h)">设置</el-button>
        <el-button text type="danger" size="small" @click="delHabit(h)">删除</el-button>
      </div>
    </div>

    <el-empty v-if="!habits.length" description="还没有习惯，从一个小目标开始">
      <el-button type="primary" @click="openAddHabit">＋ 添加习惯</el-button>
    </el-empty>

    <el-dialog v-model="habitEditOpen" :title="habitEditForm.id ? '习惯详细设置' : '新建习惯'" width="420px">
      <el-form label-width="90px">
        <el-form-item label="名称">
          <el-input v-model="habitEditForm.name" placeholder="如：背单词" />
          <span v-for="p in ['早起','跑步','背单词','不熬夜']" :key="p">
            <el-button size="small" round style="margin-right: 6px" @click="habitEditForm.name = p">{{ p }}</el-button>
          </span>
        </el-form-item>
        <el-form-item label="打卡频率">
          <el-checkbox-group v-model="habitEditForm.schedule">
            <el-checkbox v-for="(n, i) in ['周一','周二','周三','周四','周五','周六','周日']" :key="i" :value="i + 1">{{ n }}</el-checkbox>
          </el-checkbox-group>
          <div class="tip">不勾选任何天 = 每天都要打卡；非计划日不算断</div>
        </el-form-item>
        <el-form-item label="时间段">
          <el-date-picker v-model="habitEditForm.start_date" type="date" value-format="YYYY-MM-DD" placeholder="开始日期（可选）" style="width: 150px" />
          <span class="tip">至</span>
          <el-date-picker v-model="habitEditForm.end_date" type="date" value-format="YYYY-MM-DD" placeholder="结束日期（可选）" style="width: 150px" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="habitEditOpen = false">取消</el-button>
        <el-button type="primary" @click="saveHabitEdit">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { get, post, put, del } from '../api'
import PageHeader from '../components/PageHeader.vue'

const habits = ref([])
const habitEditOpen = ref(false)
const habitEditForm = reactive({ id: null, name: '', schedule: [], start_date: '', end_date: '' })

async function loadPage() {
  habits.value = await get('/api/todo/habits')
}

function openAddHabit() {
  Object.assign(habitEditForm, { id: null, name: '', schedule: [], start_date: '', end_date: '' })
  habitEditOpen.value = true
}

async function toggleHabit(h) {
  await post(`/api/todo/habits/${h.id}/check`, {})
  loadPage()
}

async function delHabit(h) {
  await ElMessageBox.confirm(`删除习惯「${h.name}」及其打卡记录？`, '确认', { type: 'warning' })
  await del(`/api/todo/habits/${h.id}`)
  loadPage()
}

function schedLabel(schedule) {
  const arr = schedule || []
  if (!arr.length) return '每天'
  const names = ['一','二','三','四','五','六','日']
  return '每周' + names.filter((d, i) => arr.includes(i + 1)).join('')
}

function isPlannedToday(h) {
  const arr = h.schedule || []
  if (!arr.length) return true
  const d = new Date(); const wd = d.getDay() === 0 ? 7 : d.getDay()
  return arr.includes(wd)
}

function editHabit(h) {
  Object.assign(habitEditForm, { id: h.id, name: h.name, schedule: [...(h.schedule || [])], start_date: h.start_date || '', end_date: h.end_date || '' })
  habitEditOpen.value = true
}

async function saveHabitEdit() {
  if (!habitEditForm.name) return ElMessage.warning('名称必填')
  const payload = { name: habitEditForm.name, schedule: habitEditForm.schedule, start_date: habitEditForm.start_date || null, end_date: habitEditForm.end_date || null }
  if (habitEditForm.id) {
    await put(`/api/todo/habits/${habitEditForm.id}`, payload)
  } else {
    await post('/api/todo/habits', payload)
  }
  habitEditOpen.value = false
  ElMessage.success('已保存')
  loadPage()
}

function last7(h) {
  const dates = new Set(h.monthDates || [])
  const out = []
  const names = ['日', '一', '二', '三', '四', '五', '六']
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i)
    const p = n => String(n).padStart(2, '0')
    out.push({
      checked: dates.has(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`),
      label: names[d.getDay()],
      today: i === 0
    })
  }
  return out
}

onMounted(loadPage)
</script>

<style scoped>
.quick-add { display: flex; gap: 10px; align-items: center; margin-bottom: 16px; flex-wrap: wrap; }
.habit-row {
  display: flex; align-items: center; gap: 12px; padding: 12px 10px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.habit-name { font-weight: 600; margin-right: 10px; }
.dot-week { margin-left: 10px; display: inline-flex; gap: 6px; }
.dot-cell { display: inline-flex; flex-direction: column; align-items: center; gap: 2px; }
.dot-label { font-size: 11px; color: var(--el-text-color-secondary); line-height: 1; }
.dot { width: 10px; height: 10px; border-radius: 50%; background: var(--el-fill-color-darker); display: inline-block; }
.dot.on { background: var(--el-color-success); }
.dot.today { outline: 2px solid var(--el-color-primary); outline-offset: 1px; }
.flex-1 { flex: 1; display: flex; align-items: center; }
.preset { margin-left: 4px; }
.tip { color: var(--el-text-color-secondary); font-size: 12px; }

/* 移动端（<=768px）：习惯行纵向堆叠，名字不再竖排 */
@media (max-width: 768px) {
  .habit-row { flex-direction: column; align-items: stretch; }
  .habit-row .flex-1 { flex-direction: column; align-items: flex-start; gap: 6px; }
  .habit-name { white-space: normal; word-break: break-word; margin-right: 0; }
  .dot-week { margin-left: 0; flex-wrap: wrap; }
  .habit-actions { display: flex; justify-content: flex-end; gap: 8px; width: 100%; }
  .habit-actions .el-button { margin-left: 0; }
}
</style>