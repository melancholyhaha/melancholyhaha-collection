<template>
  <div class="home">
    <!-- 概览条：不是卡片，一行读完今天 -->
    <div class="overview">
      <div class="overview__main">
        <h1 class="overview__date">
          {{ d.date || '今天' }}
          <span v-if="d.week" class="overview__week">第 {{ d.week }} 教学周</span>
        </h1>
        <p class="overview__sub">{{ overviewText }}</p>
      </div>

      <div class="overview__mood">
        <span class="overview__mood-label">今天心情</span>
        <el-input
          v-model="moodInput"
          size="default"
          placeholder="一句话…"
          class="overview__mood-input"
          @keyup.enter="saveMood"
        />
        <el-button type="primary" @click="saveMood">记下</el-button>
        <span v-if="d.mood?.content" class="overview__mood-saved">
          <el-icon><CircleCheck /></el-icon> 已记录
        </span>
      </div>

      <el-button class="overview__settings" :icon="Setting" text @click="cardsOpen = true">板块</el-button>
    </div>

    <el-row :gutter="16" class="home-grid">
      <!-- 今日课程 -->
      <el-col v-if="cardOn('courses')" :xs="24" :sm="12" :md="8">
        <div class="card card-hover home-card" @click="go('/timetable')">
          <div class="card-title">
            <span class="home-card__head"><el-icon><Calendar /></el-icon> 今日课程</span>
            <span v-if="d.courses?.remainingToday" class="pill pill--brand">还剩 {{ d.courses.remainingToday }} 节</span>
          </div>

          <div class="home-card__body">
            <div v-if="d.courses?.ongoing" class="highlight-line">
              正在上 <b>{{ d.courses.ongoing.name }}</b>
              <span class="muted">{{ d.courses.ongoing.start_time }}–{{ d.courses.ongoing.end_time }}</span>
              <span class="pill pill--danger">剩 {{ countdownText(d.courses.ongoing.minutesLeft) }}</span>
            </div>
            <div v-else-if="d.courses?.next" class="highlight-line">
              下一节 <b>{{ d.courses.next.name }}</b>
              <span class="muted">{{ d.courses.next.start_time }}</span>
              <span v-if="d.courses.next.minutesLeft > 0" class="pill pill--warn">{{ countdownText(d.courses.next.minutesLeft) }}</span>
            </div>
            <div v-else-if="d.courses?.tomorrow" class="highlight-line">
              明天 <b>{{ d.courses.tomorrow.name }}</b>
              <span class="muted">{{ d.courses.tomorrow.start_time }}–{{ d.courses.tomorrow.end_time }}</span>
            </div>

            <div v-for="c in (d.courses?.list || []).slice(0, 3)" :key="c._key || c.id" class="course-line">
              <span class="course-line__time">{{ c.start_time }}</span>
              <span class="flex-1 truncate">{{ c.name }}</span>
              <span class="muted truncate">{{ c.classroom || '待定' }}</span>
            </div>
            <p v-if="!d.courses?.list?.length" class="muted">今天没有课</p>
          </div>

          <div class="home-card__more">查看课表 →</div>
        </div>
      </el-col>

      <!-- 今日待办 -->
      <el-col v-if="cardOn('todos')" :xs="24" :sm="12" :md="8">
        <div class="card card-hover home-card" @click="go('/todo')">
          <div class="card-title">
            <span class="home-card__head"><el-icon><List /></el-icon> 今日待办</span>
            <span v-if="d.todos?.length" class="pill">{{ d.todos.length }} 项</span>
          </div>
          <div class="home-card__body">
            <div v-for="t in (d.todos || []).slice(0, 4)" :key="t.id" class="todo-line" @click.stop>
              <el-checkbox v-model="t._done" @click.stop="finishTodo(t)" />
              <span class="flex-1 truncate">{{ t.title }}</span>
              <span class="pill" :class="t.level === 'red' ? 'pill--danger' : 'pill--warn'">{{ t.text }}</span>
            </div>
            <p v-if="!d.todos?.length" class="muted">没有紧急待办，轻松的一天</p>
          </div>
          <div class="home-card__more">查看待办 →</div>
        </div>
      </el-col>

      <!-- 生活费 -->
      <el-col v-if="cardOn('wallet')" :xs="24" :sm="12" :md="8">
        <div class="card card-hover home-card" @click="go('/finance')">
          <div class="card-title">
            <span class="home-card__head"><el-icon><Wallet /></el-icon> 生活费</span>
            <el-tag v-if="d.wallet?.level === 'red'" type="danger" size="small" effect="light">快花超了</el-tag>
          </div>
          <div class="home-card__body">
            <template v-if="d.wallet?.limit">
              <div class="stat-num">
                {{ d.wallet.remaining }}<span class="unit">元可用</span>
              </div>
              <p class="muted">本月已花 {{ d.wallet.spent }} / 预算 {{ d.wallet.limit }}</p>
              <el-progress :percentage="walletPct" :color="levelColor(d.wallet?.level)" :stroke-width="6" :show-text="false" />
            </template>
            <template v-else>
              <div class="stat-num">{{ d.wallet?.spent ?? 0 }}<span class="unit">元已花</span></div>
              <p class="muted">还没设置本月预算</p>
            </template>
            <p v-if="d.walletTopCategories?.length" class="muted truncate">
              大头：{{ d.walletTopCategories.map(c => `${c.category} ${c.amount}`).join(' · ') }}
            </p>
          </div>
          <div class="home-card__more">查看财务 →</div>
        </div>
      </el-col>

      <!-- 今日训练 -->
      <el-col v-if="cardOn('fitness')" :xs="24" :sm="12" :md="8">
        <div class="card card-hover home-card" @click="go('/fitness')">
          <div class="card-title">
            <span class="home-card__head"><el-icon><Basketball /></el-icon> 今日训练</span>
            <span v-if="d.training?.part === 'rest'" class="pill">休息日</span>
          </div>
          <div class="home-card__body">
            <div class="part-name" :class="{ rest: d.training?.part === 'rest' }">{{ d.training?.partName || '—' }}</div>
            <p class="muted">{{ d.training?.part === 'rest' ? '好好恢复，明天继续' : '去记录今天的组次重量' }}</p>
          </div>
          <div class="home-card__more">查看训练 →</div>
        </div>
      </el-col>

      <!-- 今日饮食 -->
      <el-col v-if="cardOn('diet')" :xs="24" :sm="12" :md="8">
        <div class="card card-hover home-card" @click="go('/diet')">
          <div class="card-title">
            <span class="home-card__head"><el-icon><Food /></el-icon> 今日饮食</span>
            <span class="pill" :class="dietPct >= 100 ? 'pill--danger' : dietPct >= 85 ? 'pill--warn' : 'pill--ok'">{{ dietPct }}%</span>
          </div>
          <div class="home-card__body">
            <div class="diet-row">
              <div>
                <div class="stat-num">{{ d.diet?.calories ?? 0 }}<span class="unit">kcal</span></div>
                <p class="muted">目标 {{ d.diet?.targetCalories ?? 0 }} kcal</p>
              </div>
              <div class="diet-protein">
                <p class="muted">蛋白质</p>
                <p class="diet-protein__num">{{ d.diet?.protein ?? 0 }} <span class="muted">/ {{ d.diet?.targetProtein ?? 0 }} g</span></p>
                <el-progress :percentage="proPct" :stroke-width="4" :show-text="false" :color="'var(--brand-500)'" />
              </div>
            </div>
          </div>
          <div class="home-card__more">查看饮食 →</div>
        </div>
      </el-col>

      <!-- 今日习惯 -->
      <el-col v-if="cardOn('habits')" :xs="24" :sm="12" :md="8">
        <div class="card card-hover home-card" @click="go('/habits')">
          <div class="card-title">
            <span class="home-card__head"><el-icon><CircleCheck /></el-icon> 今日习惯</span>
            <span class="pill">{{ habitDoneCount }} / {{ d.habits?.length || 0 }}</span>
          </div>
          <div class="home-card__body">
            <div v-for="h in (d.habits || []).slice(0, 3)" :key="h.id" class="habit-line" @click.stop="toggleHabit(h)">
              <span class="flex-1 truncate">{{ h.name }}</span>
              <span class="habit-state" :class="{ on: h.checked }">{{ h.checked ? '已打卡' : '未打卡' }}</span>
            </div>
            <p v-if="!d.habits?.length" class="muted">还没设置习惯</p>
          </div>
          <div class="home-card__more">查看习惯 →</div>
        </div>
      </el-col>

      <!-- 家人 -->
      <el-col v-if="cardOn('mom')" :xs="24" :sm="12" :md="8">
        <div class="card card-hover home-card" @click="go('/family/' + encodeURIComponent(d.mom?.family?.length ? d.mom.family[0].member : (d.mom?.member || '妈妈')))">
          <div class="card-title">
            <span class="home-card__head"><el-icon><UserFilled /></el-icon> 家人今天</span>
          </div>
          <div class="home-card__body">
            <div v-if="(d.mom?.family?.length || 0) > 1" class="stack" style="gap: 6px">
              <div v-for="f in d.mom.family" :key="f.member" class="row-between family-line">
                <span class="truncate">{{ f.member }}</span>
                <span class="muted">{{ f.peace ? '已报平安' : '未报平安' }}</span>
              </div>
            </div>
            <template v-else>
              <div class="mom-line">
                <span class="lamp" :class="medDone === 'done' ? 'on' : medDone === 'partial' ? 'warn' : ''">药</span>
                {{ medDone === 'done' ? '药都吃了' : medDone === 'partial' ? '部分药还没吃' : '还没到吃药时间' }}
              </div>
              <div class="mom-line">
                <span class="lamp" :class="d.mom?.metricsRecorded ? 'on' : ''">健</span>
                {{ d.mom?.metricsRecorded ? '血压已记录' : '血压还没录' }}
              </div>
              <div class="mom-line">
                <span class="lamp" :class="d.mom?.peace ? 'on' : ''">安</span>
                {{ d.mom?.peace ? '已报平安' : '还没报平安' }}
              </div>
            </template>
          </div>
          <div class="home-card__more">查看家人 →</div>
        </div>
      </el-col>

      <!-- 番茄钟 -->
      <el-col v-if="cardOn('pomo')" :xs="24" :sm="12" :md="8">
        <div class="card card-hover home-card" @click="go('/focus')">
          <div class="card-title">
            <span class="home-card__head"><el-icon><Timer /></el-icon> 专注</span>
          </div>
          <div class="home-card__body">
            <div class="stat-num">{{ d.pomodoro?.count ?? 0 }}<span class="unit">段</span></div>
            <p class="muted">今天累计 {{ d.pomodoro?.minutes ?? 0 }} 分钟</p>
          </div>
          <div class="home-card__more">开始专注 →</div>
        </div>
      </el-col>

      <!-- 游戏时间 -->
      <el-col v-if="cardOn('game')" :xs="24" :sm="12" :md="8">
        <div class="card card-hover home-card" @click="go('/game')">
          <div class="card-title">
            <span class="home-card__head"><el-icon><VideoPlay /></el-icon> 游戏时间</span>
            <el-tag v-if="d.game?.over" type="danger" size="small" effect="light">已超时</el-tag>
          </div>
          <div class="home-card__body">
            <div class="stat-num">{{ d.game?.played ?? 0 }}<span class="unit">分钟</span></div>
            <p class="muted">今日预算 {{ d.game?.budget ?? 0 }} 分钟</p>
            <el-progress :percentage="gamePct" :color="d.game?.over ? 'var(--danger-500)' : 'var(--brand-500)'" :stroke-width="6" :show-text="false" />
          </div>
          <div class="home-card__more">查看记录 →</div>
        </div>
      </el-col>
    </el-row>

    <!-- 首页板块设置 -->
    <el-dialog v-model="cardsOpen" title="首页板块" width="380px">
      <div v-for="c in cardList" :key="c.key" class="cards-row">
        <span>{{ c.name }}</span>
        <el-switch v-model="cardVisible[c.key]" @change="toggleCard" />
      </div>
      <p class="muted" style="margin-top: 12px">开关按下即保存并立即生效</p>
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
import {
  Calendar, List, Wallet, Basketball, Food, CircleCheck,
  UserFilled, Timer, VideoPlay, Setting
} from '@element-plus/icons-vue'
import { get, post, put } from '../api'
import { useSettingsStore } from '../stores/settings'

