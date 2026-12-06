<template>
  <div class="home" :class="{ 'is-editing': editing }">
    <!-- 装饰贴纸层：浏览态点击穿透，编辑态可交互 -->
    <div class="sticker-layer" :class="{ editing }" @pointermove="onDragMove" @pointerup="endDrag" @pointercancel="endDrag" @pointerdown.self="selectedId = null">
      <div
        v-for="s in stickers"
        :key="s.id"
        class="sticker"
        :class="{ selected: selectedId === s.id }"
        :style="stickerStyle(s)"
        :data-id="s.id"
        @pointerdown="startDrag($event, s)"
      >
        <div class="sticker__body" :style="stickerBodyStyle(s)">
          <img v-if="s.kind === 'image'" :src="'/' + s.src" alt="" draggable="false" />
          <span v-else class="sticker__emoji" :style="{ fontSize: Math.round(s.w * 0.62) + 'px' }">{{ s.src }}</span>
        </div>

        <div v-if="editing && selectedId === s.id" class="sticker-tools" @pointerdown.stop>
          <button type="button" title="缩小" @click.stop="shrink(s)">－</button>
          <button type="button" title="逆时针旋转 15°" @click.stop="rotateBy(s, -15)">↺</button>
          <button type="button" title="顺时针旋转 15°" @click.stop="rotateBy(s, 15)">↻</button>
          <button type="button" title="放大" @click.stop="grow(s)">＋</button>
          <button type="button" class="is-del" title="删除" @click.stop="removeSticker(s)">删</button>
        </div>
      </div>
    </div>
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
      <el-button v-if="!editing" class="overview__decor" text @click="startEdit">✨ 装饰</el-button>
      <el-button v-else class="overview__decor" type="primary" @click="finishEdit">完成</el-button>
    </div>

    <div v-if="editing" class="sticker-tip">
      <span>拖动贴纸摆放到喜欢的位置，点右上角「完成」退出</span>
      <div class="sticker-tip__actions">
        <el-button size="small" type="primary" @click="openAdd">＋ 添加贴纸</el-button>
        <el-popover v-model:visible="emojiOpen" placement="bottom" :width="300" trigger="click">
          <template #reference>
            <el-button size="small" @click="emojiOpen = true">😀 表情</el-button>
          </template>
          <div class="emoji-grid">
            <button
              v-for="e in EMOJI_PRESET"
              :key="e"
              type="button"
              class="emoji-pick"
              :title="e"
              @click="addEmoji(e)"
            >{{ e }}</button>
          </div>
        </el-popover>
      </div>
    </div>

    <!-- 本周心情贴纸 -->
    <div class="week-mood">
      <div class="week-mood__head">
        <span class="week-mood__title">本周心情</span>
        <span class="week-mood__hint">点今天，选一个心情</span>
      </div>
      <div class="week-mood__row">
        <button
          v-for="m in weekMood"
          :key="m.date"
          type="button"
          class="mood-cell"
          :class="{ 'is-today': m.today, 'is-empty': !m.mood }"
          :style="m.mood ? { background: moodColor(m.mood) } : null"
          :aria-label="m.mood ? `周${m.label} ${MOOD_LABELS[m.mood - 1]}` : `周${m.label} 未记录`"
          @click="m.today && (moodPickerOpen = true)"
        >
          <span class="mood-cell__emoji">{{ m.mood ? MOOD_EMOJIS[m.mood - 1] : '' }}</span>
          <span class="mood-cell__day">{{ m.label }}</span>
        </button>
      </div>
    </div>

    <div v-if="reviewWeek" class="review-banner card card-hover" @click="go('/review')">
      <div class="review-banner__left">
        <span class="review-banner__title">📊 {{ reviewTitle }}</span>
        <span class="review-banner__sub">{{ reviewLine }}</span>
      </div>
      <span class="review-banner__more">查看完整回顾 →</span>
    </div>

    <el-dialog v-model="moodPickerOpen" title="今天心情怎么样？" width="min(440px, 92vw)" align-center class="mood-dialog">
      <div class="mood-picker">
        <button
          v-for="(e, i) in MOOD_EMOJIS"
          :key="i"
          type="button"
          class="mood-pick"
          :class="{ 'is-on': todayMood === i + 1 }"
          @click="pickMood(i + 1)"
        >
          <span class="mood-pick__emoji">{{ e }}</span>
          <span class="mood-pick__label">{{ MOOD_LABELS[i] }}</span>
        </button>
      </div>
      <div class="mood-pick__more">
        <el-button text @click="go('/diary')">顺手写两句 →</el-button>
      </div>
    </el-dialog>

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

      <!-- 今日单曲（收藏） -->
      <el-col v-if="cardOn('playlist')" :xs="24" :sm="12" :md="8">
        <div class="card card-hover home-card">
          <div class="card-title">
            <span class="home-card__head"><el-icon><Headset /></el-icon> 今日单曲</span>
            <span v-if="playlist?.play_count" class="pill">听过 {{ playlist.play_count }} 次</span>
          </div>
          <div class="home-card__body" @click="go('/collections')">
            <template v-if="playlist">
              <div class="stat-num playlist-title truncate">{{ playlist.title }}</div>
              <p class="muted">{{ playlist.subtitle || '未填歌手' }}</p>
            </template>
            <p v-else class="muted">还没有收藏，去添加一首吧</p>
          </div>
          <div class="home-card__more" @click.stop="go('/collections')">
            <template v-if="playlist && !playedToday">
              今天还没听 → <el-button size="small" type="primary" @click.stop="playToday">记一次</el-button>
            </template>
            <template v-else>查看收藏 →</template>
          </div>
        </div>
      </el-col>
    </el-row>

    <!-- 添加装饰贴纸（前端压缩 + 白底去除 + 预览） -->
    <el-dialog v-model="addOpen" title="添加贴纸" width="min(420px, 92vw)" @closed="resetAdd">
      <div class="sticker-add">
        <DropUpload accept="image/*" @file="onPickFile" @bad="onBadFile">
          <div class="sticker-add__drop">
            <span class="sticker-add__plus">＋</span>
            <p>点击或拖入图片</p>
            <p class="muted">自动压到 256px，白底可去成透明</p>
          </div>
        </DropUpload>

        <div v-if="pendingDataUrl" class="sticker-add__preview">
          <img :src="pendingDataUrl" alt="贴纸预览" />
          <span class="muted">约 {{ previewKb }} KB</span>
        </div>

        <div class="sticker-add__opts">
          <div class="row-between">
            <span>去掉白色背景</span>
            <el-switch v-model="removeBg" @change="reprocess" />
          </div>
          <div v-if="removeBg" class="row-between">
            <span class="muted">白底阈值 {{ bgThreshold }}</span>
            <el-slider v-model="bgThreshold" :min="220" :max="250" :step="1" style="width: 170px" @change="reprocess" />
          </div>
        </div>
      </div>
      <template #footer>
        <el-button @click="addOpen = false">取消</el-button>
        <el-button type="primary" :loading="processing" :disabled="!pendingDataUrl" @click="confirmAdd">添加</el-button>
      </template>
    </el-dialog>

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
  UserFilled, Timer, VideoPlay, Setting, Headset
} from '@element-plus/icons-vue'
import { get, post, put, patch, del } from '../api'
import { useSettingsStore } from '../stores/settings'
import DropUpload from '../components/DropUpload.vue'
import { compressSticker } from '../utils/sticker-image.js'

