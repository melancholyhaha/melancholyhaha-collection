<template>
  <div>
    <PageHeader title="游戏 · 娱乐">
      <template #meta>
        <div class="row meta-row">
          <span class="pill">今日 {{ budget.played }} / {{ budget.budget }} 分钟</span>
          <span class="pill" :class="budget.over ? 'pill--danger' : 'pill--ok'">{{ budget.over ? '已超时' : '预算内' }}</span>
          <span class="pill" :class="weekCompare.studyMinutes >= weekCompare.playMinutes ? 'pill--ok' : 'pill--warn'">{{ compareText }}</span>
        </div>
      </template>
    </PageHeader>

    <div class="glass-panel">
    <el-row :gutter="12" class="grid-row">
      <el-col :xs="24" :sm="12" :md="8">
        <div class="card">
          <div class="card-title">
            <span>今日游戏时长</span>
            <span class="pill" :class="budget.over ? 'pill--danger' : 'pill--brand'">{{ budgetPct }}%</span>
          </div>
          <div class="stat-num">{{ budget.played }}<span class="unit">分钟 / 上限 {{ budget.budget }}</span></div>
          <el-progress
            class="budget-progress"
            :percentage="budgetPct"
            :stroke-width="8"
            :show-text="false"
            :color="budget.over ? 'var(--danger-500)' : 'var(--brand-500)'"
          />
        </div>
      </el-col>

      <el-col :xs="24" :sm="12" :md="8">
        <div class="card">
          <div class="card-title">
            <span>本周对比</span>
            <span class="pill">{{ weekCompare.playMinutes + weekCompare.studyMinutes === 0 ? '还没记录' : '本周合计' }}</span>
          </div>
          <div class="share-row">
            <div>
              <div class="stat-num">{{ weekCompare.playMinutes }}<span class="unit">分钟娱乐</span></div>
            </div>
            <div>
              <div class="stat-num">{{ weekCompare.studyMinutes }}<span class="unit">分钟学习</span></div>
            </div>
          </div>
        </div>
      </el-col>

      <el-col :xs="24" :sm="24" :md="8">
        <div class="card">
          <div class="card-title">
            <span>计时</span>
            <span class="pill" :class="timer.gameId ? 'pill--brand' : ''">{{ timer.gameId ? '计时中' : '空闲' }}</span>
          </div>
          <template v-if="timer.gameId">
            <div class="timer-state">{{ timerText }}</div>
            <div class="stat-label stat-sub truncate">{{ timerName }}</div>
            <el-button type="danger" size="small" class="timer-btn" @click="stopTimer">停止并记录</el-button>
          </template>
          <template v-else>
            <div class="stat-label stat-sub">未开始</div>
            <div class="stat-label stat-sub">在游戏库里点「开始计时」</div>
          </template>
        </div>
      </el-col>
    </el-row>

    <RemoteSearch class="page-search" placeholder="搜索游戏、剧集或心愿" scope="entertainment" />

    <el-tabs v-model="tab">
      <!-- 游戏库 -->
      <el-tab-pane label="游戏库" name="games">
        <div class="lib-bar">
          <div class="filter-chips">
            <button
              v-for="f in filters" :key="f.value" type="button"
              class="chip" :class="{ 'chip--on': filter === f.value }"
              @click="filter = f.value"
            >{{ f.label }}</button>
          </div>
          <el-button type="primary" size="small" @click="gameOpen = true">添加游戏</el-button>
        </div>

        <el-row v-if="filteredGames.length" :gutter="12" class="grid-row">
          <el-col v-for="g in filteredGames" :key="g.id" :xs="24" :sm="12" :md="8">
            <div class="card card-hover game-card">
              <div class="card-title">
                <span class="truncate">{{ g.name }}</span>
                <span class="pill" :class="statusPill(g.status)">{{ g.statusName }}</span>
              </div>
              <p class="game-meta">
                累计 {{ fmtMin(g.total_minutes) }}<template v-if="g.platform"> · {{ g.platform }}</template>
              </p>
              <div class="row game-pills">
                <span class="pill pill--brand">今日 {{ g.today_minutes }} 分钟</span>
              </div>
              <div class="game-btns">
                <el-button size="small" type="primary" :disabled="!!timer.gameId" @click="startTimer(g)">开始计时</el-button>
                <el-dropdown size="small" @command="c => setStatus(g, c)">
                  <el-button size="small">改状态</el-button>
                  <template #dropdown>
                    <el-dropdown-menu>
                      <el-dropdown-item command="playing">在玩</el-dropdown-item>
                      <el-dropdown-item command="backlog">待玩</el-dropdown-item>
                      <el-dropdown-item command="finished">已通关</el-dropdown-item>
                      <el-dropdown-item command="dropped">弃坑</el-dropdown-item>
                    </el-dropdown-menu>
                  </template>
                </el-dropdown>
                <el-button size="small" @click="manualGame = g; manualOpen = true">补录</el-button>
                <el-button size="small" type="danger" text @click="delGame(g)">删</el-button>
              </div>
            </div>
          </el-col>
        </el-row>
        <EmptyState
          v-else
          icon="Trophy"
          title="游戏库还空着"
          description="把在玩和想玩的记下来，时长才有地方落。"
        >
          <el-button type="primary" @click="gameOpen = true">添加游戏</el-button>
        </EmptyState>
      </el-tab-pane>
      <el-tab-pane label="追剧" name="shows">
        <div class="lib-bar">
          <el-button type="primary" size="small" @click="showOpen = true">添加剧集</el-button>
        </div>
        <el-row v-if="shows.length" :gutter="12" class="grid-row">
          <el-col v-for="s in filteredShows" :key="s.id" :xs="24" :sm="12" :md="8">
            <div class="card card-hover game-card">
              <div class="card-title">
                <span class="truncate">{{ s.name }}</span>
                <span class="pill pill--brand">S{{ s.season }}E{{ s.episode }}</span>
              </div>
              <p v-if="s.note" class="game-meta clamp-2">{{ s.note }}</p>
              <div class="game-btns">
                <el-button size="small" type="primary" @click="nextEp(s)">下次看 S{{ s.season }}E{{ s.episode + 1 }}</el-button>
                <el-button size="small" type="danger" text @click="delShow(s)">删</el-button>
              </div>
            </div>
          </el-col>
        </el-row>
        <EmptyState
          v-else
          icon="Film"
          title="还没有在追的剧"
          description="记下看到第几集，下回打开就接得上。"
        >
          <el-button type="primary" @click="showOpen = true">添加剧集</el-button>
        </EmptyState>
      </el-tab-pane>

      <!-- 心愿单 -->
      <el-tab-pane label="心愿单" name="wish">
        <div class="income-add">
          <el-input v-model="newWish.name" placeholder="想买的游戏" style="width: 200px" />
          <el-input v-model="newWish.note" placeholder="备注（等打折）" style="width: 220px" />
          <el-button type="primary" @click="addWish">加入心愿单</el-button>
        </div>

        <DataList :rows="filteredWishlist" row-key="id" size="small" empty-text="心愿单还空着" class="wish-list">
          <el-table-column prop="name" label="游戏" />
          <el-table-column prop="note" label="备注" />
          <el-table-column label="" width="70">
            <template #default="{ row }">
              <el-button text type="danger" size="small" @click="delWish(row)">删除</el-button>
            </template>
          </el-table-column>

          <template #card="{ row }">
            <div class="row-between">
              <div class="flex-1">
                <div class="card-name truncate">{{ row.name }}</div>
                <div class="muted card-line">备注 · {{ row.note || '—' }}</div>
                <div class="muted card-line">等打折再入手</div>
              </div>
              <span class="pill pill--warn">心愿</span>
            </div>
          </template>
        </DataList>
      </el-tab-pane>
    </el-tabs>
    </div>

    <!-- 全屏超时遮罩（自己管自己） -->
    <div v-if="budget.over && overlay" class="game-overlay">
      <div class="overlay-card">
        <div class="overlay-title">今天游戏时间用完了</div>
        <div class="overlay-text">
          已玩 {{ budget.played }} 分钟 / 上限 {{ budget.budget }} 分钟<br />说好的自己管自己，去学习吧。
        </div>
        <el-button type="primary" round size="large" @click="overlay = false">我知道了</el-button>
      </div>
    </div>

    <!-- 添加游戏 -->
    <el-dialog v-model="gameOpen" title="添加游戏" width="380px">
      <el-form label-width="70px">
        <el-form-item label="名称"><el-input v-model="gameForm.name" /></el-form-item>
        <el-form-item label="平台"><el-input v-model="gameForm.platform" placeholder="Steam / Switch / PS5" /></el-form-item>
        <el-form-item label="状态">
          <el-radio-group v-model="gameForm.status">
            <el-radio value="playing">在玩</el-radio>
            <el-radio value="backlog">待玩</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="gameOpen = false">取消</el-button>
        <el-button type="primary" @click="addGame">添加</el-button>
      </template>
    </el-dialog>

    <!-- 手动补录 -->
    <el-dialog v-model="manualOpen" title="手动补录时长" width="360px">
      <div v-if="manualGame">为「{{ manualGame.name }}」补录：</div>
      <el-input-number v-model="manualMinutes" :min="1" :max="600" style="width: 100%; margin-top: 10px" />
      <span class="tip">分钟</span>
      <el-date-picker v-model="manualDate" type="date" value-format="YYYY-MM-DD" placeholder="游玩日期（默认今天）" style="width: 100%; margin-top: 10px" />
      <template #footer>
        <el-button @click="manualOpen = false">取消</el-button>
        <el-button type="primary" @click="saveManual">记入</el-button>
      </template>
    </el-dialog>

    <!-- 添加剧集 -->
    <el-dialog v-model="showOpen" title="添加剧集" width="380px">
      <el-form label-width="70px">
        <el-form-item label="名称"><el-input v-model="showForm.name" /></el-form-item>
        <el-form-item label="季"><el-input-number v-model="showForm.season" :min="1" /></el-form-item>
        <el-form-item label="看到第几集"><el-input-number v-model="showForm.episode" :min="0" /></el-form-item>
        <el-form-item label="备注"><el-input v-model="showForm.note" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showOpen = false">取消</el-button>
        <el-button type="primary" @click="addShow">添加</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { get, post, put, del } from '../api'
