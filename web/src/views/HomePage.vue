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

        <div
          v-if="editing && selectedId === s.id"
          class="sticker-tools"
          :class="{ 'is-flip-x': s.x > 72, 'is-flip-y': s.y > 78 }"
          @pointerdown.stop
        >
          <button type="button" title="缩小" @click.stop="shrink(s)">－</button>
          <button type="button" title="逆时针旋转 15°" @click.stop="rotateBy(s, -15)">↺</button>
          <button type="button" title="顺时针旋转 15°" @click.stop="rotateBy(s, 15)">↻</button>
          <button type="button" title="放大" @click.stop="grow(s)">＋</button>
          <button type="button" class="is-del" title="删除" @click.stop="removeSticker(s)">删</button>
        </div>
      </div>
    </div>

    <div class="home-search">
      <RemoteSearch placeholder="搜全部：课程、待办、账目、日记…" :limit="6" />
    </div>

    <!-- 概览条：两行读完今天，低频操作收进 ⋯ -->
    <div class="overview">
      <div class="overview__main">
        <h1 class="overview__date">
          {{ dateText }}
          <span v-if="d.week" class="overview__week">· 第 {{ d.week }} 周<template v-if="d.weekTotal"> / 共 {{ d.weekTotal }} 周</template></span>
        </h1>
        <p class="overview__sub">{{ overviewText }}</p>
      </div>

      <div class="overview__tools">
        <button type="button" class="overview__icon" title="记心情" @click="moodPickerOpen = true">😊</button>
        <el-dropdown trigger="click" @command="onOverviewCmd">
          <button type="button" class="overview__icon" title="更多">⋯</button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="cards">管理板块</el-dropdown-item>
              <el-dropdown-item command="decor">{{ editing ? '完成装饰' : '装饰贴纸' }}</el-dropdown-item>
              <el-dropdown-item command="mood">记心情</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </div>

    <div v-if="editing" class="sticker-tip">
      <span>拖动贴纸摆放到喜欢的位置，点右上角「完成」退出</span>
      <div class="sticker-tip__actions">
        <el-button size="small" type="primary" @click="openAdd">＋ 添加贴纸</el-button>
        <el-popover :visible="emojiOpen" placement="bottom" :width="300" :teleported="false" trigger="click">
          <template #reference>
            <el-button size="small" @click.stop="emojiOpen = !emojiOpen">😀 表情</el-button>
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
        <el-button size="small" type="primary" @click="finishEdit">✓ 完成</el-button>
      </div>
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
      <div class="mood-note">
        <el-input v-model="moodInput" placeholder="补一句话（可不填）" @keyup.enter="saveMoodNote" />
        <el-button @click="saveMoodNote">只记这句</el-button>
      </div>
      <div class="mood-pick__more">
        <el-button text @click="go('/diary')">顺手写两句 →</el-button>
      </div>
    </el-dialog>

    <div class="home-grid">
      <!-- 今日日程（课程 + 待办混排） -->
      <HomeCardCell v-if="cardOn('agenda')" card-key="agenda" wide :order="orderOf('agenda')">
        <AgendaList />
      </HomeCardCell>

      <!-- 生活费 -->
      <HomeCardCell v-if="cardOn('wallet')" card-key="wallet" :order="orderOf('wallet')">
        <div class="card home-card" @click="go('/finance')">
          <div class="card__head">
            <span class="card__title"><el-icon><Wallet /></el-icon> 生活费</span>
            <span v-if="d.wallet?.level === 'red'" class="card__badge card__badge--danger">快花超了</span>
          </div>
          <div class="card__body">
            <template v-if="d.wallet?.limit">
              <div class="metric">
                <span class="metric__num">{{ d.wallet.remaining }}</span>
                <span class="metric__unit">元可用</span>
              </div>
              <p class="home-card__sub">本月已花 {{ d.wallet.spent }} / 预算 {{ d.wallet.limit }}</p>
              <el-progress class="home-card__bar" :percentage="walletPct" :color="levelColor(d.wallet?.level)" :stroke-width="6" :show-text="false" />
            </template>
            <template v-else>
              <div class="metric">
                <span class="metric__num">{{ d.wallet?.spent ?? 0 }}</span>
                <span class="metric__unit">元已花</span>
              </div>
              <p class="home-card__sub">还没设置本月预算</p>
            </template>
          </div>
          <div class="card__foot">
            <span v-if="d.walletTopCategories?.length" class="home-card__note truncate">
              大头 {{ d.walletTopCategories.map(c => `${c.category} ${c.amount}`).join(' · ') }}
            </span>
            <span v-else />
            <span class="card__link">查看财务 →</span>
          </div>
        </div>
      </HomeCardCell>

      <!-- 今日训练 -->
      <HomeCardCell v-if="cardOn('fitness')" card-key="fitness" :order="orderOf('fitness')">
        <div class="card home-card" @click="go('/fitness')">
          <div class="card__head">
            <span class="card__title"><el-icon><Basketball /></el-icon> 今日训练</span>
            <span v-if="d.training?.part === 'rest'" class="card__badge">休息日</span>
          </div>
          <div class="card__body">
            <div class="part-name" :class="{ rest: d.training?.part === 'rest' }">{{ d.training?.partName || '—' }}</div>
            <p class="home-card__sub">{{ d.training?.part === 'rest' ? '好好恢复，明天继续' : '去记录今天的组次重量' }}</p>
          </div>
          <div class="card__foot">
            <span />
            <span class="card__link">查看训练 →</span>
          </div>
        </div>
      </HomeCardCell>

      <!-- 今日饮食 -->
      <HomeCardCell v-if="cardOn('diet')" card-key="diet" :order="orderOf('diet')">
        <div class="card home-card" @click="go('/diet')">
          <div class="card__head">
            <span class="card__title"><el-icon><Food /></el-icon> 今日饮食</span>
            <span class="card__badge" :class="dietPct >= 100 ? 'card__badge--danger' : dietPct >= 85 ? 'card__badge--warn' : 'card__badge--ok'">{{ dietPct }}%</span>
          </div>
          <div class="card__body">
            <div class="diet-row">
              <div class="diet-col">
                <p class="diet-label">热量 kcal</p>
                <div class="metric">
                  <span class="metric__num">{{ d.diet?.calories ?? 0 }}</span>
                  <span class="metric__unit">/ {{ d.diet?.targetCalories ?? 0 }}</span>
                </div>
                <el-progress class="home-card__bar" :percentage="dietPct" :stroke-width="4" :show-text="false" :color="'var(--brand-500)'" />
              </div>
              <div class="diet-col diet-col--protein">
                <p class="diet-label">蛋白质 g</p>
                <div class="metric">
                  <span class="metric__num">{{ d.diet?.protein ?? 0 }}</span>
                  <span class="metric__unit">/ {{ d.diet?.targetProtein ?? 0 }}</span>
                </div>
                <el-progress class="home-card__bar" :percentage="proPct" :stroke-width="4" :show-text="false" :color="'var(--brand-500)'" />
              </div>
            </div>
          </div>
          <div class="card__foot">
            <span />
            <span class="card__link">查看饮食 →</span>
          </div>
        </div>
      </HomeCardCell>

      <!-- 今日习惯 -->
      <HomeCardCell v-if="cardOn('habits')" card-key="habits" :order="orderOf('habits')">
        <div class="card home-card" @click="go('/habits')">
          <div class="card__head">
            <span class="card__title"><el-icon><CircleCheck /></el-icon> 今日习惯</span>
            <span class="card__badge">{{ habitDoneCount }} / {{ d.habits?.length || 0 }}</span>
          </div>
          <div class="card__body">
            <div v-for="h in (d.habits || []).slice(0, 3)" :key="h.id" class="habit-line" @click.stop="toggleHabit(h)">
              <span class="habit-dot" :class="{ on: h.checked }" />
              <span class="flex-1 truncate">{{ h.name }}</span>
              <span class="habit-state" :class="{ on: h.checked }">{{ h.checked ? '已打卡' : '未打卡' }}</span>
            </div>
            <p v-if="!d.habits?.length" class="muted">还没设置习惯</p>
          </div>
          <div class="card__foot">
            <span />
            <span class="card__link">查看习惯 →</span>
          </div>
        </div>
      </HomeCardCell>

      <!-- 家人 -->
      <HomeCardCell v-if="cardOn('mom')" card-key="mom" :order="orderOf('mom')">
        <div class="card home-card" @click="go('/family/' + encodeURIComponent(d.mom?.family?.length ? d.mom.family[0].member : (d.mom?.member || '妈妈')))">
          <div class="card__head">
            <span class="card__title"><el-icon><UserFilled /></el-icon> 家人今天</span>
          </div>
          <div class="card__body">
            <div v-if="(d.mom?.family?.length || 0) > 1" class="stack" style="gap: 6px">
              <div v-for="f in d.mom.family" :key="f.member" class="row-between family-line">
                <span class="truncate">{{ f.member }}</span>
                <span class="habit-state" :class="{ on: f.peace }">{{ f.peace ? '已报平安' : '未报平安' }}</span>
              </div>
            </div>
            <div v-else class="mom-grid">
              <div class="mom-cell">
                <span class="lamp" :class="medDone === 'done' ? 'on' : medDone === 'partial' ? 'warn' : ''">药</span>
                <span class="mom-cell__label">吃药</span>
                <span class="mom-cell__state">{{ medDone === 'done' ? '已吃' : medDone === 'partial' ? '部分' : '未到' }}</span>
              </div>
              <div class="mom-cell">
                <span class="lamp" :class="d.mom?.metricsRecorded ? 'on' : ''">健</span>
                <span class="mom-cell__label">血压</span>
                <span class="mom-cell__state">{{ d.mom?.metricsRecorded ? '已录' : '未录' }}</span>
              </div>
              <div class="mom-cell">
                <span class="lamp" :class="d.mom?.peace ? 'on' : ''">安</span>
                <span class="mom-cell__label">平安</span>
                <span class="mom-cell__state">{{ d.mom?.peace ? '已报' : '未报' }}</span>
              </div>
            </div>
          </div>
          <div class="card__foot">
            <span />
            <span class="card__link">查看家人 →</span>
          </div>
        </div>
      </HomeCardCell>

      <!-- 番茄钟 -->
      <HomeCardCell v-if="cardOn('pomo')" card-key="pomo" :order="orderOf('pomo')">
        <div class="card home-card" @click="go('/focus')">
          <div class="card__head">
            <span class="card__title"><el-icon><Timer /></el-icon> 专注</span>
          </div>
          <div class="card__body">
            <div class="metric">
              <span class="metric__num">{{ d.pomodoro?.count ?? 0 }}</span>
              <span class="metric__unit">段</span>
            </div>
            <p class="home-card__sub">今天累计 {{ d.pomodoro?.minutes ?? 0 }} 分钟</p>
          </div>
          <div class="card__foot">
            <span />
            <span class="card__link">开始专注 →</span>
          </div>
        </div>
      </HomeCardCell>

      <!-- 游戏时间 -->
      <HomeCardCell v-if="cardOn('game')" card-key="game" :order="orderOf('game')">
        <div class="card home-card" @click="go('/game')">
          <div class="card__head">
            <span class="card__title"><el-icon><VideoPlay /></el-icon> 游戏时间</span>
            <span v-if="d.game?.over" class="card__badge card__badge--danger">已超时</span>
          </div>
          <div class="card__body">
            <div class="metric">
              <span class="metric__num">{{ d.game?.played ?? 0 }}</span>
              <span class="metric__unit">分钟</span>
            </div>
            <p class="home-card__sub">今日预算 {{ d.game?.budget ?? 0 }} 分钟</p>
            <el-progress class="home-card__bar" :percentage="gamePct" :color="d.game?.over ? 'var(--danger-500)' : 'var(--brand-500)'" :stroke-width="6" :show-text="false" />
          </div>
          <div class="card__foot">
            <span />
            <span class="card__link">查看记录 →</span>
          </div>
        </div>
      </HomeCardCell>

      <!-- 今日单曲（收藏） -->
      <HomeCardCell v-if="cardOn('playlist')" card-key="playlist" :order="orderOf('playlist')">
        <div class="card home-card">
          <div class="card__head">
            <span class="card__title"><el-icon><Headset /></el-icon> 今日单曲</span>
            <span v-if="playlist?.play_count" class="card__badge">听过 {{ playlist.play_count }} 次</span>
          </div>
          <div class="card__body" @click="go('/collections')">
            <template v-if="playlist">
              <div class="playlist-title truncate">{{ playlist.title }}</div>
              <p class="home-card__sub">{{ playlist.subtitle || '未填歌手' }}</p>
            </template>
            <div v-else class="playlist-empty">
              <p class="muted">还没有收藏</p>
            </div>
          </div>
          <div class="card__foot">
            <span />
            <span v-if="playlist && !playedToday" class="card__link" @click.stop="playToday">今天还没听 · 记一次</span>
            <span v-else class="card__link" @click.stop="go('/collections')">查看收藏 →</span>
          </div>
        </div>
      </HomeCardCell>
    </div>

    <!-- 本周心情：标准卡片，低频信息排在卡片流之后 -->
    <div class="card week-mood">
      <div class="card__head">
        <span class="card__title">本周心情</span>
        <span class="card__badge">{{ todayMood ? '今天已记录' : '点今天选一个' }}</span>
      </div>
      <div class="card__body">
        <div class="week-mood__row">
          <button
            v-for="m in weekMood"
            :key="m.date"
            type="button"
            class="mood-cell"
            :class="{ 'is-today': m.today, 'is-empty': !m.mood }"
            :aria-label="m.mood ? `周${m.label} ${MOOD_LABELS[m.mood - 1]}` : `周${m.label} 未记录`"
            @click="m.today && (moodPickerOpen = true)"
          >
            <span class="mood-cell__emoji">{{ m.mood ? MOOD_EMOJIS[m.mood - 1] : (m.today ? '＋' : '·') }}</span>
            <span class="mood-cell__day">周{{ m.label }}</span>
          </button>
        </div>
      </div>
    </div>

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
import { ref, reactive, computed, provide, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Wallet, Basketball, Food, CircleCheck,
  UserFilled, Timer, VideoPlay, Setting, Headset
} from '@element-plus/icons-vue'
import { get, post, put, patch, del } from '../api'
import { useSettingsStore } from '../stores/settings'
import DropUpload from '../components/DropUpload.vue'
import AgendaList from '../components/AgendaList.vue'
import RemoteSearch from '../components/RemoteSearch.vue'