const router = useRouter()
const d = ref({})
const moodInput = ref('')

// ---- 本周心情贴纸 ----
const MOOD_EMOJIS = ['😭', '😢', '😕', '😐', '🙂', '😄', '🤩']
const MOOD_LABELS = ['很难受', '低落', '有点闷', '平静', '不错', '开心', '超棒']
const MOOD_COLORS = ['#EEF1F6', '#E9EDF5', '#EFEAF6', '#F1F1F1', '#FEF6E7', '#FFF0DC', '#FFE8E1']
const moodCurve = ref([])
const moodPickerOpen = ref(false)

const weekMood = computed(() => {
  const now = new Date()
  const p = n => String(n).padStart(2, '0')
  const wd = now.getDay() === 0 ? 7 : now.getDay()
  const monday = new Date(now)
  monday.setHours(0, 0, 0, 0)
  monday.setDate(now.getDate() - (wd - 1))
  const map = Object.fromEntries(moodCurve.value.map(x => [x.date, x.mood]))
  const out = []
  for (let i = 0; i < 7; i++) {
    const dt = new Date(monday)
    dt.setDate(monday.getDate() + i)
    const key = `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`
    out.push({ date: key, label: ['一', '二', '三', '四', '五', '六', '日'][i], mood: map[key] ?? null, today: i + 1 === wd })
  }
  return out
})
const todayMood = computed(() => weekMood.value.find(x => x.today)?.mood ?? null)