import { restoreGameTimer } from '../utils/timer-restore'
import PageHeader from '../components/PageHeader.vue'
import DataList from '../components/DataList.vue'
import EmptyState from '../components/EmptyState.vue'
import RemoteSearch from '../components/RemoteSearch.vue'
import { matchKeyword } from '../utils/filter.js'

const tab = ref('games')
const games = ref([])
const filter = ref('all')
const filters = [
  { value: 'all', label: '全部' },
  { value: 'playing', label: '在玩' },
  { value: 'backlog', label: '待玩' },
  { value: 'finished', label: '已通关' },
  { value: 'dropped', label: '弃坑' }
]
const budget = ref({ played: 0, budget: 120, over: false })
const weekCompare = ref({ playMinutes: 0, studyMinutes: 0 })
const shows = ref([])
const wishlist = ref([])
const overlay = ref(true)

const gameOpen = ref(false)
const gameForm = reactive({ name: '', platform: '', status: 'playing' })
const manualOpen = ref(false)
const manualGame = ref(null)
const manualMinutes = ref(60)
const manualDate = ref('')
const showOpen = ref(false)
const showForm = reactive({ name: '', season: 1, episode: 0, note: '' })
const newWish = reactive({ name: '', note: '' })

// 计时器
const timer = reactive({ gameId: null, name: '', startAt: 0, seconds: 0 })
let timerInt = null
const GAME_TIMER_KEY = 'lm-game-timer'