const router = useRouter()
const d = ref({})
const moodInput = ref('')

const walletPct = computed(() => (d.value.wallet?.limit ? Math.min(100, Math.round(d.value.wallet.spent / d.value.wallet.limit * 100)) : 0))
const dietPct = computed(() => (d.value.diet?.targetCalories ? Math.min(100, Math.round(d.value.diet.calories / d.value.diet.targetCalories * 100)) : 0))
const proPct = computed(() => (d.value.diet?.targetProtein ? Math.min(100, Math.round(d.value.diet.protein / d.value.diet.targetProtein * 100)) : 0))
const gamePct = computed(() => (d.value.game?.budget ? Math.min(100, Math.round(d.value.game.played / d.value.game.budget * 100)) : 0))
const medDone = computed(() => d.value.mom?.medStatus || 'none')
const habitDoneCount = computed(() => (d.value.habits || []).filter(h => h.checked).length)

const overviewText = computed(() => {
  const parts = []
  const n = d.value.courses?.list?.length || 0
  if (n) parts.push(`今天 ${n} 节课`)
  else if (d.value.courses) parts.push('今天没课')
  const t = d.value.todos?.length || 0
  if (t) parts.push(`${t} 个待办`)
  const h = (d.value.habits || []).filter(x => x.checked).length
  if (h) parts.push(`${h} 个习惯已打卡`)
  return parts.length ? parts.join(' · ') : '今天还没有安排，慢慢来'
})