function moodColor(m) { return MOOD_COLORS[m - 1] || '#F1F1F1' }

async function loadMood() {
  moodCurve.value = await get('/api/diary/mood-curve')
}

async function pickMood(m) {
  await patch('/api/diary/mood', { mood: m })
  moodPickerOpen.value = false
  await loadMood()
  ElMessage.success('心情已记录')
}

// ---- 今日单曲（收藏模块联动） ----
const playlist = ref(null)
const playedToday = computed(() => {
  const la = playlist.value?.last_active
  if (!la) return false
  const d = new Date(la)
  if (Number.isNaN(d.getTime())) return false
  const p = n => String(n).padStart(2, '0')
  const key = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  const now = new Date()
  const today = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
  return key === today
})

async function loadPlaylist() {
  try {
    playlist.value = await get('/api/collections/daily')
  } catch {
    playlist.value = null
  }
}

async function playToday() {
  if (!playlist.value) return
  await post(`/api/collections/${playlist.value.id}/play`, {})
  await loadPlaylist()
  ElMessage.success('记一次成功')
}

// ---- 首页装饰贴纸 ----
const stickers = ref([])
const editing = ref(false)

async function loadStickers() {
  try {
    stickers.value = await get('/api/stickers')
  } catch {
    stickers.value = []
  }
}
function startEdit() { editing.value = true }
async function finishEdit() {
  editing.value = false
  await loadStickers()
}
function stickerStyle(s) {
  return {
    left: `${s.x}%`,
    top: `${s.y}%`,
    width: `${s.w}px`,
    zIndex: s.z
  }
}
function stickerBodyStyle(s) {
  return { transform: `rotate(${s.rotate}deg)` }
}

// ---- 添加贴纸：前端压缩 + 白底去除 + 预览 ----
const addOpen = ref(false)
const rawFile = ref(null)
const pendingDataUrl = ref('')
const previewBytes = ref(0)
const removeBg = ref(true)
const bgThreshold = ref(235)
const processing = ref(false)
const previewKb = computed(() => Math.max(1, Math.round(previewBytes.value / 1024)))

function openAdd() {
  resetAdd()
  addOpen.value = true
}
function resetAdd() {
  rawFile.value = null
  pendingDataUrl.value = ''
  previewBytes.value = 0
  removeBg.value = true
  bgThreshold.value = 235
  processing.value = false
}
function onBadFile() { ElMessage.warning('请选择图片文件') }