function saveGameTimerState() {
  try { localStorage.setItem(GAME_TIMER_KEY, JSON.stringify({ gameId: timer.gameId, name: timer.name, startAt: timer.startAt })) } catch { /* ignore */ }
}
function clearGameTimerState() {
  try { localStorage.removeItem(GAME_TIMER_KEY) } catch { /* ignore */ }
}
function restoreGameTimerState() {
  try {
    const saved = JSON.parse(localStorage.getItem(GAME_TIMER_KEY) || 'null')
    const r = restoreGameTimer(saved)
    if (r) {
      timer.gameId = r.gameId
      timer.name = r.name
      timer.startAt = Date.now() - r.elapsedSec * 1000
      timer.seconds = r.elapsedSec
      timerInt = setInterval(() => { timer.seconds++ }, 1000)
      ElMessage.info(`已恢复「${r.name}」的游戏计时`)
    } else if (saved) {
      clearGameTimerState()
    }
  } catch { /* ignore */ }
}
const timerName = computed(() => timer.name)
const timerText = computed(() => `${String(Math.floor(timer.seconds / 60)).padStart(2, '0')}:${String(timer.seconds % 60).padStart(2, '0')}`)

const kw = ref('')
const filteredGames = computed(() => {
  const arr = filter.value === 'all' ? games.value : games.value.filter(g => g.status === filter.value)
  return arr.filter(g => matchKeyword(g, kw.value, ['name', 'platform', 'status']))
})
const filteredShows = computed(() => shows.value.filter(s => matchKeyword(s, kw.value, ['name', 'status', 'note'])))
const filteredWishlist = computed(() => wishlist.value.filter(w => matchKeyword(w, kw.value, ['name', 'note'])))
const budgetPct = computed(() => (budget.value.budget ? Math.min(100, Math.round(budget.value.played / budget.value.budget * 100)) : 0))