import HomeCardCell from '../components/HomeCardCell.vue'
import { compressSticker } from '../utils/sticker-image.js'

const router = useRouter()
const d = ref({})
const moodInput = ref('')

// ---- 本周心情贴纸 ----
const MOOD_EMOJIS = ['😭', '😢', '😕', '😐', '🙂', '😄', '🤩']
const MOOD_LABELS = ['很难受', '低落', '有点闷', '平静', '不错', '开心', '超棒']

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

async function loadMood() {
  moodCurve.value = await get('/api/diary/mood-curve')
}

async function pickMood(m) {
  await patch('/api/diary/mood', { mood: m })
  const note = moodInput.value.trim()
  if (note) await post('/api/dashboard/mood', { content: note, mood: m })
  moodInput.value = ''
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
    await ElMessageBox.confirm('删除这个贴纸？', '确认', { type: 'warning' })
  } catch { return }
  try {
    await del(`/api/stickers/${s.id}`)
    selectedId.value = null
    await loadStickers()
    ElMessage.success('已删除')
  } catch {
    ElMessage.error('删除失败')
  }
}


const walletPct = computed(() => (d.value.wallet?.limit ? Math.min(100, Math.round(d.value.wallet.spent / d.value.wallet.limit * 100)) : 0))
const dietPct = computed(() => (d.value.diet?.targetCalories ? Math.min(100, Math.round(d.value.diet.calories / d.value.diet.targetCalories * 100)) : 0))
const proPct = computed(() => (d.value.diet?.targetProtein ? Math.min(100, Math.round(d.value.diet.protein / d.value.diet.targetProtein * 100)) : 0))
const gamePct = computed(() => (d.value.game?.budget ? Math.min(100, Math.round(d.value.game.played / d.value.game.budget * 100)) : 0))
const medDone = computed(() => d.value.mom?.medStatus || 'none')
const habitDoneCount = computed(() => (d.value.habits || []).filter(h => h.checked).length)