async function onPickFile(file) {
  if (!file) return
  if (!/^image\//.test(file.type)) return onBadFile()
  if (file.size > 5 * 1024 * 1024) return ElMessage.warning('图片不要超过 5MB')
  rawFile.value = file
  await reprocess()
}

async function reprocess() {
  if (!rawFile.value) return
  processing.value = true
  try {
    const r = await compressSticker(rawFile.value, { maxSize: 256, removeBg: removeBg.value, threshold: bgThreshold.value })
    pendingDataUrl.value = r.dataUrl
    previewBytes.value = r.size
  } catch {
    ElMessage.error('图片处理失败，换一张试试')
  } finally {
    processing.value = false
  }
}

async function confirmAdd() {
  if (!pendingDataUrl.value) return
  const x = Math.round(20 + Math.random() * 60)
  const y = Math.round(20 + Math.random() * 50)
  await post('/api/stickers', { kind: 'image', dataUrl: pendingDataUrl.value, x, y, w: 90 })
  addOpen.value = false
  await loadStickers()
  ElMessage.success('贴纸已添加')
}

// ---- 拖拽（Pointer Events + 百分比坐标，pointerup 才落库） ----
let drag = null

function clampPct(v) {
  return Math.min(98, Math.max(2, Math.round(v * 10) / 10))
}

function startDrag(e, s) {
  if (!editing.value || e.button > 0) return
  selectedId.value = s.id
  const rect = e.currentTarget.parentElement?.getBoundingClientRect()
  if (!rect || !rect.width || !rect.height) return
  drag = {
    id: s.id,
    pointerId: e.pointerId,
    rectW: rect.width,
    rectH: rect.height,
    startX: e.clientX,
    startY: e.clientY,
    origX: s.x,
    origY: s.y
  }
  e.currentTarget.setPointerCapture?.(e.pointerId)
  e.preventDefault()
}

function onDragMove(e) {
  if (!drag || drag.pointerId !== e.pointerId) return
  const s = stickers.value.find(x => x.id === drag.id)
  if (!s) return
  s.x = clampPct(drag.origX + (e.clientX - drag.startX) / drag.rectW * 100)
  s.y = clampPct(drag.origY + (e.clientY - drag.startY) / drag.rectH * 100)
}

async function endDrag(e) {
  if (!drag || drag.pointerId !== e.pointerId) return
  const cur = drag
  drag = null
  const s = stickers.value.find(x => x.id === cur.id)
  if (!s) return
  try {
    await put(`/api/stickers/${s.id}`, { x: s.x, y: s.y })
  } catch {
    ElMessage.error('位置没保存成功')
    await loadStickers()
  }
}

// ---- emoji 预设贴纸 ----
const EMOJI_PRESET = ['😀', '😍', '🥳', '😎', '🤩', '🐱', '🐶', '🐼', '🌈', '⭐', '❤️', '🔥', '🍀', '🌸', '☁️', '🍓', '🎈', '🎵', '✨', '👑']
const emojiOpen = ref(false)

async function addEmoji(emoji) {
  if (stickers.value.length >= 20) return ElMessage.warning('最多贴 20 个，先删几个')
  const x = Math.round(20 + Math.random() * 60)
  const y = Math.round(20 + Math.random() * 50)
  try {
    await post('/api/stickers', { kind: 'emoji', emoji, x, y, w: 72 })
    emojiOpen.value = false
    await loadStickers()
    ElMessage.success('表情已添加')
  } catch {
    ElMessage.error('添加失败，可能已达上限')
  }
}

// ---- 选中贴纸的缩放 / 旋转 / 删除 ----
const selectedId = ref(null)
const MIN_W = 40
const MAX_W = 200

async function patchSticker(s, data) {
  try {
    await put(`/api/stickers/${s.id}`, data)
  } catch {
    ElMessage.error('保存失败')
    await loadStickers()
  }
}

function grow(s) {
  s.w = Math.min(MAX_W, Math.round(s.w + 10))
  patchSticker(s, { w: s.w })
}
function shrink(s) {
  s.w = Math.max(MIN_W, Math.round(s.w - 10))
  patchSticker(s, { w: s.w })
}
function rotateBy(s, deg) {
  let r = s.rotate + deg
  if (r > 180) r -= 360
  if (r < -180) r += 360
  s.rotate = r
  patchSticker(s, { rotate: s.rotate })
}
async function removeSticker(s) {
  try {
    await del(`/api/stickers/${s.id}`)
    selectedId.value = null
    await loadStickers()
    ElMessage.success('已删除')
  } catch {
    ElMessage.error('删除失败')
  }
}

// ---- 本周复盘入口 ----
const reviewWeek = ref(null)
const reviewTitle = computed(() => (reviewWeek.value?.week?.number ? `第 ${reviewWeek.value.week.number} 周复盘` : '本周复盘'))
const reviewLine = computed(() => {
  const r = reviewWeek.value
  if (!r) return ''
  const parts = [`完成 ${r.todos?.done || 0} 件待办`, `花销 ${r.money?.spent || 0} 元`, `${r.courses?.count || 0} 节课`]
  return parts.join(' · ')
})

async function loadReview() {
  try {
    reviewWeek.value = await get('/api/review/week')
  } catch {
    reviewWeek.value = null
  }
}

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
  { key: 'game', name: '游戏时间' },
  { key: 'playlist', name: '今日单曲' }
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
  await Promise.allSettled([loadMood(), loadPlaylist(), loadReview(), loadStickers()])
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
.home { position: relative; }

/* 装饰贴纸层 */
.sticker-layer {
  position: absolute;
  inset: 0;
  z-index: 10;
  pointer-events: none;
}
.sticker-layer.editing {
  z-index: 50;
  pointer-events: auto;
  touch-action: none;
}
.sticker {
  position: absolute;
  transform: translate(-50%, -50%);
  transform-origin: center;
  user-select: none;
  -webkit-user-select: none;
}
.sticker__body { width: 100%; transform-origin: center; }
.sticker img { display: block; width: 100%; height: auto; pointer-events: none; }
.sticker__emoji { display: block; line-height: 1; text-align: center; }
.sticker-layer.editing .sticker {
  outline: 1px dashed var(--brand-500);
  outline-offset: 4px;
  border-radius: 4px;
  cursor: move;
}
.sticker-layer.editing .sticker.selected { outline-style: solid; }
.sticker-tools {
  position: absolute;
  top: calc(100% + 10px);
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  background: var(--bg-card, #fff);
  border: 1px solid var(--border);
  border-radius: var(--r-full);
  box-shadow: 0 4px 14px rgba(15, 23, 42, .12);
  white-space: nowrap;
  cursor: default;
}
.sticker-tools button {
  width: 26px;
  height: 26px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--text-1);
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.sticker-tools button:hover { background: var(--bg-subtle); }
.sticker-tools button.is-del { color: var(--danger-500); font-size: 12px; }
.home.is-editing .overview { position: relative; z-index: 60; }
.sticker-tip {
  position: relative;
  z-index: 60;
  margin: calc(var(--s-4) * -1) 0 var(--s-4);
  padding: 8px 12px;
  border-radius: var(--r-sm);
  background: var(--brand-50);
  color: var(--brand-600);
  font-size: var(--fs-12);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-3);
  flex-wrap: wrap;
}
.sticker-tip__actions { display: flex; align-items: center; gap: var(--s-2); }

/* emoji 预设面板 */
.emoji-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }
.emoji-pick {
  font-size: 24px;
  line-height: 1;
  padding: 6px;
  border: none;
  border-radius: var(--r-sm);
  background: transparent;
  cursor: pointer;
  transition: transform .15s, background .15s;
}
.emoji-pick:hover { background: var(--bg-subtle); transform: scale(1.12); }

