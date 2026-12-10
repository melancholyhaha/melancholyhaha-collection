<template>
  <div class="family-page">
    <PageHeader :title="`${memberLabel} · 健康关怀`">
      <template #badge>
        <span class="pill" :class="peace.peace ? 'pill--ok' : 'pill--warn'">
          {{ peace.peace ? '今日已报平安' : '今日待报平安' }}
        </span>
      </template>
    </PageHeader>

    <RemoteSearch class="page-search" placeholder="搜索成员、药物、健康或联系人" scope="family" />

    <!-- 一键报平安 -->
    <section class="card peace-card">
      <div class="card-title">
        <span>一键报平安</span>
        <span class="muted">{{ peace.date || '今天' }}</span>
      </div>
      <div class="peace-row">
        <el-input
          v-model="peaceForm.note"
          class="peace-input"
          maxlength="60"
          :disabled="peace.peace"
          placeholder="今天感觉怎么样？报个平安…"
        />
        <el-button type="primary" class="peace-btn" :disabled="peace.peace" @click="reportPeace">
          {{ peace.peace ? '今天已报平安' : '报平安' }}
        </el-button>
      </div>
      <div class="peace-metrics">
        <label class="peace-field">
          <span class="peace-field__label">睡眠</span>
          <el-input-number v-model="peaceForm.sleep" :min="0" :max="16" :step="0.5" :controls="false" />
          <span class="unit">小时</span>
        </label>
        <label class="peace-field">
          <span class="peace-field__label">运动</span>
          <el-input-number v-model="peaceForm.exercise" :min="0" :max="600" :step="10" :controls="false" />
          <span class="unit">分钟</span>
        </label>
        <label class="peace-field">
          <span class="peace-field__label">心情</span>
          <el-input-number v-model="peaceForm.mood" :min="1" :max="5" :step="1" :controls="false" />
          <span class="unit">/ 5</span>
        </label>
      </div>
      <p v-if="peace.peace && peace.note" class="peace-note">{{ peace.note }}</p>
    </section>

    <!-- 家人 -->
    <section class="card">
      <div class="card-title">
        <span>家人</span>
        <span class="muted">共 {{ familyMembers.length }} 位</span>
      </div>
      <el-row :gutter="12">
        <el-col v-for="m in filteredMembers" :key="m" :xs="24" :sm="12" :md="8">
          <router-link :to="`/family/${encodeURIComponent(m)}`" class="card-list__item family-item">
            <span class="family-avatar">{{ m.slice(0, 1) }}</span>
            <span class="flex-1">
              <span class="family-name truncate">{{ m }}</span>
              <span class="family-sub muted">
                {{ m === member ? (peace.peace ? '今日已报平安' : '今天还没有报平安') : '点击查看健康档案' }}
              </span>
            </span>
            <span
              class="pill"
              :class="m === member ? (peace.peace ? 'pill--ok' : 'pill--warn') : ''"
            >
              {{ m === member ? (peace.peace ? '已报平安' : '待报平安') : '查看' }}
            </span>
          </router-link>
        </el-col>
      </el-row>
    </section>

    <!-- 吃药 -->
    <section class="card">
      <div class="card-title">
        <span>今日吃药</span>
        <span class="muted" v-if="medWeek.compliance?.rate == null">本周还没有用药记录</span>
        <span class="muted" v-else>本周依从率 {{ medWeek.compliance.rate }}% · 漏服 {{ medWeek.compliance.missed ?? 0 }} 次</span>
      </div>
      <EmptyState
        v-if="!filteredMeds.length"
        icon="FirstAidKit"
        title="还没有设置药物"
        description="先添加一种药和每天的用药时间点"
      >
        <el-button type="primary" @click="focusMedForm">添加药物</el-button>
      </EmptyState>
      <div v-for="m in filteredMeds" :key="m.id" class="med-row">
        <div class="med-name">{{ m.name }}<span class="med-dose">{{ m.dose }}</span></div>
        <div v-for="s in m.slots" :key="s.time" class="med-slot" :class="s.status">
          <span class="med-time">{{ s.time }}</span>
          <span class="pill" :class="s.status === 'taken' ? 'pill--ok' : ''">{{ s.status === 'taken' ? '已吃' : '待吃' }}</span>
          <el-button v-if="s.status !== 'taken'" type="primary" size="small" @click="takeMed(m, s)">已吃</el-button>
        </div>
        <el-button text type="danger" size="small" @click="delMed(m)">删除药</el-button>
      </div>
      <div class="med-add">
        <el-input ref="medNameRef" v-model="medForm.name" placeholder="药名" style="width: 160px" />
        <el-input v-model="medForm.dose" placeholder="剂量（如 5mg）" style="width: 130px" />
        <el-select v-model="medForm.times" multiple placeholder="时间点" style="width: 220px">
          <el-option v-for="t in ['06:00','07:00','08:00','11:00','12:00','17:00','18:00','20:00','21:00']" :key="t" :label="t" :value="t" />
        </el-select>
        <el-button type="primary" @click="addMed">添加药物</el-button>
      </div>
    </section>

    <!-- 健康指标录入 -->
    <section class="card">
      <div class="card-title">
        <span>记录健康指标</span>

      </div>
      <div class="vital-form">
        <div class="vital-item">
          <label>血压（收缩/舒张）</label>
          <div class="vital-input">
            <el-input v-model="vital.bp" placeholder="如 135/85" size="large" @focus="focusField = 'bp'" />
            <VoiceInput  circle @result="t => onVoice(t, 'bp')" />
          </div>
        </div>
        <div class="vital-item">
          <label>血糖（mmol/L）</label>
          <div class="vital-input">
            <el-input v-model="vital.sugar" placeholder="如 6.5" size="large" />
            <VoiceInput  circle @result="t => onVoice(t, 'sugar')" />
          </div>
        </div>
        <div class="vital-item">
          <label>心率（次/分）</label>
          <div class="vital-input">
            <el-input v-model="vital.heart" placeholder="如 76" size="large" />
            <VoiceInput  circle @result="t => onVoice(t, 'heart')" />
          </div>
        </div>
        <el-date-picker v-model="vital.date" type="date" value-format="YYYY-MM-DD" size="large" style="width: 170px" />
        <el-button type="primary" size="large" @click="saveVitals">保存记录</el-button>
      </div>
    </section>

    <!-- 健康趋势 -->
    <el-row :gutter="16">
      <el-col :xs="24" :sm="12" :md="12">
        <section class="card chart-card">
          <div class="card-title">
            <span>血压趋势</span>
            <span class="muted">mmHg</span>
          </div>
          <div ref="bpChartRef" class="chart" />
        </section>
      </el-col>
      <el-col :xs="24" :sm="12" :md="12">
        <section class="card chart-card">
          <div class="card-title">
            <span>血糖 / 心率趋势</span>
            <el-radio-group v-model="shMode" size="small" @change="renderSugarHeartChart(lastMetricRows)">
              <el-radio-button value="sugar">血糖</el-radio-button>
              <el-radio-button value="heart">心率</el-radio-button>
            </el-radio-group>
          </div>
          <div ref="shChartRef" class="chart" />
        </section>
      </el-col>
    </el-row>

    <!-- 体检报告 -->
    <section class="card">
      <div class="card-title">
        <span>体检报告存档</span>
        <span class="muted">拍照存档，随时翻看</span>
      </div>
      <div class="photo-add">
        <DropUpload accept="image/*" @file="onPhotoFile" style="min-width: 260px" />
        <el-input v-model="photoNote" placeholder="备注（如 2026 年度体检）" style="width: 220px" />
        <el-button type="primary" :disabled="!photoDataUrl" @click="uploadPhoto">上传存档</el-button>
      </div>
      <EmptyState
        v-if="!photos.length"
        icon="Picture"
        title="还没有体检报告"
        description="拍照或选择图片存档，之后随时翻看"
      />
      <div v-else class="photo-list">
        <div v-for="p in photos" :key="p.id" class="photo-item">
          <img :src="`/${p.file}`" />
          <div class="photo-note">{{ p.note }}<br />{{ p.date }}</div>
          <el-button text type="danger" size="small" @click="delPhoto(p)">删除</el-button>
        </div>
      </div>
    </section>

    <!-- 复诊/疫苗提醒 -->
    <section class="card">
      <div class="card-title">
        <span>复诊 / 拿药 / 疫苗提醒</span>
      </div>
      <div class="med-add">
        <el-input v-model="apptForm.title" placeholder="事项（如：心内科复诊）" style="width: 220px" />
        <el-date-picker v-model="apptForm.at" type="datetime" value-format="YYYY-MM-DD HH:mm" format="YYYY-MM-DD HH:mm" placeholder="日期时间" style="width: 200px" />
        <el-button type="primary" @click="addAppt">添加提醒</el-button>
      </div>
      <EmptyState
        v-if="!appointments.length"
        icon="Calendar"
        title="还没有提醒"
        description="添加复诊、拿药或疫苗时间，到点会提醒"
      />
      <template v-else>
        <div v-for="a in appointments" :key="a.id" class="line-item">
          <span class="flex-1 truncate">{{ a.title }}</span>
          <span class="pill">{{ a.rule?.times?.[0] || a.rule?.at || '' }}</span>
          <el-button text type="danger" size="small" @click="delAppt(a)">删除</el-button>
        </div>
      </template>
    </section>

    <!-- 紧急联系人 + 步数睡眠 -->
    <el-row :gutter="16" class="family-bottom">
      <el-col :xs="24" :sm="12" :md="12">
        <section class="card">
          <div class="card-title">
            <span>紧急联系人</span>
          </div>
          <div v-for="c in contacts" :key="c.id" class="line-item">
            <span class="flex-1 truncate">{{ c.name }}（{{ c.phone }}）</span>
            <el-button size="small" round @click="copyPhone(c.phone)">复制号码</el-button>
            <a :href="`tel:${c.phone}`"><el-button type="danger" size="small" round>拨打</el-button></a>
            <el-button text type="danger" size="small" @click="delContact(c)">删除</el-button>
          </div>
          <p v-if="!contacts.length" class="muted">还没有紧急联系人，添加后可直接拨号</p>
          <div class="med-add contact-add">
            <el-input v-model="contactForm.name" placeholder="姓名" />
            <el-input v-model="contactForm.phone" placeholder="电话" />
            <el-button type="primary" @click="addContact">添加</el-button>
          </div>
        </section>
      </el-col>
      <el-col :xs="24" :sm="12" :md="12">
        <section class="card">
          <div class="card-title">
            <span>步数 / 睡眠</span>
            <span class="muted">手动填也行</span>
          </div>
          <div class="steps-rows">
            <div class="steps-row">
              <el-date-picker v-model="stepsForm.date" type="date" value-format="YYYY-MM-DD" />
              <el-button type="primary" @click="saveSteps">保存</el-button>
            </div>
            <div class="steps-row">
              <el-input-number v-model="stepsForm.steps" :min="0" :max="60000" :step="500" placeholder="步数" />
              <el-input-number v-model="stepsForm.sleep_hours" :min="0" :max="16" :step="0.5" placeholder="睡眠h" />
            </div>
          </div>
          <DataList :rows="stepsRows" row-key="id" empty-text="还没有步数记录">
            <el-table-column prop="date" label="日期" width="110" />
            <el-table-column prop="steps" label="步数" width="90" />
            <el-table-column prop="sleep_hours" label="睡眠" width="80" />
            <template #card="{ row }">
              <div class="row-between">
                <span class="muted">{{ row.date }}</span>
                <span class="stat-num">{{ row.steps }}<span class="unit">步</span></span>
              </div>
              <div class="muted">睡眠 {{ row.sleep_hours }} 小时</div>
            </template>
          </DataList>
        </section>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onUnmounted, nextTick, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import * as echarts from 'echarts'
