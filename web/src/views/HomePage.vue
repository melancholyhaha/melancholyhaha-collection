<template>
  <div>
    <div class="home-top">
      <div>
        <div class="home-date">{{ d.date }} <el-tag v-if="d.week" size="small">第 {{ d.week }} 教学周</el-tag></div>
        <div class="mood-line">
          <span class="mood-label">今天心情：</span>
          <el-input v-model="moodInput" size="small" placeholder="一句话…" class="mood-input" @keyup.enter="saveMood" />
          <el-button size="small" type="primary" @click="saveMood">记下</el-button>
          <span v-if="d.mood?.content" class="mood-saved">已记：{{ d.mood.content }}</span>
        </div>
      </div>
      <el-button size="small" @click="cardsOpen = true">⚙ 首页板块</el-button>
    </div>

    <el-row class="home-grid">
      <!-- 今日课程 -->
      <el-col v-if="cardOn('courses')" :xs="24" :sm="12" :md="8">
        <el-card shadow="never" class="h-card" @click="go('/timetable')">
          <template #header><span class="card-title"><el-icon><Calendar /></el-icon>今日课程</span><el-tag v-if="d.courses?.remainingToday" size="small" style="margin-left: 8px">还剩 {{ d.courses.remainingToday }} 节</el-tag></template>
          <div v-if="d.courses?.ongoing" class="next-course">
            ⏰ 正在上 {{ d.courses.ongoing.name }}（{{ d.courses.ongoing.start_time }}-{{ d.courses.ongoing.end_time }}）
            <el-tag size="small" type="danger">还剩 {{ countdownText(d.courses.ongoing.minutesLeft) }} 分钟</el-tag>
          </div>
          <div v-else-if="d.courses?.next" class="next-course">
            ⏰ 下一节 {{ d.courses.next.name }}（{{ d.courses.next.start_time }}）
            <el-tag size="small" type="danger" v-if="d.courses.next.minutesLeft > 0">还有 {{ countdownText(d.courses.next.minutesLeft) }}</el-tag>
            <el-tag size="small" type="warning" v-else>进行中</el-tag>
          </div>
          <div v-else-if="d.courses?.tomorrow" class="next-course">
            📅 明天 {{ d.courses.tomorrow.start_time }}-{{ d.courses.tomorrow.end_time }} {{ d.courses.tomorrow.name }}
          </div>
          <div v-for="c in d.courses?.list || []" :key="c._key || c.id" class="course-line" :style="{ borderLeft: `3px solid ${c.color}` }">
            {{ c.start_time }}-{{ c.end_time }} {{ c.name }} · {{ c.classroom || '待定' }}
          </div>
          <div v-if="!d.courses?.list?.length" class="empty-line">今天没有课 🎉</div>
        </el-card>
      </el-col>

      <!-- 今日待办 -->
      <el-col v-if="cardOn('todos')" :xs="24" :sm="12" :md="8">
        <el-card shadow="never" class="h-card" @click="go('/todo')">
          <template #header><span class="card-title"><el-icon><List /></el-icon>今日待办</span></template>
          <div v-for="t in d.todos || []" :key="t.id" class="todo-line">
            <el-checkbox v-model="t._done" @click.stop="finishTodo(t)" />
            <span class="flex-1">{{ t.title }}</span>
            <el-tag :type="t.level === 'red' ? 'danger' : 'warning'" size="small">{{ t.text }}</el-tag>
          </div>
          <div v-if="!d.todos?.length" class="empty-line">没有紧急待办，轻松的一天</div>
        </el-card>
      </el-col>

      <!-- 钱包 -->
      <el-col v-if="cardOn('wallet')" :xs="24" :sm="12" :md="8">
        <el-card shadow="never" class="h-card" :class="d.wallet?.level" @click="go('/finance')">
          <template #header><span class="card-title"><el-icon><Wallet /></el-icon>生活费</span></template>
          <div class="wallet-num" v-if="d.wallet?.limit">
            剩 <b :class="{ red: d.wallet?.level === 'red' }">¥{{ d.wallet.remaining }}</b> / {{ d.wallet.limit }}
          </div>
          <div class="wallet-num" v-else>
            未设预算 <span class="sub-line">本月已花 ¥{{ d.wallet?.spent ?? 0 }}</span>
          </div>
          <el-progress :percentage="walletPct" :color="levelColor(d.wallet?.level)" :stroke-width="12" />
          <div class="sub-line" v-if="d.walletTopCategories?.length">大头：{{ d.walletTopCategories.map(c => `${c.category} ¥${c.amount}`).join(' · ') }}</div>
          <el-tag v-if="d.wallet?.level === 'red'" type="danger" size="small">⚠ 快花超了！</el-tag>
        </el-card>
      </el-col>

      <!-- 今日训练 -->
      <el-col v-if="cardOn('fitness')" :xs="24" :sm="12" :md="8">
        <el-card shadow="never" class="h-card" @click="go('/fitness')">
          <template #header><span class="card-title"><el-icon><Basketball /></el-icon>今日训练</span></template>
          <div class="big-part" :class="{ rest: d.training?.part === 'rest' }">{{ d.training?.partName || '...' }}</div>
          <div class="sub-line" v-if="d.training?.part !== 'rest'">去记录组次重量 →</div>
          <div class="sub-line" v-else>休息日，好好恢复 💤</div>
        </el-card>
      </el-col>

      <!-- 饮食 -->
      <el-col v-if="cardOn('diet')" :xs="24" :sm="12" :md="8">
        <el-card shadow="never" class="h-card" @click="go('/diet')">
          <template #header><span class="card-title"><el-icon><Apple /></el-icon>今日饮食</span></template>
          <div class="diet-ring">
            <el-progress type="circle" :percentage="dietPct" :width="90" :stroke-width="10" :color="dietColor">
              <template #default>
                <div class="ring-mini">{{ d.diet?.calories ?? 0 }}</div>
                <div class="ring-sub">/ {{ d.diet?.targetCalories ?? 0 }} kcal</div>
              </template>
            </el-progress>
            <div class="protein-line">
              蛋白质 {{ d.diet?.protein ?? 0 }} / {{ d.diet?.targetProtein ?? 0 }} g
              <el-progress :percentage="proPct" :stroke-width="8" color="#409EFF" :show-text="false" />
            </div>
          </div>
        </el-card>
      </el-col>

      <!-- 习惯 -->
      <el-col v-if="cardOn('habits')" :xs="24" :sm="12" :md="8">
        <el-card shadow="never" class="h-card" @click="go('/todo')">
          <template #header><span class="card-title"><el-icon><AlarmClock /></el-icon>今日习惯</span></template>
          <div class="habit-line" v-for="h in d.habits || []" :key="h.id" @click.stop="toggleHabit(h)">
            <span class="habit-name">{{ h.name }}</span>
            <span class="habit-dot" :class="{ on: h.checked }">{{ h.checked ? '✓ 已打卡' : '未打卡' }}</span>
          </div>
          <div v-if="!d.habits?.length" class="empty-line">还没设置习惯</div>
        </el-card>
      </el-col>

      <!-- 家人 -->
      <el-col v-if="cardOn('mom')" :xs="24" :sm="12" :md="8">
        <el-card shadow="never" class="h-card" @click="go('/family/' + encodeURIComponent(d.mom?.family?.length ? d.mom.family[0].member : (d.mom?.member || '妈妈')))">
          <template #header><span class="card-title"><el-icon><User /></el-icon>家人今天</span></template>
          <div v-if="(d.mom?.family?.length || 0) > 1" class="family-multi">
            <div v-for="f in d.mom.family" :key="f.member" class="family-line">
              <span class="family-name">{{ f.member }}</span>
              <span class="family-status">{{ f.peace ? '✅ 已报平安' : '⏳ 未报平安' }} · {{ f.medStatus === 'done' ? '💊 药已吃' : f.medStatus === 'partial' ? '💊 药未齐' : '💊 未到吃药时间' }}</span>
            </div>
          </div>
          <template v-else>
            <div class="mom-light"><span class="lamp" :class="medDone === 'done' ? 'on' : medDone === 'partial' ? 'partial' : ''">药</span> {{ medDone === 'done' ? '药都吃了' : medDone === 'partial' ? '部分药还没吃' : '还没到吃药时间' }}</div>
            <div class="mom-light"><span class="lamp" :class="d.mom?.metricsRecorded ? 'on' : ''">健</span> {{ d.mom?.metricsRecorded ? '血压已记录' : '血压还没录' }}</div>
            <div class="mom-light"><span class="lamp" :class="d.mom?.peace ? 'on' : ''">安</span> {{ d.mom?.peace ? '已报平安 ❤' : '还没报平安' }}</div>
          </template>
        </el-card>
      </el-col>

      <!-- 番茄钟 -->
      <el-col v-if="cardOn('pomo')" :xs="24" :sm="12" :md="8">
        <el-card shadow="never" class="h-card" @click="go('/todo')">
          <template #header><span class="card-title"><el-icon><Timer /></el-icon>专注</span></template>
          <div class="big-part">今日 {{ d.pomodoro?.count ?? 0 }} 段 · {{ d.pomodoro?.minutes ?? 0 }} 分钟</div>
          <div class="sub-line">去开一个番茄钟 →</div>
        </el-card>
      </el-col>

      <!-- 游戏时间 -->
      <el-col v-if="cardOn('game')" :xs="24" :sm="12" :md="8">
        <el-card shadow="never" class="h-card" :class="{ red: d.game?.over }" @click="go('/game')">
          <template #header><span class="card-title"><el-icon><VideoPlay /></el-icon>游戏时间</span><el-tag v-if="d.game?.over" type="danger" size="small">已超时</el-tag></template>
          <div class="wallet-num">今天已玩 <b>{{ d.game?.played ?? 0 }}</b> / {{ d.game?.budget ?? 0 }} 分钟</div>
          <el-progress :percentage="gamePct" :color="d.game?.over ? '#F56C6C' : '#409EFF'" :stroke-width="12" />
          <div class="sub-line">自己管自己 😤</div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 首页板块设置 -->
    <el-dialog v-model="cardsOpen" title="首页板块设置" width="380px">
      <div v-for="c in cardList" :key="c.key" class="cards-row">
        <span class="cards-row-name"><el-icon><component :is="c.icon" /></el-icon>{{ c.name }}</span>
        <el-switch v-model="cardVisible[c.key]" @change="toggleCard" />
      </div>
      <div class="cards-tip">开关按下即保存并立即生效</div>
      <template #footer>
        <el-button type="primary" @click="cardsOpen = false">完成</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Calendar, List, Wallet, Basketball, Apple, AlarmClock, User, Timer, VideoPlay } from '@element-plus/icons-vue'
