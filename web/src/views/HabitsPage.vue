<template>
  <div>
    <div class="page-title">习惯打卡</div>

    <div class="quick-add">
      <el-input v-model="newHabit" placeholder="新习惯名（如：背单词）" style="width: 300px" @keyup.enter="addHabit" />
      <el-button type="primary" @click="addHabit">添加</el-button>
      <span class="preset" v-for="p in ['早起','跑步','背单词','不熬夜']" :key="p">
        <el-button size="small" round @click="newHabit = p; addHabit()">{{ p }}</el-button>
      </span>
    </div>

    <div v-for="h in habits" :key="h.id" class="habit-row">
      <div class="flex-1">
        <span class="habit-name">{{ h.name }}</span>
        <el-tag size="small" type="info">{{ schedLabel(h.schedule) }}</el-tag>
        <el-tag type="danger" size="small" v-if="h.streak > 0">🔥 连续 {{ h.streak }} 天</el-tag>
        <span class="dot-week">
          <span v-for="(c, i) in last7(h)" :key="i" class="dot" :class="{ on: c }" />
        </span>
      </div>
      <el-button :type="h.checkedToday ? 'success' : 'default'" round :disabled="!isPlannedToday(h) && !h.checkedToday" @click="toggleHabit(h)">
        {{ h.checkedToday ? '✓ 今日已打卡' : (isPlannedToday(h) ? '今日打卡' : '今日无需打卡') }}
      </el-button>
      <el-button text size="small" @click="editHabit(h)">设置</el-button>
      <el-button text type="danger" size="small" @click="delHabit(h)">删除</el-button>
    </div>

    <el-dialog v-model="habitEditOpen" title="习惯详细设置" width="420px">
      <el-form label-width="90px">
        <el-form-item label="名称"><el-input v-model="habitEditForm.name" /></el-form-item>
        <el-form-item label="打卡频率">
          <el-checkbox-group v-model="habitEditForm.schedule">
            <el-checkbox v-for="(n, i) in ['周一','周二','周三','周四','周五','周六','周日']" :key="i" :value="i + 1">{{ n }}</el-checkbox>
          </el-checkbox-group>
          <div class="tip">不勾选任何天 = 每天都要打卡；非计划日不算断</div>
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
import { get, post, del } from '../api'

const habits = ref([])
const newHabit = ref('')
const habitEditOpen = ref(false)
const habitEditForm = reactive({ id: null, name: '', schedule: [] })

async function loadPage() {
  habits.value = await get('/api/todo/habits')
}

async function addHabit() {
  if (!newHabit.value.trim()) return ElMessage.warning('请填写习惯名')
  await post('/api/todo/habits', { name: newHabit.value })
  newHabit.value = ''
  loadPage()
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
  Object.assign(habitEditForm, { id: h.id, name: h.name, schedule: [...(h.schedule || [])] })
  habitEditOpen.value = true
}

async function saveHabitEdit() {
  if (!habitEditForm.name) return ElMessage.warning('名称必填')
  await put(`/api/todo/habits/${habitEditForm.id}`, { name: habitEditForm.name, schedule: habitEditForm.schedule })
  habitEditOpen.value = false
  ElMessage.success('已保存')
  loadPage()
}

function last7(h) {
  const dates = new Set(h.monthDates || [])
  const out = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i)
    const p = n => String(n).padStart(2, '0')
    out.push(dates.has(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`))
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
.dot-week { margin-left: 10px; display: inline-flex; gap: 4px; }
.dot { width: 10px; height: 10px; border-radius: 50%; background: var(--el-fill-color-darker); display: inline-block; }
.dot.on { background: var(--el-color-success); }
.flex-1 { flex: 1; display: flex; align-items: center; }
.preset { margin-left: 4px; }
.tip { color: var(--el-text-color-secondary); font-size: 12px; }
</style>