import { get, post, put, del } from '../api'
import { useNoticeStore } from '../stores/notice'
import { useSettingsStore } from '../stores/settings'
import { toMemberArray } from '../utils/member'
import { chartColors, chartBase, chartAxis, onThemeChange, THEME_EVENT } from '../utils/chart-theme'
import PageHeader from '../components/PageHeader.vue'
import EmptyState from '../components/EmptyState.vue'
import RemoteSearch from '../components/RemoteSearch.vue'
import { matchKeyword } from '../utils/filter.js'
import DataList from '../components/DataList.vue'
import VoiceInput from '../components/VoiceInput.vue'
import DropUpload from '../components/DropUpload.vue'
import { todayLocal } from '../utils/date'

const route = useRoute()
const notice = useNoticeStore()
const settings = useSettingsStore()
const member = computed(() => decodeURIComponent(route.params.member || '妈妈'))
// 路由里可能是成员 id（/family/1），展示时换成家人昵称
const memberLabel = computed(() => {
  const raw = member.value
  if (/^\d+$/.test(raw)) {
    const list = toMemberArray(settings.s.familyMembers)
    const hit = list[Number(raw) - 1]
    if (hit) return hit
  }
  return raw
})
const familyMembers = computed(() => {
  const list = toMemberArray(settings.s.familyMembers)
  return list.length ? list : [member.value]
})
const peace = ref({ peace: false, note: '', date: null })
const peaceForm = reactive({ note: '', sleep: null, exercise: null, mood: null })
const medWeek = ref({ todayMeds: [], compliance: {} })
const medForm = reactive({ name: '', dose: '', times: [] })
const medNameRef = ref(null)
function focusMedForm() {
  medNameRef.value?.focus?.()
  document.querySelector('.med-add')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}