import { get, post, put } from '../api'
import { useSettingsStore } from '../stores/settings'

const router = useRouter()
const d = ref({})
const moodInput = ref('')

const walletPct = computed(() => (d.value.wallet?.limit ? Math.min(100, Math.round(d.value.wallet.spent / d.value.wallet.limit * 100)) : 0))
const dietPct = computed(() => (d.value.diet?.targetCalories ? Math.min(100, Math.round(d.value.diet.calories / d.value.diet.targetCalories * 100)) : 0))
const proPct = computed(() => (d.value.diet?.targetProtein ? Math.min(100, Math.round(d.value.diet.protein / d.value.diet.targetProtein * 100)) : 0))
const gamePct = computed(() => (d.value.game?.budget ? Math.min(100, Math.round(d.value.game.played / d.value.game.budget * 100)) : 0))
const dietColor = computed(() => (dietPct.value >= 100 ? '#F56C6C' : dietPct.value >= 85 ? '#E6A23C' : '#67C23A'))
const medDone = computed(() => d.value.mom?.medStatus || 'none')

function levelColor(level) {
  return { red: '#F56C6C', orange: '#E6A23C', normal: '#67C23A', none: '#909399' }[level] || '#909399'
}
function lampClass(state) {
  return state === 'done' || state === true || state === 'on' ? 'on' : state === 'partial' ? 'warn' : ''
}
function go(path) {
  router.push(path)
}