/* 添加贴纸对话框 */
.sticker-add { display: flex; flex-direction: column; gap: var(--s-3); }
.sticker-add__drop { display: flex; flex-direction: column; align-items: center; gap: 2px; }
.sticker-add__drop p { margin: 0; font-size: var(--fs-13); }
.sticker-add__plus { font-size: 24px; color: var(--brand-500); line-height: 1; }
.sticker-add__preview {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--s-3);
  padding: var(--s-2);
  border-radius: var(--r-sm);
  background: var(--bg-subtle);
}
.sticker-add__preview img { max-width: 120px; max-height: 120px; display: block; }
.sticker-add__opts { display: flex; flex-direction: column; gap: var(--s-2); }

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

/* 本周心情贴纸 */
.week-mood { margin: 0 0 var(--s-5); }
.week-mood__head { display: flex; align-items: baseline; gap: var(--s-3); margin-bottom: var(--s-2); }
.week-mood__title { font-size: var(--fs-13); font-weight: 600; color: var(--text-2); }
.week-mood__hint { font-size: var(--fs-12); color: var(--text-3); }
.week-mood__row { display: flex; gap: var(--s-2); }
.mood-cell {
  position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  width: 56px; height: 56px; border: none; border-radius: var(--r-md); background: var(--bg-subtle);
  cursor: default; transition: transform .18s, box-shadow .18s;
}
.mood-cell.is-today { cursor: pointer; box-shadow: 0 0 0 2px var(--brand-500); }
.mood-cell.is-today:hover { transform: translateY(-1px); box-shadow: 0 0 0 2px var(--brand-500), 0 0 0 6px rgba(91, 124, 250, .08); }
.mood-cell.is-empty { border: 1px dashed var(--border-strong); background: transparent; }
.mood-cell__emoji { font-size: 22px; line-height: 1; }
.mood-cell__day { font-size: var(--fs-11); color: var(--text-3); }
.mood-cell.is-today .mood-cell__day { color: var(--brand-600); font-weight: 600; }