const vital = reactive({ bp: '', sugar: '', heart: '', date: todayLocal() })
const focusField = ref('bp')
const photos = ref([])
const kw = ref('')
const filteredMembers = computed(() => {
  const k = kw.value
  return k ? familyMembers.value.filter(m => String(m).toLowerCase().includes(k.toLowerCase())) : familyMembers.value
})
const filteredMeds = computed(() => (medWeek.value.todayMeds || []).filter(m => matchKeyword(m, kw.value, ['name', 'dose'])))
const filteredAppts = computed(() => appointments.value.filter(a => matchKeyword(a, kw.value, ['title', 'note', 'at'])))
const filteredContacts = computed(() => contacts.value.filter(c => matchKeyword(c, kw.value, ['name', 'phone'])))
const photoDataUrl = ref('')
const photoNote = ref('')
const apptForm = reactive({ title: '', at: '' })
const appointments = ref([])

const contacts = ref([])
const contactForm = reactive({ name: '', phone: '' })
const stepsForm = reactive({ date: todayLocal(), steps: null, sleep_hours: null })
const stepsRows = ref([])
let bpChart = null
let shChart = null
const bpChartRef = ref(null)
const shChartRef = ref(null)
const shMode = ref('sugar')
let lastMetricRows = []

// 语音识别文本 → 填入对应字段
function onVoice(text, field) {
  import('../utils/voice-parse.js').then(({ extractBp, extractNumber }) => {
    if (field === 'bp') {
      const bp = extractBp(text)
      if (bp) { vital.bp = `${bp.sys}/${bp.dia}`; return }
    }
    const n = extractNumber(text)
    if (n != null) vital[field] = String(n)
    else ElMessage.warning('没听清数字，请再说一遍')
  })
}

