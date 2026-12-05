<template>
  <div class="home">
    <div class="overview">
      <div class="ov-main">
        <span class="ov-date">{{ d.date || '今天' }}</span>
        <el-tag v-if="d.week" size="small" effect="plain">第 {{ d.week }} 教学周</el-tag>
      </div>
      <div class="ov-sub">今天 {{ courseCount }} 节课、{{ todoCount }} 个待办</div>
      <div class="ov-actions">
        <el-button text :icon="Setting" @click="cardsOpen = true">首页板块</el-button>
      </div>
    </div>

    <div class="mood-bar">
      <span class="mood-label">今天心情</span>
      <el-input v-model="moodInput" class="mood-input" placeholder="一句话…" @keyup.enter="saveMood" />
      <el-button type="primary" @click="saveMood">记下</el-button>
      <span v-if="d.mood?.content" class="mood-saved">已记录 ✓</span>
    </div>

    <el-row class="home-grid">
      <el-col v-if="cardOn('courses')" :xs="24" :sm="12" :md="8">
        <el-card shadow="never" class="h-card card-hover" @click="go('/timetable')">
          <template #header>
            <span class="card-title"><el-icon><Calendar /></el-icon>今日课程</span>
            <el-tag v-if="d.courses?.remainingToday" size="small" effect="plain">还剩 {{ d.courses.remainingToday }} 节</el-tag>
          </template>
          <div v-if="d.courses?.ongoing" class="hi-line">
            <span class="hi-label on">正在上</span>
            <span class="hi-text">{{ d.courses.ongoing.name }}</span>
            <span class="hi-meta">还剩 {{ countdownText(d.courses.ongoing.minutesLeft) }}</span>
          </div>
          <div v-else-if="d.courses?.next" class="hi-line">
            <span class="hi-label">下一节</span>
            <span class="hi-text">{{ d.courses.next.name }} · {{ d.courses.next.start_time }}</span>
            <span class="hi-meta" v-if="d.courses.next.minutesLeft > 0">{{ countdownText(d.courses.next.minutesLeft) }}</span>
          </div>
          <div v-else-if="d.courses?.tomorrow" class="hi-line">
            <span class="hi-label">明天</span>
            <span class="hi-text">明天 {{ d.courses.tomorrow.start_time }}-{{ d.courses.tomorrow.end_time }} {{ d.courses.tomorrow.name }}</span>
          </div>
          <div v-for="c in d.courses?.list || []" :key="c._key || c.id" class="course-line" :style="{ borderLeftColor: c.color }">
            {{ c.start_time }}-{{ c.end_time }} {{ c.name }}<span class="muted"> · {{ c.classroom || '待定' }}</span>
          </div>
          <div v-if="!d.courses?.list?.length && !d.courses?.ongoing && !d.courses?.next" class="empty-line">今天没有课</div>
          <span class="card-more">查看 →</span>
        </el-card>
      </el-col>

      <el-col v-if="cardOn('todos')" :xs="24" :sm="12" :md="8">
        <el-card shadow="never" class="h-card card-hover" @click="go('/todo')">
          <template #header><span class="card-title"><el-icon><List /></el-icon>今日待办</span></template>
          <div v-for="t in d.todos || []" :key="t.id" class="todo-line">
            <el-checkbox v-model="t._done" @click.stop="finishTodo(t)" />
            <span class="flex-1">{{ t.title }}</span>
            <el-tag :type="t.level === 'red' ? 'danger' : 'warning'" size="small" effect="plain">{{ t.text }}</el-tag>
          </div>
          <div v-if="!d.todos?.length" class="empty-line">没有紧急待办，轻松的一天</div>
          <span class="card-more">查看 →</span>
        </el-card>
      </el-col>

      <el-col v-if="cardOn('wallet')" :xs="24" :sm="12" :md="8">
        <el-card shadow="never" class="h-card card-hover" :class="d.wallet?.level" @click="go('/finance')">
          <template #header><span class="card-title"><el-icon><Wallet /></el-icon>生活费</span></template>
          <div class="big-stat">
            <span class="big-num">{{ d.wallet?.limit ? d.wallet.remaining : (d.wallet?.spent ?? 0) }}</span>
            <span class="unit">元{{ d.wallet?.limit ? ` / ${d.wallet.limit}` : ' 已花' }}</span>
          </div>
          <div class="stat-cap">{{ d.wallet?.limit ? '本月剩余' : '未设预算' }}</div>
          <el-progress :percentage="walletPct" :color="levelColor(d.wallet?.level)" :stroke-width="6" :show-text="false" />
          <div class="sub-line" v-if="d.walletTopCategories?.length">大头：{{ d.walletTopCategories.map(c => `${c.category} ${c.amount}`).join(' · ') }}</div>
          <el-tag v-if="d.wallet?.level === 'red'" type="danger" size="small" effect="plain">快花超了</el-tag>
          <span class="card-more">查看 →</span>
        </el-card>
      </el-col>

      <el-col v-if="cardOn('fitness')" :xs="24" :sm="12" :md="8">
        <el-card shadow="never" class="h-card card-hover" @click="go('/fitness')">
          <template #header><span class="card-title"><el-icon><Basketball /></el-icon>今日训练</span></template>
          <div class="big-text" :class="{ rest: d.training?.part === 'rest' }">{{ d.training?.partName || '...' }}</div>
          <div class="sub-line">{{ d.training?.part === 'rest' ? '休息日，好好恢复' : '去记录组次重量 →' }}</div>
          <span class="card-more">查看 →</span>
        </el-card>
      </el-col>

      <el-col v-if="cardOn('diet')" :xs="24" :sm="12" :md="8">
        <el-card shadow="never" class="h-card card-hover" @click="go('/diet')">
          <template #header><span class="card-title"><el-icon><Apple /></el-icon>今日饮食</span></template>
          <div class="diet-ring">
            <el-progress type="circle" :percentage="dietPct" :width="76" :stroke-width="8" :color="dietColor">
              <template #default>
                <div class="ring-mini">{{ d.diet?.calories ?? 0 }}</div>
                <div class="ring-sub">/ {{ d.diet?.targetCalories ?? 0 }} kcal</div>
              </template>
            </el-progress>
            <div class="protein-line">
              <div class="protein-head">蛋白质 {{ d.diet?.protein ?? 0 }} / {{ d.diet?.targetProtein ?? 0 }} g</div>
              <el-progress :percentage="proPct" :stroke-width="6" color="var(--brand-500)" :show-text="false" />
            </div>
          </div>
          <span class="card-more">查看 →</span>
        </el-card>
      </el-col>

      <el-col v-if="cardOn('habits')" :xs="24" :sm="12" :md="8">
        <el-card shadow="never" class="h-card card-hover" @click="go('/habits')">
          <template #header><span class="card-title"><el-icon><AlarmClock /></el-icon>今日习惯</span></template>
          <div class="habit-line" v-for="h in d.habits || []" :key="h.id" @click.stop="toggleHabit(h)">
            <span class="habit-name">{{ h.name }}</span>
            <span class="habit-dot" :class="{ on: h.checked }">{{ h.checked ? '✓ 已打卡' : '未打卡' }}</span>
          </div>
          <div v-if="!d.habits?.length" class="empty-line">还没设置习惯</div>
          <span class="card-more">查看 →</span>
        </el-card>
      </el-col>

      <el-col v-if="cardOn('mom')" :xs="24" :sm="12" :md="8">
        <el-card shadow="never" class="h-card card-hover" @click="go('/family/' + encodeURIComponent(d.mom?.family?.length ? d.mom.family[0].member : (d.mom?.member || '妈妈')))">
          <template #header><span class="card-title"><el-icon><User /></el-icon>家人今天</span></template>
          <div v-if="(d.mom?.family?.length || 0) > 1" class="family-multi">
            <div v-for="f in d.mom.family" :key="f.member" class="family-line">
              <span class="family-name">{{ f.member }}</span>
              <span class="family-status">{{ f.peace ? '已报平安' : '未报平安' }} · {{ f.medStatus === 'done' ? '药已吃' : f.medStatus === 'partial' ? '药未齐' : '未到吃药时间' }}</span>
            </div>
          </div>
          <template v-else>
            <div class="mom-light"><span class="lamp" :class="medDone === 'done' ? 'on' : medDone === 'partial' ? 'partial' : ''">药</span> {{ medDone === 'done' ? '药都吃了' : medDone === 'partial' ? '部分药还没吃' : '还没到吃药时间' }}</div>
            <div class="mom-light"><span class="lamp" :class="d.mom?.metricsRecorded ? 'on' : ''">健</span> {{ d.mom?.metricsRecorded ? '血压已记录' : '血压还没录' }}</div>
            <div class="mom-light"><span class="lamp" :class="d.mom?.peace ? 'on' : ''">安</span> {{ d.mom?.peace ? '已报平安' : '还没报平安' }}</div>
          </template>
          <span class="card-more">查看 →</span>
        </el-card>
      </el-col>

      <el-col v-if="cardOn('pomo')" :xs="24" :sm="12" :md="8">
        <el-card shadow="never" class="h-card card-hover" @click="go('/focus')">
          <template #header><span class="card-title"><el-icon><Timer /></el-icon>专注</span></template>
          <div class="big-stat">
            <span class="big-num">{{ d.pomodoro?.count ?? 0 }}</span>
            <span class="unit">段</span>
          </div>
          <div class="stat-cap">今日累计 {{ d.pomodoro?.minutes ?? 0 }} 分钟</div>
          <span class="card-more">查看 →</span>
        </el-card>
      </el-col>

      <el-col v-if="cardOn('game')" :xs="24" :sm="12" :md="8">
        <el-card shadow="never" class="h-card card-hover" :class="{ red: d.game?.over }" @click="go('/game')">
          <template #header>
            <span class="card-title"><el-icon><VideoPlay /></el-icon>游戏时间</span>
            <el-tag v-if="d.game?.over" type="danger" size="small" effect="plain">已超时</el-tag>
          </template>
          <div class="big-stat">
            <span class="big-num" :class="{ danger: d.game?.over }">{{ d.game?.played ?? 0 }}</span>
            <span class="unit">/ {{ d.game?.budget ?? 0 }} 分钟</span>
          </div>
          <div class="stat-cap">自己管自己</div>
          <el-progress :percentage="gamePct" :color="d.game?.over ? 'var(--danger-500)' : 'var(--brand-500)'" :stroke-width="6" :show-text="false" />
          <span class="card-more">查看 →</span>
        </el-card>
      </el-col>
    </el-row>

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
import { Calendar, List, Wallet, Basketball, Apple, AlarmClock, User, Timer, VideoPlay, Setting } from '@element-plus/icons-vue'
import { get, post, put } from '../api'
import { useSettingsStore } from '../stores/settings'