const dateText = computed(() => String(d.value.date || '今天').replace('星期', '周'))

const overviewText = computed(() => {
  const parts = []
  const n = d.value.courses?.list?.length || 0
  if (n) parts.push(`今天 ${n} 节课`)
  else if (d.value.courses) parts.push('今天没课')
  const t = d.value.todos?.length || 0
  if (t) parts.push(`${t} 个待办`)
  const over = (d.value.todos || []).filter(x => x.deltaHours != null && x.deltaHours > 0).length
  if (d.value.courses) parts.push(`${over} 条逾期`)
  const h = (d.value.habits || []).filter(x => x.checked).length
  if (h) parts.push(`${h} 个习惯已打卡`)
  return parts.length ? parts.join('，') : '今天还没有安排，慢慢来'
})

function onOverviewCmd(cmd) {
  if (cmd === 'cards') cardsOpen.value = true
  else if (cmd === 'decor') editing.value ? finishEdit() : startEdit()
  else if (cmd === 'mood') moodPickerOpen.value = true
}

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
  { key: 'agenda', name: '今日日程' },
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
const cardOrder = ref([])

function parseOrder(raw) {
  let arr = raw
  if (typeof raw === 'string') {
    try { arr = JSON.parse(raw) } catch { arr = [] }
  }
  return Array.isArray(arr) ? arr : []
}

