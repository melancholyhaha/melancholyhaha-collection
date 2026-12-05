<template>
  <div>
    <PageHeader title="游戏 · 娱乐" subtitle="玩得开心，也守住今天的时间预算" />

    <!-- 预算横条 + 周对比 -->
    <div class="budget-bar" :class="{ over: budget.over }">
      <span>今日游戏</span>
      <el-progress :percentage="budgetPct" :color="budget.over ? 'var(--danger-500)' : 'var(--brand-500)'" style="flex: 1" />
      <span class="budget-num">{{ budget.played }} / {{ budget.budget }} 分钟</span>
      <el-tag v-if="budget.over" type="danger">已超时</el-tag>
    </div>
    <div class="compare-bar">
      <span>本周对比</span>
      <span class="play">娱乐 {{ weekCompare.playMinutes }} 分钟</span>
      <span class="study">学习 {{ weekCompare.studyMinutes }} 分钟</span>
      <el-tag v-if="!weekCompare.playMinutes && !weekCompare.studyMinutes" type="info" size="small">今天还没记录</el-tag>
      <el-tag v-else :type="weekCompare.studyMinutes >= weekCompare.playMinutes ? 'success' : 'danger'" size="small">
        {{ weekCompare.studyMinutes >= weekCompare.playMinutes ? '学习占上风，稳' : '娱乐超标了，注意！' }}
      </el-tag>
    </div>

    <el-tabs v-model="tab">
      <!-- 游戏库 -->
      <el-tab-pane label="游戏库" name="games">
        <div class="lib-bar">
          <el-radio-group v-model="filter" size="small">
            <el-radio-button value="all">全部</el-radio-button>
            <el-radio-button value="playing">在玩</el-radio-button>
            <el-radio-button value="backlog">待玩</el-radio-button>
            <el-radio-button value="finished">已通关</el-radio-button>
            <el-radio-button value="dropped">弃坑</el-radio-button>
          </el-radio-group>
          <el-button type="primary" size="small" @click="gameOpen = true">添加游戏</el-button>
          <div v-if="timer.gameId" class="timer-live">
            正在计时：{{ timerName }} {{ timerText }}
            <el-button type="danger" size="small" @click="stopTimer">停止并记录</el-button>
          </div>
        </div>
        <EmptyState v-if="!filteredGames.length" text="游戏库还是空的，添加一个开始记录">
          <el-button type="primary" @click="gameOpen = true">添加游戏</el-button>
        </EmptyState>
        <el-row v-else :gutter="12">
          <el-col v-for="g in filteredGames" :key="g.id" :xs="24" :sm="12" :md="8" style="margin-bottom: 12px">
            <div class="card game-card">
              <div class="game-head">
                <b>{{ g.name }}</b>
                <el-tag size="small" :type="statusType(g.status)">{{ g.statusName }}</el-tag>
              </div>
              <div class="game-meta">
                累计 {{ fmtMin(g.total_minutes) }} · 今日 {{ g.today_minutes }} 分钟
                <template v-if="g.platform"> · {{ g.platform }}</template>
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
      </el-tab-pane>

      <!-- 追剧 -->
      <el-tab-pane label="追剧" name="shows">
        <div class="lib-bar">
          <el-button type="primary" size="small" @click="showOpen = true">添加剧集</el-button>
        </div>
        <el-row :gutter="12">
          <el-col v-for="s in shows" :key="s.id" :xs="24" :sm="12" :md="8" style="margin-bottom: 12px">
            <div class="card">
              <div class="game-head">
                <b>{{ s.name }}</b>
                <el-tag size="small">S{{ s.season }}E{{ s.episode }}</el-tag>
              </div>
              <div class="game-meta" v-if="s.note">{{ s.note }}</div>
              <div class="game-btns">
                <el-button size="small" type="success" @click="nextEp(s)">▶ 下次接着看 S{{ s.season }}E{{ s.episode + 1 }}</el-button>
                <el-button size="small" type="danger" text @click="delShow(s)">删</el-button>
              </div>
            </div>
          </el-col>
        </el-row>
      </el-tab-pane>

      <!-- 心愿单 -->
      <el-tab-pane label="心愿单" name="wish">
        <div class="income-add">
          <el-input v-model="newWish.name" placeholder="想买的游戏" style="width: 200px" />
          <el-input v-model="newWish.note" placeholder="备注（等打折）" style="width: 220px" />
          <el-button type="primary" @click="addWish">加入心愿单</el-button>

        </div>
        <el-table :data="wishlist" size="small" style="max-width: 560px">
          <el-table-column prop="name" label="游戏" />
          <el-table-column prop="note" label="备注" />
          <el-table-column label="" width="70">
            <template #default="{ row }">
              <el-button text type="danger" size="small" @click="delWish(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>
    </el-tabs>

    <!-- 全屏超时遮罩（自己管自己） -->
    <div v-if="budget.over && overlay" class="game-overlay">
      <div class="overlay-card">
        <div class="overlay-icon">!</div>
        <div class="overlay-title">今天游戏时间用完了！</div>
        <div class="overlay-text">已玩 {{ budget.played }} 分钟 / 上限 {{ budget.budget }} 分钟<br />说好的自己管自己，去学习吧</div>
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
import EmptyState from '../components/EmptyState.vue'