// 展示用文案 / 胶囊配色，不改数据
const compareText = computed(() => {
  const { playMinutes, studyMinutes } = weekCompare.value
  if (!playMinutes && !studyMinutes) return '今天还没记录'
  return studyMinutes >= playMinutes ? '学习占上风' : '娱乐超标了'
})

function statusPill(s) {
  return { playing: 'pill--brand', backlog: '', finished: 'pill--ok', dropped: 'pill--danger' }[s] || ''
}

function fmtMin(m) {
  if (m >= 60) return `${Math.floor(m / 60)}h${m % 60}m`
  return `${m}m`
}



async function loadAll() {
  games.value = await get('/api/entertainment/games')
  budget.value = await get('/api/entertainment/budget-status')
  weekCompare.value = await get('/api/entertainment/week-compare')
  shows.value = await get('/api/entertainment/shows')
  wishlist.value = await get('/api/entertainment/wishlist')
  if (budget.value.over) overlay.value = true
}

async function addGame() {
  if (!gameForm.name) return ElMessage.warning('填写名称')
  await post('/api/entertainment/games', { ...gameForm })
  gameOpen.value = false
  gameForm.name = ''
  loadAll()
}

async function setStatus(g, status) {
  await put(`/api/entertainment/games/${g.id}`, { status })
  loadAll()
}

async function delGame(g) {
  await ElMessageBox.confirm(`删除「${g.name}」及其时长记录？`, '确认', { type: 'warning' })
  if (timer.gameId === g.id) {
    clearInterval(timerInt)
    timerInt = null
    timer.gameId = null
  }
  clearGameTimerState()
  await del(`/api/entertainment/games/${g.id}`)
  loadAll()
}

function startTimer(g) {
  timer.gameId = g.id
  timer.name = g.name
  timer.startAt = Date.now()
  timer.seconds = 0
  timerInt = setInterval(() => { timer.seconds++ }, 1000)
  saveGameTimerState()
}