const router = useRouter()
const d = ref({})
const moodInput = ref('')

const courseCount = computed(() => d.value.courses?.list?.length || 0)
const todoCount = computed(() => d.value.todos?.length || 0)

const walletPct = computed(() => (d.value.wallet?.limit ? Math.min(100, Math.round(d.value.wallet.spent / d.value.wallet.limit * 100)) : 0))
const dietPct = computed(() => (d.value.diet?.targetCalories ? Math.min(100, Math.round(d.value.diet.calories / d.value.diet.targetCalories * 100)) : 0))
const proPct = computed(() => (d.value.diet?.targetProtein ? Math.min(100, Math.round(d.value.diet.protein / d.value.diet.targetProtein * 100)) : 0))
const gamePct = computed(() => (d.value.game?.budget ? Math.min(100, Math.round(d.value.game.played / d.value.game.budget * 100)) : 0))
const dietColor = computed(() => (dietPct.value >= 100 ? 'var(--danger-500)' : dietPct.value >= 85 ? 'var(--warn-500)' : 'var(--ok-500)'))
const medDone = computed(() => d.value.mom?.medStatus || 'none')

function levelColor(level) {
  return { red: 'var(--danger-500)', orange: 'var(--warn-500)', normal: 'var(--ok-500)', none: 'var(--info-500)' }[level] || 'var(--info-500)'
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
.home { max-width: 1280px; }

.overview {
  display: flex;
  align-items: center;
  gap: var(--s-3);
  flex-wrap: wrap;
  padding-bottom: var(--s-4);
  margin-bottom: var(--s-4);
  border-bottom: 1px solid var(--border);
}
.ov-main { display: flex; align-items: center; gap: var(--s-2); }
.ov-date { font-size: 20px; font-weight: 600; color: var(--text-1); }
.ov-sub { font-size: 13px; color: var(--text-3); }
.ov-actions { margin-left: auto; }

.mood-bar {
  display: flex;
  align-items: center;
  gap: var(--s-2);
  flex-wrap: wrap;
  margin-bottom: var(--s-4);
}
.mood-label { font-size: 13px; color: var(--text-2); flex-shrink: 0; }
.mood-input { max-width: 360px; }
.mood-bar :deep(.el-input__wrapper) { min-height: 44px; border-radius: var(--r-sm); }
.mood-bar :deep(.el-button) { min-height: 44px; }
.mood-saved { font-size: 13px; color: var(--ok-500); }

.home-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; align-items: stretch; }
.home-grid :deep(.el-col) { width: auto; max-width: none; flex-basis: auto; padding: 0; }