async function loadAll() {
  const q = `member=${encodeURIComponent(member.value)}`
  peace.value = await get(`/api/mom/peace/today?${q}`)
  medWeek.value = await get(`/api/mom/med-logs/week?${q}`)
  photos.value = await get(`/api/mom/photos?${q}`)
  appointments.value = (await get('/api/reminders')).filter(r => r.type === 'custom')
  contacts.value = await get(`/api/mom/contacts?${q}`)
  stepsRows.value = await get(`/api/mom/steps?${q}`)
  await loadMetrics()
}

async function loadMetrics() {
  const rows = await get(`/api/mom/metrics?member=${encodeURIComponent(member.value)}`)
  lastMetricRows = rows
  await nextTick()
  renderBpChart(rows)
  renderSugarHeartChart(rows)
}

function renderBpChart(rows) {
  if (!bpChartRef.value) return
  if (!bpChart) bpChart = echarts.init(bpChartRef.value)
  const c = chartColors()
  const base = chartBase()
  const pick = kind => rows.filter(r => r.kind === kind).map(r => ({
    value: r.value,
    itemStyle: r.abnormal ? { color: c.series[3] } : undefined,
    symbolSize: r.abnormal ? 10 : 6
  }))
  const hasData = rows.some(r => r.kind === 'bp_sys' || r.kind === 'bp_dia')
  bpChart.setOption({
    ...base,
    color: [c.series[0], c.series[2]],
    tooltip: { ...base.tooltip, trigger: 'axis' },
    legend: { data: ['收缩压', '舒张压'], top: 0, itemWidth: 14, itemHeight: 8, textStyle: { color: c.text, fontSize: 12 } },
    grid: { left: 8, right: 12, top: 34, bottom: 4, containLabel: true },
    xAxis: { type: 'category', data: [...new Set(rows.map(r => r.date))].sort(), ...chartAxis() },
    yAxis: {
      type: 'value', min: 50, max: 200, interval: 30,
      name: 'mmHg', nameTextStyle: { color: c.text, fontSize: 11 },
      ...chartAxis()
    },
    series: [
      {
        name: '收缩压', type: 'line', data: pick('bp_sys'), smooth: true,
        areaStyle: { color: c.seriesSoft[0] },
        markArea: {
          silent: true,
          itemStyle: { color: c.seriesSoft[1] },
          data: [[{ yAxis: 90 }, { yAxis: 140 }]]
        }
      },
      { name: '舒张压', type: 'line', data: pick('bp_dia'), smooth: true },
      ...(hasData ? [] : [{ name: '空态', type: 'line', data: [], silent: true }])
    ],
    graphic: hasData ? [] : [{
      type: 'text', left: 'center', top: 'middle', silent: true,
      style: { text: '本周还没有血压记录', fill: c.text, fontSize: 13 }
    }]
  }, true)
  bpChart.resize()
}