function loadHomeCards() {
  let map = {}
  try { map = JSON.parse(st.s.homeCards || '{}') } catch { map = {} }
  for (const c of cardList) cardVisible[c.key] = map[c.key] !== false

  const keys = cardList.map(c => c.key)
  const kept = []
  for (const k of parseOrder(st.s.homeCardOrder)) {
    if (keys.includes(k) && !kept.includes(k)) kept.push(k)
  }
  for (const k of keys) if (!kept.includes(k)) kept.push(k)
  cardOrder.value = kept
}
function cardOn(key) { return cardVisible[key] !== false }
function orderOf(key) {
  const i = cardOrder.value.indexOf(key)
  return i < 0 ? cardList.length : i
}
const visibleNormal = computed(() => cardOrder.value.filter(k => k !== 'agenda' && cardOn(k)))
function spanOf(key) {
  const arr = visibleNormal.value
  return arr.length % 3 === 2 && arr[arr.length - 1] === key ? 2 : 1
}

const dragState = reactive({ key: '', over: '' })

function onDragStart(key, e) {
  dragState.key = key
  dragState.over = ''
  try {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', key)
  } catch { /* 忽略 */ }
}
function onDragOver(key) {
  if (dragState.key && dragState.key !== key) dragState.over = key
}
function onDragLeave(key) {
  if (dragState.over === key) dragState.over = ''
}
function onDragEnd() {
  dragState.key = ''
  dragState.over = ''
}
async function onDrop(key) {
  const from = dragState.key
  dragState.key = ''
  dragState.over = ''
  if (!from || from === key) return
  const i = cardOrder.value.indexOf(from)
  const j = cardOrder.value.indexOf(key)
  if (i < 0 || j < 0) return
  const prev = cardOrder.value.slice()
  const next = cardOrder.value.slice()
  ;[next[i], next[j]] = [next[j], next[i]]
  cardOrder.value = next
  try {
    await st.save({ homeCardOrder: JSON.stringify(next) })
  } catch {
    cardOrder.value = prev
    ElMessage.error('顺序没保存成功')
  }
}