.h-card {
  position: relative;
  cursor: pointer;
  height: 160px;
  display: flex;
  flex-direction: column;
  border-radius: var(--r-md);
  border: 1px solid var(--border);
  box-shadow: var(--sh-card);
  background: var(--bg-card);
  overflow: hidden;
}
.h-card :deep(.el-card__header) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-2);
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.h-card :deep(.el-card__body) {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  padding: 12px 16px;
}
.h-card:hover { border-color: var(--brand-300); }
.h-card.red { border-color: var(--danger-500); }

.card-title { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; color: var(--text-1); font-size: 14px; }
.card-title .el-icon { color: var(--brand-500); font-size: 16px; }

.card-more {
  position: absolute;
  right: 16px;
  bottom: 10px;
  font-size: 12px;
  color: var(--brand-600);
  background: var(--bg-card);
  padding-left: 8px;
  opacity: 0;
  transition: opacity .18s;
}
.h-card:hover .card-more { opacity: 1; }

.big-stat { display: flex; align-items: baseline; gap: 6px; }
.big-num { font-size: 28px; font-weight: 700; line-height: 1.1; color: var(--text-1); font-variant-numeric: tabular-nums; }
.big-num.danger { color: var(--danger-500); }
.unit { font-size: 12px; color: var(--text-3); }
.stat-cap { font-size: 12px; color: var(--text-3); margin: 4px 0 10px; }
.big-text { font-size: 22px; font-weight: 700; color: var(--brand-600); }
.big-text.rest { color: var(--text-3); }