function renderSugarHeartChart(rows) {
  if (!shChartRef.value) return
  if (!shChart) shChart = echarts.init(shChartRef.value)
  const c = chartColors()
  const base = chartBase()
  const isSugar = shMode.value === 'sugar'
  const kind = isSugar ? 'sugar' : 'heart'
  const data = rows.filter(r => r.kind === kind).map(r => ({
    value: r.value,
    itemStyle: r.abnormal ? { color: c.series[3] } : undefined,
    symbolSize: r.abnormal ? 10 : 6
  }))
  const hasData = rows.some(r => r.kind === kind)
  shChart.setOption({
    ...base,
    color: [c.series[isSugar ? 0 : 2]],
    tooltip: { ...base.tooltip, trigger: 'axis' },
    legend: { show: false },
    grid: { left: 8, right: 8, top: 34, bottom: 4, containLabel: true },
    xAxis: { type: 'category', data: [...new Set(rows.map(r => r.date))].sort(), ...chartAxis() },
    yAxis: {
      type: 'value',
      min: isSugar ? 0 : 40,
      max: isSugar ? 15 : 140,
      interval: isSugar ? 3 : 20,
      name: isSugar ? 'mmol/L' : 'bpm',
      nameTextStyle: { color: c.text, fontSize: 11 },
      ...chartAxis()
    },
    series: [{
      name: isSugar ? '血糖' : '心率',
      type: 'line',
      data,
      smooth: true,
      areaStyle: isSugar ? { color: c.seriesSoft[0] } : undefined
    }],
    graphic: hasData ? [] : [{
      type: 'text', left: 'center', top: 'middle', silent: true,
      style: { text: `本周还没有${isSugar ? '血糖' : '心率'}记录`, fill: c.text, fontSize: 13 }
    }]
  }, true)
  shChart.resize()
}