const st = useSettingsStore()
const cardList = [
  { key: 'courses', name: '今日课程', icon: Calendar },
  { key: 'todos', name: '今日待办', icon: List },
  { key: 'wallet', name: '生活费', icon: Wallet },
  { key: 'fitness', name: '今日训练', icon: Basketball },
  { key: 'diet', name: '今日饮食', icon: Apple },
  { key: 'habits', name: '今日习惯', icon: AlarmClock },
  { key: 'mom', name: '家人今天', icon: User },
  { key: 'pomo', name: '专注', icon: Timer },
  { key: 'game', name: '游戏时间', icon: VideoPlay }
]
const cardsOpen = ref(false)
const cardVisible = reactive({})

function loadHomeCards() {
  let map = {}
  try { map = JSON.parse(st.s.homeCards || '{}') } catch { map = {} }
  for (const c of cardList) cardVisible[c.key] = map[c.key] !== false
}
function cardOn(key) { return cardVisible[key] !== false }

function countdownText(m) {
  const h = Math.floor(m / 60)
  const mm = m % 60
  if (h >= 1) return mm ? `${h} 小时 ${mm} 分钟` : `${h} 小时`
  return `${m} 分钟`
}
function toggleCard() {
  const map = {}
  for (const c of cardList) map[c.key] = cardVisible[c.key] !== false
  st.save({ homeCards: JSON.stringify(map) })
}