function levelColor(level) {
  return {
    red: 'var(--danger-500)',
    orange: 'var(--warn-500)',
    normal: 'var(--ok-500)',
    none: 'var(--text-3)'
  }[level] || 'var(--text-3)'
}
function go(path) {
  router.push(path)
}

const st = useSettingsStore()
const cardList = [
  { key: 'courses', name: '今日课程' },
  { key: 'todos', name: '今日待办' },
  { key: 'wallet', name: '生活费' },
  { key: 'fitness', name: '今日训练' },
  { key: 'diet', name: '今日饮食' },
  { key: 'habits', name: '今日习惯' },
  { key: 'mom', name: '家人今天' },
  { key: 'pomo', name: '专注' },
  { key: 'game', name: '游戏时间' }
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
/* 概览条 */
.overview {
  display: flex;
  align-items: flex-start;
  gap: var(--s-4);
  flex-wrap: wrap;
  margin-bottom: var(--s-5);
  padding-right: 52px;
}
.overview__main { min-width: 200px; }
.overview__date {
  margin: 0;
  font-size: var(--fs-22);
  font-weight: 650;
  letter-spacing: -.01em;
  color: var(--text-1);
  display: flex;
  align-items: center;
  gap: var(--s-2);
  flex-wrap: wrap;
}
.overview__week {
  font-size: var(--fs-11);
  font-weight: 600;
  color: var(--brand-600);
  background: var(--brand-50);
  border-radius: var(--r-full);
  padding: 2px 8px;
}
.overview__sub {
  margin: 4px 0 0;
  font-size: var(--fs-13);
  color: var(--text-3);
}
.overview__mood {
  display: flex;
  align-items: center;
  gap: var(--s-2);
  margin-left: auto;
  flex-wrap: wrap;
}
.overview__mood-label { font-size: var(--fs-12); color: var(--text-3); }
.overview__mood-input { width: 200px; }
.overview__mood-saved {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: var(--fs-12);
  color: var(--ok-500);
}
.overview__settings { color: var(--text-3); }

/* 卡片 */
.home-grid > .el-col { margin-bottom: var(--s-4); }
.home-card {
  height: 100%;
  min-height: 168px;
  display: flex;
  flex-direction: column;
  cursor: pointer;
  padding: var(--s-4) var(--s-5);
}
.home-card__head { display: inline-flex; align-items: center; gap: 6px; }
.home-card__body { flex: 1; min-width: 0; }
.home-card__more {
  margin-top: var(--s-3);
  font-size: var(--fs-12);
  color: var(--brand-600);
  opacity: 0;
  transform: translateX(-4px);
  transition: opacity var(--t-fast), transform var(--t-fast);
}
.home-card:hover .home-card__more { opacity: 1; transform: none; }

.highlight-line {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: var(--fs-13);
  background: var(--brand-50);
  border-radius: var(--r-sm);
  padding: 8px 10px;
  margin-bottom: var(--s-2);
}
.course-line {
  display: flex;
  align-items: center;
  gap: var(--s-2);
  font-size: var(--fs-13);
  padding: 5px 0;
  border-bottom: 1px solid var(--border);
}
.course-line:last-child { border-bottom: none; }
.course-line__time { color: var(--text-3); font-variant-numeric: tabular-nums; font-size: var(--fs-12); }

.todo-line {
  display: flex;
  align-items: center;
  gap: var(--s-2);
  padding: 5px 0;
  font-size: var(--fs-13);
  border-bottom: 1px solid var(--border);
}
.todo-line:last-child { border-bottom: none; }

.part-name { font-size: var(--fs-18); font-weight: 650; color: var(--text-1); }
.part-name.rest { color: var(--text-2); }

.diet-row { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--s-4); }
.diet-protein { flex: 1; max-width: 140px; }
.diet-protein__num { margin: 2px 0 6px; font-size: var(--fs-14); font-weight: 600; }