function redrawCharts() {
  if (!lastMetricRows.length) return
  renderBpChart(lastMetricRows)
  renderSugarHeartChart(lastMetricRows)
}

async function reportPeace() {
  const extra = []
  if (peaceForm.sleep != null) extra.push(`睡眠 ${peaceForm.sleep} 小时`)
  if (peaceForm.exercise != null) extra.push(`运动 ${peaceForm.exercise} 分钟`)
  if (peaceForm.mood != null) extra.push(`心情 ${peaceForm.mood}/5`)
  const note = [peaceForm.note.trim() || `${member.value}今天很好`, ...extra].join(' · ')
  const res = await post('/api/mom/peace', { note, member: member.value })
  peace.value = { peace: true, note: res?.note || note, date: res?.date || null }
  ElMessage.success(`已记录：${member.value}今天很好`)
  notice.poll()
}

async function takeMed(m, slot) {
  await post('/api/mom/med-logs/take', { med_id: m.id, date: medWeek.value.today, time_label: slot.time })
  for (const u of notice.unacked.filter(x => x.type === 'medication' && x.refId === m.id)) {
    await notice.ack(u.logId)
  }
  ElMessage.success('已记录吃药')
  medWeek.value = await get(`/api/mom/med-logs/week?member=${encodeURIComponent(member.value)}`)
}

async function addMed() {
  if (!medForm.name || !medForm.times.length) return ElMessage.warning('药名和时间点必填')
  await post('/api/mom/medications', { ...medForm, member: member.value })
  medForm.name = ''; medForm.dose = ''; medForm.times = []
  medWeek.value = await get(`/api/mom/med-logs/week?member=${encodeURIComponent(member.value)}`)
}

async function delMed(m) {
  await ElMessageBox.confirm(`删除药物「${m.name}」及其提醒？`, '确认', { type: 'warning' })
  await del(`/api/mom/medications/${m.id}`)
  medWeek.value = await get(`/api/mom/med-logs/week?member=${encodeURIComponent(member.value)}`)
}

async function saveVitals() {
  if (!vital.bp && !vital.sugar && !vital.heart) return ElMessage.warning('请填写至少一项数值')
  try {
    const results = []
    if (vital.bp) {
      const parts = vital.bp.split(/[\/\s]+/).map(Number)
      if (parts[0]) results.push(await post('/api/mom/metrics', { kind: 'bp_sys', value: parts[0], date: vital.date, member: member.value }))
      if (parts[1]) results.push(await post('/api/mom/metrics', { kind: 'bp_dia', value: parts[1], date: vital.date, member: member.value }))
    }
    if (vital.sugar) results.push(await post('/api/mom/metrics', { kind: 'sugar', value: Number(vital.sugar), date: vital.date, member: member.value }))
    if (vital.heart) results.push(await post('/api/mom/metrics', { kind: 'heart', value: Number(vital.heart), date: vital.date, member: member.value }))
    if (results.some(r => r.abnormal)) ElMessage.warning('⚠ 有数值异常，请留意身体状态')
    else ElMessage.success('已保存')
    vital.bp = ''; vital.sugar = ''; vital.heart = ''
    loadMetrics()
  } catch (e) {
    ElMessage.error(String(e.message || e).replace(/^\d+:\s*/, ''))
  }
}