provide('homeCardDrag', {
  state: dragState,
  start: onDragStart,
  over: onDragOver,
  leave: onDragLeave,
  drop: onDrop,
  end: onDragEnd,
  spanOf
})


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
  await Promise.allSettled([loadMood(), loadPlaylist(), loadStickers()])
}

async function saveMoodNote() {
  if (!moodInput.value.trim()) return ElMessage.warning('写一句再记')
  await post('/api/dashboard/mood', { content: moodInput.value, mood: todayMood.value ?? 4 })
  moodPickerOpen.value = false
  ElMessage.success('已记下今天的心情')
  await load()
}


async function toggleHabit(h) {
  await post(`/api/todo/habits/${h.id}/check`, {})
  load()
}

onMounted(load)
</script>

<style scoped>
.home { position: relative; }
.home-search { max-width: 440px; margin-bottom: var(--s-4); }

/* 装饰贴纸层 */
.sticker-layer {
  position: absolute;
  inset: 0;
  z-index: 10;
  pointer-events: none;
}
.sticker-layer.editing {
  z-index: 62;
  pointer-events: none;
  touch-action: none;
}
/* 新增：只有贴纸本体接收点击 */
.sticker-layer.editing .sticker { pointer-events: auto; }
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
.sticker-tools.is-flip-x { left: auto; right: 0; transform: none; }
.sticker-tools.is-flip-y { top: auto; bottom: calc(100% + 10px); }
.home.is-editing .overview { position: relative; z-index: 60; }
.sticker-tip {
  position: relative;
  z-index: 70;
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

/* 概览条：两行 */
.overview {
  display: flex;
  align-items: flex-start;
  gap: var(--s-3);
  margin-bottom: var(--s-5);
  padding-right: 52px;
}
.overview__main { flex: 1; min-width: 0; }
.overview__date {
  margin: 0;
  font-size: var(--fs-18);
  font-weight: 650;
  letter-spacing: -.01em;
  color: var(--text-1);
  display: flex;
  align-items: baseline;
  gap: 6px;
  flex-wrap: wrap;
}
.overview__week { font-size: var(--fs-12); font-weight: 500; color: var(--text-3); }

.overview__sub { margin: 4px 0 0; font-size: var(--fs-12); color: var(--text-3); }
.overview__tools { display: flex; align-items: center; gap: var(--s-1); flex-shrink: 0; }
.overview__icon {
  width: 32px; height: 32px;
  display: inline-flex; align-items: center; justify-content: center;
  border: 1px solid transparent; border-radius: var(--r-sm);
  background: transparent; color: var(--text-2);
  font-size: 16px; line-height: 1;
  cursor: pointer;
  transition: background var(--t-fast), border-color var(--t-fast);
}
.overview__icon:hover { background: var(--bg-subtle); border-color: var(--border); }

/* 卡片网格：3 列 → 平板 2 列 → 手机 1 列 */
.home-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--s-4);
}
@media (min-width: 768px) and (max-width: 1199px) {
  .home-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 767px) {
  .home-grid { grid-template-columns: 1fr; gap: var(--s-3); }
}
.home-card {
  height: 100%;
  display: flex;
  flex-direction: column;
  cursor: pointer;
  transition: border-color var(--t-fast);
}
.home-card:hover { border-color: var(--brand-200); }
.home-card__sub {
  margin: 4px 0 0;
  font-size: var(--fs-12);
  color: var(--text-3);
}
.home-card__bar { margin-top: var(--s-3); }
.home-card__note { min-width: 0; }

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
.playlist-title { font-size: var(--fs-18); font-weight: 650; color: var(--text-1); }
.playlist-empty { display: flex; align-items: center; justify-content: center; min-height: 44px; }