.habit-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-2);
  padding: 6px 0;
  font-size: var(--fs-13);
  border-bottom: 1px solid var(--border);
  cursor: pointer;
}
.habit-line:last-child { border-bottom: none; }
.habit-state { font-size: var(--fs-12); color: var(--text-3); }
.habit-state.on { color: var(--ok-500); font-weight: 600; }

.mom-line { display: flex; align-items: center; gap: 10px; padding: 5px 0; font-size: var(--fs-13); }
.family-line { font-size: var(--fs-13); padding: 3px 0; }
.lamp {
  width: 24px; height: 24px; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center;
  background: var(--bg-subtle); color: var(--text-3);
  font-size: 11px; flex-shrink: 0;
}
.lamp.on { background: var(--ok-50); color: var(--ok-500); }
.lamp.warn { background: var(--warn-50); color: var(--warn-500); }

.cards-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 0;
  border-bottom: 1px solid var(--border);
  font-size: var(--fs-13);
}

/* 手机：概览条纵排，卡片去掉 hover 提示 */
@media (max-width: 767px) {
  .overview { flex-direction: column; gap: var(--s-3); padding-right: 0; }
  .overview__mood { margin-left: 0; width: 100%; }
  .overview__mood-input { flex: 1; width: auto; }
  .overview__settings { align-self: flex-end; margin-top: calc(var(--s-2) * -1); }
  .home-card { min-height: 0; }
  .home-card__more { opacity: 1; transform: none; }
}
</style>