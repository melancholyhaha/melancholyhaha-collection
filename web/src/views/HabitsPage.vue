<template>
  <div>
    <PageHeader title="习惯打卡" subtitle="一天一个圆点，连续天数自动累计">
      <el-button v-if="habits.length" type="primary" @click="openAddHabit">添加习惯</el-button>
    </PageHeader>

    <RemoteSearch v-if="habits.length" class="page-search" placeholder="搜索习惯名或日期" scope="habit" hint="只搜索习惯" />

    <el-row v-if="habits.length" :gutter="16">
      <el-col v-for="h in filteredHabits" :key="h.id" :xs="24" :sm="12" :md="8" class="habit-col">
        <div class="card-list__item habit-card">
          <div class="habit-head">
            <div class="habit-title-wrap">
              <div class="habit-name">{{ h.name }}</div>
              <div class="habit-meta">
                <span class="pill">{{ schedLabel(h.schedule) }}</span>
                <span v-if="h.start_date || h.end_date" class="pill">
                  {{ (h.start_date || '…') + ' ~ ' + (h.end_date || '至今') }}
                </span>
              </div>
            </div>
            <span v-if="h.streak > 0" class="pill pill--brand">连续 {{ h.streak }} 天</span>
          </div>

          <div class="habit-week">
            <div v-for="(c, i) in last7(h)" :key="i" class="day">
              <span class="day__label">{{ c.label }}</span>
              <button
                type="button"
                class="day__dot"
                :class="{ 'is-on': c.checked, 'is-today': c.today }"
                :disabled="!c.today"
                :aria-pressed="c.checked"
                :aria-label="`${c.label} ${c.checked ? '已打卡' : '未打卡'}`"
                :title="c.today ? '点击切换今日打卡' : '只能打卡今天'"
                @click="toggleHabit(h)"
              >
                <el-icon v-if="c.checked"><Check /></el-icon>
              </button>
            </div>
          </div>

          <div class="habit-foot">
            <el-button
              :type="h.checkedToday ? 'success' : 'primary'"
              :plain="!!h.checkedToday"
              size="small"
              :disabled="!isPlannedToday(h) && !h.checkedToday"
              @click="toggleHabit(h)"
            >
              {{ h.checkedToday ? '今日已打卡' : (isPlannedToday(h) ? '今日打卡' : '今日无需打卡') }}
            </el-button>
            <div class="habit-actions">
              <el-button text size="small" @click="editHabit(h)">设置</el-button>
              <el-button text type="danger" size="small" @click="delHabit(h)">删除</el-button>
            </div>
          </div>
        </div>
      </el-col>
    </el-row>

    <div v-else class="card">
      <EmptyState
        icon="Calendar"
        title="还没有习惯"
        description="从一个小目标开始，每天点一下"
      >
        <el-button type="primary" @click="openAddHabit">添加习惯</el-button>
      </EmptyState>
    </div>

    <el-dialog v-model="habitEditOpen" :title="habitEditForm.id ? '习惯详细设置' : '新建习惯'" width="420px">
      <el-form label-width="90px">
        <el-form-item label="名称">
          <el-input v-model="habitEditForm.name" placeholder="如：背单词" />
          <div class="preset-row">
            <el-button v-for="p in ['早起', '跑步', '背单词', '不熬夜']" :key="p" size="small" round @click="habitEditForm.name = p">{{ p }}</el-button>
          </div>
        </el-form-item>
        <el-form-item label="打卡频率">
          <el-checkbox-group v-model="habitEditForm.schedule">
            <el-checkbox v-for="(n, i) in ['周一', '周二', '周三', '周四', '周五', '周六', '周日']" :key="i" :value="i + 1">{{ n }}</el-checkbox>
          </el-checkbox-group>
          <div class="muted">不勾选任何天 = 每天都要打卡；非计划日不算断</div>
        </el-form-item>
        <el-form-item label="时间段">
          <el-date-picker v-model="habitEditForm.start_date" type="date" value-format="YYYY-MM-DD" placeholder="开始日期（可选）" style="width: 150px" />
          <span class="muted">至</span>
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
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Check } from '@element-plus/icons-vue'
import PageHeader from '../components/PageHeader.vue'
import EmptyState from '../components/EmptyState.vue'
import RemoteSearch from '../components/RemoteSearch.vue'
import { matchKeyword } from '../utils/filter.js'
import { get, post, put, del } from '../api'

const habits = ref([])

// 板块内搜索：按习惯名，或按日期（YYYY-MM-DD / MM-DD）显示当天打卡习惯
const kw = ref('')
const filteredHabits = computed(() => {
  const k = kw.value
  if (!k) return habits.value
  if (/^\d{4}-\d{2}-\d{2}$/.test(k) || /^\d{2}-\d{2}$/.test(k)) {
    return habits.value.filter(h => (h.monthDates || []).some(dd => dd === k || dd.endsWith(k)))
  }
  return habits.value.filter(h => matchKeyword(h, k, ['name', 'note']))
})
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
  const names = ['一', '二', '三', '四', '五', '六', '日']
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
.habit-col { margin-bottom: var(--s-4); }
.habit-card { display: flex; flex-direction: column; gap: var(--s-4); height: 100%; }
.habit-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--s-2); }
.habit-title-wrap { min-width: 0; }
.habit-name { font-size: var(--fs-16); font-weight: 600; color: var(--text-1); word-break: break-word; }
.habit-meta { display: flex; flex-wrap: wrap; gap: var(--s-1); margin-top: var(--s-2); }
.habit-meta .pill { height: 22px; font-size: var(--fs-11); }

.habit-week { display: flex; gap: var(--s-2); }
.day { display: flex; flex-direction: column; align-items: center; gap: var(--s-1); flex: 1; }
.day__label { font-size: var(--fs-11); color: var(--text-3); line-height: 1; }
.day__dot {
  width: 26px;
  height: 26px;
  padding: 0;
  border-radius: 50%;
  border: 1.5px solid var(--border-strong);
  background: var(--bg-subtle);
  color: var(--bg-card);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background var(--t-fast), border-color var(--t-fast), transform var(--t-fast);
}
.day__dot .el-icon { font-size: 13px; }
.day__dot.is-on { background: var(--ok-500); border-color: var(--ok-500); }
.day__dot.is-today { box-shadow: 0 0 0 2px var(--brand-50), 0 0 0 3px var(--brand-500); }
.day__dot.is-today:hover { transform: scale(1.06); }
.day__dot:disabled { cursor: default; }
.day__dot:disabled:hover { transform: none; }

.habit-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--s-2); margin-top: auto; }
.habit-actions { display: flex; flex-shrink: 0; }
.habit-actions .el-button { margin-left: 0; }
.preset-row { display: flex; flex-wrap: wrap; gap: var(--s-1); margin-top: var(--s-2); }
.preset-row .el-button { margin-left: 0; }

@media (max-width: 767px) {
  .habit-name { font-size: var(--fs-14); }
  .habit-week { gap: var(--s-1); }
  .day__dot { width: 32px; height: 32px; }
  .habit-foot { flex-wrap: wrap; }
}
</style>