.diet-row { display: flex; align-items: flex-start; gap: var(--s-4); }
.diet-col { flex: 1; min-width: 0; }
.diet-col--protein { max-width: 150px; }
.diet-label { margin: 0 0 4px; font-size: var(--fs-12); color: var(--text-3); }

.habit-line {
  display: flex;
  align-items: center;
  gap: var(--s-2);
  padding: 6px 0;
  font-size: var(--fs-13);
  border-bottom: 1px solid var(--border);
  cursor: pointer;
}
.habit-line:last-child { border-bottom: none; }
.habit-dot {
  width: 6px; height: 6px; border-radius: 50%;
  background: var(--border-strong); flex-shrink: 0;
  transition: background var(--t-fast);
}
.habit-dot.on { background: var(--ok-500); }
.habit-state { font-size: var(--fs-12); color: var(--text-3); }
.habit-state.on { color: var(--ok-500); font-weight: 600; }

.mom-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--s-2); }
.mom-cell { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: var(--s-2) 0; }
.mom-cell__label { font-size: var(--fs-12); color: var(--text-3); }
.mom-cell__state { font-size: var(--fs-12); font-weight: 600; color: var(--text-2); }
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

/* 本周心情卡 */
.week-mood { margin-top: var(--s-4); }
.week-mood__row {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: var(--s-2);
  max-width: 560px;
}
.mood-cell {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  min-width: 0; height: 44px;
  border: 1px solid transparent; border-radius: var(--r-sm);
  background: var(--bg-subtle); color: var(--text-3);
  cursor: default;
  transition: background var(--t-fast), border-color var(--t-fast);
}
.mood-cell:not(.is-empty) { background: var(--brand-50); color: var(--brand-600); }
.mood-cell.is-today { cursor: pointer; box-shadow: 0 0 0 2px var(--brand-500); }
.mood-cell.is-empty.is-today {
  background: transparent;
  border: 1.5px dashed var(--brand-300);
}
.mood-cell__emoji { font-size: 18px; line-height: 1; }
.mood-cell__day { font-size: var(--fs-11); }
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
.mood-note { display: flex; align-items: center; gap: var(--s-2); margin-top: var(--s-3); }
.mood-note .el-input { flex: 1; }
.mood-pick__more { text-align: center; margin-top: var(--s-2); }


/* 手机：概览条纵排，卡片去掉 hover 提示 */
@media (max-width: 767px) {
  .overview { padding-right: 52px; }
  .overview__date { font-size: var(--fs-16); }
  .overview__icon { width: 44px; height: 44px; }
  .home-card { min-height: 0; }

  .week-mood__row { gap: var(--s-1); max-width: none; }
  .mood-cell { height: 44px; }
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