async function load() {
  if (!st.loaded) await st.load()
  loadHomeCards()
  d.value = await get('/api/dashboard')
  moodInput.value = ''
}

async function saveMood() {
  if (!moodInput.value.trim()) return ElMessage.warning('写一句再记')
  await post('/api/dashboard/mood', { content: moodInput.value })
  ElMessage.success('已记下今天的心情')
  load()
}

async function finishTodo(t) {
  await put(`/api/todo/todos/${t.id}`, { done: true })
  ElMessage.success('完成！')
  load()
}

async function toggleHabit(h) {
  await post(`/api/todo/habits/${h.id}/check`, {})
  load()
}

onMounted(load)
</script>

<style scoped>
.home-top { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 14px; }
.cards-row-name { display: inline-flex; align-items: center; gap: 8px; }
.cards-row-name .el-icon { color: var(--brand-500); }
.card-title { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; color: var(--text-1); }
.card-title .el-icon { color: var(--brand-500); font-size: 16px; }
.cards-row { display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--el-border-color-lighter); }
.cards-tip { color: var(--el-text-color-secondary); font-size: 12px; margin-top: 10px; }
.home-date { font-size: 18px; font-weight: 700; margin-bottom: 8px; }
.mood-line { display: flex; align-items: center; gap: 8px; }
.mood-label { color: var(--el-text-color-secondary); }
.mood-saved { color: var(--el-color-success); font-size: 13px; margin-left: 8px; }
.mood-input { width: 260px; }
.home-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; align-items: stretch; }
.home-grid :deep(.el-col) { width: auto; max-width: none; flex-basis: auto; padding: 0; }
.h-card { cursor: pointer; min-height: 150px; height: 100%; }
.h-card:hover { border-color: var(--el-color-primary); }
.h-card.red { border-color: var(--el-color-danger); }
.next-course { background: var(--el-color-primary-light-9); border-radius: 6px; padding: 8px 10px; margin-bottom: 8px; font-weight: 600; }
.course-line { padding: 5px 8px; margin-bottom: 4px; font-size: 13px; background: var(--el-fill-color-light); border-radius: 4px; }
.todo-line { display: flex; align-items: center; gap: 8px; padding: 6px 0; border-bottom: 1px solid var(--el-border-color-lighter); }
.flex-1 { flex: 1; }
.wallet-num { font-size: 15px; margin-bottom: 10px; }
.wallet-num b { font-size: 24px; color: var(--el-color-success); }
.wallet-num b.red { color: var(--el-color-danger); }
.sub-line { color: var(--el-text-color-secondary); font-size: 12px; margin-top: 8px; }
.big-part { font-size: 22px; font-weight: 700; color: var(--el-color-primary); }
.big-part.rest { color: var(--el-text-color-secondary); }
.diet-ring { display: flex; align-items: center; gap: 16px; }
.ring-mini { font-size: 18px; font-weight: 700; }
.ring-sub { font-size: 11px; color: var(--el-text-color-secondary); }
.protein-line { font-size: 13px; width: 120px; }
.habit-line { display: flex; justify-content: space-between; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--el-border-color-lighter); }
.habit-name { font-weight: 600; }
.habit-dot { font-size: 12px; color: var(--el-text-color-secondary); }
.habit-dot.on { color: var(--el-color-success); font-weight: 600; }
.mom-light { display: flex; align-items: center; gap: 10px; padding: 7px 0; font-size: 14px; }
.lamp {
  width: 26px; height: 26px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
  background: var(--el-fill-color-darker); color: var(--el-text-color-secondary); font-size: 12px; flex-shrink: 0;
}
.lamp.on { background: var(--el-color-success); color: #fff; }
.lamp.warn { background: var(--el-color-warning); color: #fff; }
.empty-line { color: var(--el-text-color-secondary); font-size: 13px; padding: 8px 0; }

/* 移动端（<=768px）：顶部纵排、九宫格单列、心情行换行 */
@media (max-width: 768px) {
  .home-top { flex-direction: column; align-items: flex-start; gap: 8px; }
  .home-top > .el-button { align-self: flex-end; }
  .home-date { font-size: 16px; white-space: nowrap; }
  .mood-line { flex-wrap: wrap; }
  .mood-input { width: 100%; }
  .home-grid { grid-template-columns: 1fr; }
  .diet-ring { flex-direction: column; align-items: flex-start; }
  .protein-line { width: 100%; }
}
</style>