.hi-line { display: flex; align-items: center; gap: 8px; padding: 7px 10px; margin-bottom: 8px; border-radius: var(--r-sm); background: var(--brand-50); font-size: 13px; }
.hi-label { font-size: 12px; color: var(--brand-600); font-weight: 600; flex-shrink: 0; }
.hi-label.on { color: var(--ok-500); }
.hi-text { color: var(--text-1); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hi-meta { margin-left: auto; font-size: 12px; color: var(--text-3); flex-shrink: 0; }

.course-line { padding: 4px 8px; margin-bottom: 4px; font-size: 13px; background: var(--bg-subtle); border-radius: 4px; border-left: 3px solid var(--brand-500); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.todo-line { display: flex; align-items: center; gap: 8px; padding: 5px 0; border-bottom: 1px solid var(--border); font-size: 13px; }
.flex-1 { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sub-line { color: var(--text-3); font-size: 12px; margin-top: 8px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.diet-ring { display: flex; align-items: center; gap: 16px; }
.ring-mini { font-size: 18px; font-weight: 700; color: var(--text-1); }
.ring-sub { font-size: 10px; color: var(--text-3); }
.protein-line { flex: 1; min-width: 0; }
.protein-head { font-size: 12px; color: var(--text-2); margin-bottom: 8px; }

.habit-line { display: flex; justify-content: space-between; align-items: center; padding: 6px 0; border-bottom: 1px solid var(--border); font-size: 13px; }
.habit-name { font-weight: 600; color: var(--text-1); }
.habit-dot { font-size: 12px; color: var(--text-3); }
.habit-dot.on { color: var(--ok-500); font-weight: 600; }

.mom-light { display: flex; align-items: center; gap: 10px; padding: 5px 0; font-size: 13px; color: var(--text-2); }
.lamp {
  width: 24px; height: 24px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
  background: var(--bg-subtle); color: var(--text-3); font-size: 11px; flex-shrink: 0;
}
.lamp.on { background: var(--ok-500); color: #fff; }
.lamp.partial { background: var(--warn-500); color: #fff; }
.family-line { display: flex; justify-content: space-between; gap: 8px; padding: 6px 0; border-bottom: 1px solid var(--border); font-size: 13px; }
.family-name { font-weight: 600; color: var(--text-1); }
.family-status { color: var(--text-3); font-size: 12px; }

.empty-line { color: var(--text-3); font-size: 13px; padding: 8px 0; }

.cards-row { display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--border); }
.cards-row-name { display: inline-flex; align-items: center; gap: 8px; }
.cards-row-name .el-icon { color: var(--brand-500); }
.cards-tip { color: var(--text-3); font-size: 12px; margin-top: 10px; }

@media (max-width: 767px) {
  .overview { gap: var(--s-2); }
  .ov-date { font-size: 17px; }
  .ov-actions { margin-left: 0; }
  .mood-input { max-width: none; flex: 1 1 160px; }
  .home-grid { grid-template-columns: 1fr; }
  .diet-ring { flex-direction: row; }
}
</style>