const tab = ref('games')
const games = ref([])
const filter = ref('all')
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

const filteredGames = computed(() => (filter.value === 'all' ? games.value : games.value.filter(g => g.status === filter.value)))
const budgetPct = computed(() => (budget.value.budget ? Math.min(100, Math.round(budget.value.played / budget.value.budget * 100)) : 0))

function fmtMin(m) {
  if (m >= 60) return `${Math.floor(m / 60)}h${m % 60}m`
  return `${m}m`
}

function statusType(s) {
  return { playing: 'primary', backlog: 'info', finished: 'success', dropped: 'danger' }[s] || 'info'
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
.budget-bar { display: flex; align-items: center; gap: 12px; padding: 10px 16px; border: 1px solid var(--border); border-radius: var(--r-sm); margin-bottom: 10px; background: var(--bg-card); }
.budget-bar.over { border-color: var(--danger-500); background: rgba(239, 68, 68, .06); }
.budget-num { color: var(--text-2); white-space: nowrap; }
.compare-bar { display: flex; align-items: center; gap: 14px; margin-bottom: 14px; color: var(--text-2); flex-wrap: wrap; }
.play { color: var(--warn-500); }
.study { color: var(--ok-500); }
.lib-bar { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; flex-wrap: wrap; }
.timer-live { background: var(--brand-50); border-radius: var(--r-sm); padding: 6px 14px; display: flex; align-items: center; gap: 10px; font-weight: 600; color: var(--brand-600); }
.game-card { min-height: 120px; }
.game-head { display: flex; justify-content: space-between; align-items: center; }
.game-meta { color: var(--text-2); font-size: 13px; margin: 8px 0; }
.game-btns { display: flex; gap: 6px; flex-wrap: wrap; }
.game-overlay {
  position: fixed; inset: 0; background: rgba(0,0,0,.72); z-index: 3000;
  display: flex; align-items: center; justify-content: center;
}
.overlay-card {
  background: var(--bg-card); border-radius: var(--r-lg); padding: 40px 60px; text-align: center;
  border: 2px solid var(--danger-500);
}
.overlay-icon { width: 56px; height: 56px; margin: 0 auto; border-radius: 50%; background: rgba(239,68,68,.12); color: var(--danger-500); font-size: 32px; font-weight: 700; display: flex; align-items: center; justify-content: center; }
.overlay-title { font-size: 24px; font-weight: 700; margin: 14px 0; color: var(--danger-500); }
.overlay-text { color: var(--text-2); margin-bottom: 22px; line-height: 1.8; }
.income-add { display: flex; gap: 8px; align-items: center; margin-bottom: 14px; flex-wrap: wrap; }
.tip { color: var(--text-3); font-size: 12px; }
@media (max-width: 767px) {
  .overlay-card { padding: 28px 22px; }
}
</style>