async function stopTimer() {
  clearInterval(timerInt)
  timerInt = null
  const minutes = Math.round(timer.seconds / 60)
  timer.gameId = null
  clearGameTimerState()
  if (minutes < 1) {
    ElMessage.info('不足 1 分钟，不记录')
    return
  }
  await post('/api/entertainment/sessions', { game_id: timer.gameId ?? null, minutes })
  ElMessage.success(`已记录 ${minutes} 分钟`)
  loadAll()
}

async function saveManual() {
  if (!manualGame.value || !manualMinutes.value) return
  await post('/api/entertainment/sessions', { game_id: manualGame.value.id, minutes: manualMinutes.value, date: manualDate.value || undefined })
  manualOpen.value = false
  ElMessage.success('已补录')
  loadAll()
}

async function nextEp(s) {
  await put(`/api/entertainment/shows/${s.id}/next`, {})
  ElMessage.success(`已更新到 S${s.season}E${s.episode + 1}`)
  loadAll()
}

async function delShow(s) {
  await del(`/api/entertainment/shows/${s.id}`)
  loadAll()
}

async function addShow() {
  if (!showForm.name) return ElMessage.warning('填写名称')
  await post('/api/entertainment/shows', { ...showForm })
  showOpen.value = false
  showForm.name = ''
  loadAll()
}

async function addWish() {
  if (!newWish.name) return ElMessage.warning('填写名称')
  await post('/api/entertainment/wishlist', { ...newWish })
  newWish.name = ''; newWish.note = ''
  loadAll()
}

async function delWish(w) {
  await del(`/api/entertainment/wishlist/${w.id}`)
  loadAll()
}

onMounted(() => { loadAll(); restoreGameTimerState() })
onUnmounted(() => clearInterval(timerInt))
</script>

<style scoped>
.grid-row { row-gap: var(--s-4); }
/* 三张统计卡等高：col 撑满行高，卡撑满 col，卡内纵向排布 */
.grid-row > .el-col { display: flex; }
.grid-row > .el-col > .card { width: 100%; display: flex; flex-direction: column; }
/* 今日游戏时长：进度条贴到卡底 */
.grid-row > .el-col > .card .budget-progress { margin-top: auto; }
/* 本周对比：两个数字块在卡内垂直居中 */
.grid-row > .el-col > .card .share-row { margin-block: auto; }
.meta-row { margin-top: var(--s-2); flex-wrap: wrap; }
.budget-progress { margin-top: var(--s-3); }
.stat-sub { margin-top: var(--s-1); }
.share-row { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-3); }
.timer-state { font-size: var(--fs-28); font-weight: 700; line-height: 1.1; font-variant-numeric: tabular-nums; color: var(--text-1); }
.timer-btn { margin-top: var(--s-3); }
.lib-bar { display: flex; align-items: center; flex-wrap: wrap; gap: var(--s-2); margin-bottom: var(--s-4); }
.filter-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.game-card { display: flex; flex-direction: column; gap: var(--s-2); height: 100%; }
.game-meta { margin: 0; font-size: var(--fs-13); color: var(--text-2); }
.game-pills { flex-wrap: wrap; gap: var(--s-1); }
.game-btns { display: flex; flex-wrap: wrap; gap: var(--s-2); margin-top: auto; }
.game-overlay { position: fixed; inset: 0; z-index: var(--z-float); background: var(--el-mask-color); display: flex; align-items: center; justify-content: center; padding: var(--s-4); }
.overlay-card { background: var(--bg-card); border-radius: var(--r-lg); box-shadow: var(--sh-pop); border: 1px solid var(--border); padding: var(--s-8); text-align: center; max-width: 420px; }
.overlay-title { font-size: var(--fs-18); font-weight: 700; color: var(--danger-500); }
.overlay-text { margin: var(--s-3) 0 var(--s-5); color: var(--text-2); font-size: var(--fs-13); line-height: 1.8; }
.income-add { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-2); margin-bottom: var(--s-4); }
.wish-list { max-width: 560px; }
.card-name { font-weight: 600; color: var(--text-1); }
.card-line { margin-top: var(--s-1); }
.tip { color: var(--text-3); font-size: var(--fs-12); }
</style>