function onPhotoFile(file) {
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => { photoDataUrl.value = reader.result }
  reader.readAsDataURL(file)
}

async function uploadPhoto() {
  if (!photoDataUrl.value) return ElMessage.warning('先选择体检报告照片')
  await post('/api/mom/photos', { dataUrl: photoDataUrl.value, note: photoNote.value, member: member.value })
  photoDataUrl.value = ''; photoNote.value = ''
  photos.value = await get(`/api/mom/photos?member=${encodeURIComponent(member.value)}`)
  ElMessage.success('已存档')
}

async function delPhoto(p) {
  await ElMessageBox.confirm('删除这份体检报告？', '确认', { type: 'warning' })
  await del(`/api/mom/photos/${p.id}`)
  photos.value = await get(`/api/mom/photos?member=${encodeURIComponent(member.value)}`)
}

async function addAppt() {
  if (!apptForm.title || !apptForm.at) return ElMessage.warning('事项与时间必填')
  await post('/api/reminders', { type: 'custom', title: `提醒：${apptForm.title}`, rule: { kind: 'once', at: apptForm.at }, lead_minutes: 120 })
  apptForm.title = ''; apptForm.at = ''
  appointments.value = (await get('/api/reminders')).filter(r => r.type === 'custom')
  ElMessage.success('提醒已设置')
}

async function delAppt(a) {
  await del(`/api/reminders/${a.id}`)
  appointments.value = (await get('/api/reminders')).filter(r => r.type === 'custom')
}

async function addContact() {
  if (!contactForm.name || !contactForm.phone) return ElMessage.warning('姓名与电话必填')
  await post('/api/mom/contacts', { ...contactForm, member: member.value })
  contactForm.name = ''; contactForm.phone = ''
  contacts.value = await get(`/api/mom/contacts?member=${encodeURIComponent(member.value)}`)
}

async function delContact(c) {
  await del(`/api/mom/contacts/${c.id}`)
  contacts.value = await get(`/api/mom/contacts?member=${encodeURIComponent(member.value)}`)
}

async function copyPhone(phone) {
  try {
    await navigator.clipboard.writeText(phone)
    ElMessage.success(`已复制：${phone}`)
  } catch {
    const input = document.createElement('input')
    input.value = phone
    document.body.appendChild(input)
    input.select()
    document.execCommand('copy')
    document.body.removeChild(input)
    ElMessage.success(`已复制：${phone}`)
  }
}

async function saveSteps() {
  await post('/api/mom/steps', { ...stepsForm, member: member.value })
  stepsRows.value = await get(`/api/mom/steps?member=${encodeURIComponent(member.value)}`)
  ElMessage.success('已保存')
}

function onResize() { bpChart?.resize(); shChart?.resize() }
let offTheme = null
onMounted(async () => {
  offTheme = onThemeChange(redrawCharts)
  loadAll()
  window.addEventListener('resize', onResize)

})
onUnmounted(() => {
  if (typeof offTheme === 'function') offTheme()
  else window.removeEventListener(THEME_EVENT, redrawCharts)
  window.removeEventListener('resize', onResize)
  bpChart?.dispose(); shChart?.dispose()
})
watch(() => route.params.member, () => { loadAll() })
</script>