.mood-picker { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: var(--s-1); }
.mood-pick {
  display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 8px 2px; min-width: 0;
  border: none; border-radius: var(--r-md); background: transparent; cursor: pointer;
  transition: transform .25s cubic-bezier(.34, 1.56, .64, 1), background .18s;
}
.mood-pick:hover { background: var(--bg-subtle); }
.mood-pick__emoji { font-size: 32px; line-height: 1; transition: transform .25s cubic-bezier(.34, 1.56, .64, 1); }
.mood-pick.is-on { background: var(--brand-50); }
.mood-pick.is-on .mood-pick__emoji { transform: scale(1.12); }
.mood-pick__label { font-size: var(--fs-11); color: var(--text-3); white-space: nowrap; }
.mood-pick.is-on .mood-pick__label { color: var(--brand-600); }
.mood-pick__more { text-align: center; margin-top: var(--s-2); }

/* 本周复盘入口 */
.review-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-4);
  padding: var(--s-3) var(--s-4);
  margin: 0 0 var(--s-5);
  cursor: pointer;
}
.review-banner__left { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.review-banner__title { font-weight: 650; color: var(--text-1); }
.review-banner__sub { font-size: var(--fs-12); color: var(--text-3); }
.review-banner__more { font-size: var(--fs-13); color: var(--brand-600); white-space: nowrap; }

/* 手机：概览条纵排，卡片去掉 hover 提示 */
@media (max-width: 767px) {
  .overview { flex-direction: column; gap: var(--s-3); padding-right: 0; }
  .overview__mood { margin-left: 0; width: 100%; }
  .overview__mood-input { flex: 1; width: auto; }
  .overview__settings { align-self: flex-end; margin-top: calc(var(--s-2) * -1); }
  .home-card { min-height: 0; }
  .home-card__more { opacity: 1; transform: none; }
  .week-mood__row { gap: 4px; }
  .mood-cell { width: 40px; height: 48px; }
  .mood-cell__emoji { font-size: 18px; }
  .mood-pick__emoji { font-size: 30px; }
  .mood-pick__label { font-size: 10px; }

  /* 手机：贴纸整体缩小，工具条更紧凑，提示条纵排 */
  .sticker { transform: translate(-50%, -50%) scale(.7); }
  .sticker-tools { top: calc(100% + 6px); gap: 0; padding: 2px; }
  .sticker-tools button { width: 24px; height: 24px; font-size: 13px; }
  .sticker-tip { flex-direction: column; align-items: flex-start; }
  .sticker-tip__actions { width: 100%; }
}
</style>