<style scoped>
.family-page { display: flex; flex-direction: column; gap: var(--s-4); }
.peace-row { display: flex; align-items: center; gap: var(--s-3); }
.peace-input { flex: 1; min-width: 0; }
.peace-input :deep(.el-input__wrapper) { min-height: 48px; }
.peace-btn { height: 48px; padding: 0 var(--s-8); flex-shrink: 0; }
.peace-metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: var(--s-3); }
.peace-field { display: flex; align-items: center; gap: var(--s-2); min-width: 0; }
.peace-field__label { font-size: var(--fs-12); color: var(--text-3); white-space: nowrap; }
.peace-field :deep(.el-input-number) { flex: 1; min-width: 0; }
.peace-note { margin: var(--s-3) 0 0; font-size: var(--fs-13); color: var(--ok-500); }
.family-item { display: flex; align-items: center; gap: var(--s-3); margin-bottom: var(--s-3); color: inherit; text-decoration: none; }
.family-avatar { width: 40px; height: 40px; border-radius: var(--r-full); background: var(--brand-50); color: var(--brand-600); display: inline-flex; align-items: center; justify-content: center; font-weight: 700; flex-shrink: 0; }
.family-name { display: block; font-size: var(--fs-14); font-weight: 600; }
.family-sub { display: block; font-size: var(--fs-12); }
.med-row { display: flex; align-items: center; gap: var(--s-3); padding: 10px 0; border-bottom: 1px solid var(--border); flex-wrap: wrap; }
.med-name { font-weight: 600; font-size: var(--fs-16); min-width: 120px; }
.med-dose { color: var(--text-3); font-weight: 400; margin-left: 6px; font-size: var(--fs-13); }
.med-slot { display: flex; align-items: center; gap: var(--s-2); }
.med-time { font-size: var(--fs-16); color: var(--text-2); }
.med-slot.missed .med-time { color: var(--danger-500); }
.med-add { display: flex; gap: var(--s-2); align-items: center; margin-top: var(--s-3); flex-wrap: wrap; }
/* 底部两卡等高，底部对齐（只作用于紧急联系人/步数睡眠这一行，避免影响顶部趋势卡） */
.family-bottom > .el-col > .card { height: 100%; }
/* 紧急联系人：姓名 / 电话 平分剩余宽度，按钮不收缩 */
.med-add.contact-add { display: flex; gap: var(--s-2); align-items: center; flex-wrap: nowrap; }
.med-add.contact-add > .el-input { flex: 1 1 0; min-width: 0; }
.med-add.contact-add > .el-button { flex: 0 0 auto; }
/* 步数 / 睡眠：两行两列 */
.steps-rows { display: flex; flex-direction: column; gap: var(--s-2); margin-top: var(--s-3); }
.steps-row { display: flex; gap: var(--s-2); align-items: center; }
.steps-row > .el-input-number { flex: 1 1 0; min-width: 0; }
.steps-row > .el-button { flex: 0 0 auto; }
.vital-form { display: flex; gap: var(--s-4); align-items: flex-end; flex-wrap: wrap; }
.vital-item label { display: block; color: var(--text-3); font-size: var(--fs-13); margin-bottom: var(--s-1); }
.vital-input { display: flex; gap: 6px; align-items: center; }
.vital-input :deep(.el-input) { width: 150px; }
.chart-card { height: 260px; display: flex; flex-direction: column; }
.chart-card .card-title { flex-shrink: 0; }
.chart { flex: 1; min-height: 0; width: 100%; }
.photo-add { display: flex; gap: var(--s-3); align-items: center; margin-bottom: var(--s-3); flex-wrap: wrap; }
.photo-list { display: flex; gap: var(--s-3); flex-wrap: wrap; }
.photo-item { width: 150px; border: 1px solid var(--border); border-radius: var(--r-sm); padding: var(--s-2); text-align: center; }
.photo-item img { width: 100%; height: 110px; object-fit: cover; border-radius: var(--r-xs); }
.photo-note { font-size: var(--fs-12); color: var(--text-3); margin: 6px 0; }
@media (max-width: 767px) {
  .peace-btn { padding: 0 var(--s-4); }
  .peace-input :deep(.el-input__wrapper) { min-height: 44px; }
  .peace-field :deep(.el-input__wrapper) { min-height: 44px; }
  .med-add, .photo-add { flex-direction: column; align-items: stretch; }
  .med-add > *, .photo-add > * { width: 100% !important; min-width: 0 !important; }
  .med-add.contact-add { flex-wrap: wrap; }
  .med-add.contact-add > .el-input { flex: 1 1 100%; }
}
</style>