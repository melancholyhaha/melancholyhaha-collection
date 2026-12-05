<template>
  <div class="mom-page">
    <div class="mom-head">
      <div>
        <div class="page-title">{{ member }} · 健康关怀</div>
        <div class="muted">每天一条平安，家人都放心</div>
      </div>
      <el-button v-if="!peace.peace" class="peace-btn" @click="reportPeace">一键报平安</el-button>
      <span v-else class="peace-done">✓ 今天已报平安</span>
    </div>

    <div v-if="peace.peace" class="peace-panel">
      <span class="peace-check">✓</span>
      <div>
        <div class="peace-name">{{ member }}今天很好</div>
        <div class="muted">{{ peace.note }}</div>
      </div>
    </div>

    <!-- 吃药 -->
    <el-card shadow="never" class="sec-card">
      <template #header><b>今日吃药</b><span class="sec-sub" v-if="medWeek.compliance?.rate == null">本周还没有用药记录</span><span class="sec-sub" v-else>本周依从率 {{ medWeek.compliance.rate }}% · 漏服 {{ medWeek.compliance.missed ?? 0 }} 次</span></template>
      <div v-if="!medWeek.todayMeds?.length" class="sec-empty">还没有设置药物，先添加一种药</div>
      <div v-for="m in medWeek.todayMeds" :key="m.id" class="med-row">
        <div class="med-name">{{ m.name }}<span class="med-dose">{{ m.dose }}</span></div>
        <div v-for="s in m.slots" :key="s.time" class="med-slot" :class="s.status">
          <span class="med-time">{{ s.time }}</span>
          <el-tag size="small" :type="s.status === 'taken' ? 'success' : 'info'">{{ s.status === 'taken' ? '已吃' : '待吃' }}</el-tag>
          <el-button v-if="s.status !== 'taken'" type="success" size="large" @click="takeMed(m, s)">已吃</el-button>
        </div>
        <el-button text type="danger" size="small" @click="delMed(m)">删除药</el-button>
      </div>
      <div class="med-add">
        <el-input v-model="medForm.name" placeholder="药名" style="width: 160px" />
        <el-input v-model="medForm.dose" placeholder="剂量（如 5mg）" style="width: 130px" />
        <el-select v-model="medForm.times" multiple placeholder="时间点" style="width: 220px">
          <el-option v-for="t in ['06:00','07:00','08:00','11:00','12:00','17:00','18:00','20:00','21:00']" :key="t" :label="t" :value="t" />
        </el-select>
        <el-button type="primary" @click="addMed">添加药物</el-button>
      </div>
    </el-card>

    <!-- 健康指标 -->
    <el-card shadow="never" class="sec-card">
      <template #header><b>血压 / 血糖 / 心率</b><span class="sec-sub" v-if="asrConfigured">支持语音：点麦克风说"135 85"</span></template>
      <div class="vital-form">
        <div class="vital-item">
          <label>血压 <span class="vital-unit">mmHg</span></label>
          <div class="vital-input">
            <el-input-number v-model="vital.sys" :min="0" :max="300" :controls="false" placeholder="收缩" size="large" class="v-num" />
            <span class="v-sep">/</span>
            <el-input-number v-model="vital.dia" :min="0" :max="200" :controls="false" placeholder="舒张" size="large" class="v-num" />
            <VoiceInput v-if="asrConfigured" circle @result="t => onVoice(t, 'bp')" />
          </div>
        </div>
        <div class="vital-item">
          <label>血糖 <span class="vital-unit">mmol/L</span></label>
          <div class="vital-input">
            <el-input-number v-model="vital.sugar" :min="0" :max="40" :step="0.1" :precision="1" :controls="false" placeholder="如 6.5" size="large" class="v-num" />
            <VoiceInput v-if="asrConfigured" circle @result="t => onVoice(t, 'sugar')" />
          </div>
        </div>
        <div class="vital-item">
          <label>心率 <span class="vital-unit">bpm</span></label>
          <div class="vital-input">
            <el-input-number v-model="vital.heart" :min="0" :max="300" :controls="false" placeholder="如 76" size="large" class="v-num" />
            <VoiceInput v-if="asrConfigured" circle @result="t => onVoice(t, 'heart')" />
          </div>
        </div>
        <div class="vital-actions">
          <el-date-picker v-model="vital.date" type="date" value-format="YYYY-MM-DD" size="large" style="width: 170px" />
          <el-button type="primary" size="large" @click="saveVitals">保存记录</el-button>
        </div>
      </div>
      <div class="metric-card card">
        <div class="metric-title">血压</div>
        <div ref="bpChartRef" class="metric-chart" />
      </div>
      <div class="metric-card card">
        <div class="metric-title">血糖 / 心率</div>
        <div ref="shChartRef" class="metric-chart" />
      </div>
    </el-card>

    <!-- 体检报告 -->
    <el-card shadow="never" class="sec-card">
      <template #header><b>体检报告存档</b><span class="sec-sub">拍照存档，随时翻看</span></template>
      <div class="photo-add">
        <DropUpload accept="image/*" @file="onPhotoFile" style="min-width: 260px" />
        <el-input v-model="photoNote" placeholder="备注（如 2026 年度体检）" style="width: 220px" />
        <el-button type="primary" :disabled="!photoDataUrl" @click="uploadPhoto">上传存档</el-button>
      </div>
      <div class="photo-list">
        <div v-for="p in photos" :key="p.id" class="photo-item">
          <img :src="`/${p.file}`" />
          <div class="photo-note">{{ p.note }}<br />{{ p.date }}</div>
          <el-button text type="danger" size="small" @click="delPhoto(p)">删除</el-button>
        </div>
        <div v-if="!photos.length" class="sec-empty">还没有体检报告</div>
      </div>
    </el-card>

    <!-- 复诊/疫苗提醒 -->
    <el-card shadow="never" class="sec-card">
      <template #header><b>复诊 / 拿药 / 疫苗提醒</b></template>
      <div class="med-add">
        <el-input v-model="apptForm.title" placeholder="事项（如：心内科复诊）" style="width: 220px" />
        <el-date-picker v-model="apptForm.at" type="datetime" value-format="YYYY-MM-DD HH:mm" format="YYYY-MM-DD HH:mm" placeholder="日期时间" style="width: 200px" />
        <el-button type="primary" @click="addAppt">添加提醒</el-button>
      </div>
      <div v-for="a in appointments" :key="a.id" class="appt-row">
        <span class="flex-1">{{ a.title }}</span>
        <el-tag size="small">{{ a.rule?.times?.[0] || a.rule?.at || '' }}</el-tag>
        <el-button text type="danger" size="small" @click="delAppt(a)">删除</el-button>
      </div>
    </el-card>

    <!-- 紧急联系人 + 步数睡眠 -->
    <el-row :gutter="14">
      <el-col :xs="24" :sm="12">
        <el-card shadow="never" class="sec-card">
          <template #header><b>紧急联系人</b></template>
          <div v-for="c in contacts" :key="c.id" class="appt-row">
            <span class="flex-1">{{ c.name }}（{{ c.phone }}）</span>
            <el-button size="large" round @click="copyPhone(c.phone)">复制号码</el-button>
            <a :href="`tel:${c.phone}`"><el-button type="danger" size="large" round>拨打</el-button></a>
            <el-button text type="danger" size="small" @click="delContact(c)">删除</el-button>
          </div>
          <div class="med-add">
            <el-input v-model="contactForm.name" placeholder="姓名" style="width: 120px" />
            <el-input v-model="contactForm.phone" placeholder="电话" style="width: 160px" />
            <el-button type="primary" @click="addContact">添加</el-button>
          </div>
        </el-card>
      </el-col>
      <el-col :xs="24" :sm="12">
        <el-card shadow="never" class="sec-card">
          <template #header><b>步数 / 睡眠（手动填也行）</b></template>
          <div class="med-add">
            <el-date-picker v-model="stepsForm.date" type="date" value-format="YYYY-MM-DD" style="width: 150px" />
            <el-input-number v-model="stepsForm.steps" :min="0" :max="60000" :step="500" placeholder="步数" style="width: 140px" />
            <el-input-number v-model="stepsForm.sleep_hours" :min="0" :max="16" :step="0.5" placeholder="睡眠h" style="width: 130px" />
            <el-button type="primary" @click="saveSteps">保存</el-button>
          </div>
          <DataList :data="stepsRows" size="small" max-height="180">
            <el-table-column prop="date" label="日期" width="110" />
            <el-table-column prop="steps" label="步数" width="90" />
            <el-table-column prop="sleep_hours" label="睡眠h" width="80" />
          <template #card="{ row }">
            <div class="dl-row">
              <div class="dl-main">
                <div class="dl-title">{{ row.steps }} 步</div>
                <div class="dl-sub">{{ row.date }} · 睡眠 {{ row.sleep_hours }} h</div>
              </div>
            </div>
          </template>
          </DataList>
        </el-card>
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
import VoiceInput from '../components/VoiceInput.vue'
import DropUpload from '../components/DropUpload.vue'
import DataList from '../components/DataList.vue'
import { chartColors } from '../utils/chart-theme'

const route = useRoute()
const notice = useNoticeStore()
const member = computed(() => decodeURIComponent(route.params.member || '妈妈'))
const peace = ref({ peace: false, note: '', date: null })
const medWeek = ref({ todayMeds: [], compliance: {} })
const medForm = reactive({ name: '', dose: '', times: [] })
const vital = reactive({ sys: null, dia: null, sugar: null, heart: null, date: new Date().toISOString().slice(0, 10) })
const photos = ref([])
const photoDataUrl = ref('')
const photoNote = ref('')
const apptForm = reactive({ title: '', at: '' })
const appointments = ref([])
const asrConfigured = ref(false)
const contacts = ref([])
const contactForm = reactive({ name: '', phone: '' })
const stepsForm = reactive({ date: new Date().toISOString().slice(0, 10), steps: null, sleep_hours: null })
const stepsRows = ref([])
let bpChart = null
let shChart = null
const bpChartRef = ref(null)
const shChartRef = ref(null)

// 语音识别文本 → 填入对应字段
function onVoice(text, field) {
  import('../utils/voice-parse.js').then(({ extractBp, extractNumber }) => {
    if (field === 'bp') {
      const bp = extractBp(text)
      if (bp) { vital.sys = bp.sys; vital.dia = bp.dia; return }
    }
    const n = extractNumber(text)
    if (n != null) vital[field] = n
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
  await nextTick()
  renderBpChart(rows)
  renderSugarHeartChart(rows)
}

function renderBpChart(rows) {
  if (!bpChartRef.value) return
  if (!bpChart) bpChart = echarts.init(bpChartRef.value)
  const theme = chartColors()
  const pick = kind => rows.filter(r => r.kind === kind).map(r => ({
    value: r.value,
    itemStyle: r.abnormal ? { color: theme.danger } : undefined,
    symbolSize: r.abnormal ? 10 : 6
  }))
  const hasData = rows.some(r => r.kind === 'bp_sys' || r.kind === 'bp_dia')
  bpChart.setOption({
    color: theme.series,
    tooltip: { trigger: 'axis', backgroundColor: theme.tooltipBg, borderColor: theme.tooltipBorder, textStyle: { color: theme.tooltipText } },
    legend: { data: ['收缩压', '舒张压'], top: 0, itemWidth: 14, itemHeight: 8, textStyle: { fontSize: 12, color: theme.text } },
    grid: { left: 48, right: 20, top: 36, bottom: 28 },
    xAxis: { type: 'category', data: [...new Set(rows.map(r => r.date))].sort(), axisLabel: { fontSize: 11, color: theme.text }, axisLine: { lineStyle: { color: theme.axis } } },
    yAxis: {
      type: 'value', min: 50, max: 200, interval: 30,
      name: 'mmHg', nameTextStyle: { fontSize: 11, color: theme.text },
      axisLabel: { fontSize: 11, color: theme.text },
      splitLine: { lineStyle: { color: theme.split } }
    },
    series: [
      {
        name: '收缩压', type: 'line', data: pick('bp_sys'), smooth: true,
        markArea: {
          silent: true,
          itemStyle: { color: 'rgba(103,194,58,0.10)' },
          data: [[{ yAxis: 90 }, { yAxis: 140 }]]
        }
      },
      { name: '舒张压', type: 'line', data: pick('bp_dia'), smooth: true },
      ...(hasData ? [] : [{ name: '空态', type: 'line', data: [], silent: true }])
    ],
    graphic: hasData ? [] : [{
      type: 'text', left: 'center', top: 'middle', style: {
        text: '本周还没有血压记录', fill: theme.muted, fontSize: 13
      }
    }]
  })
}

function renderSugarHeartChart(rows) {
  if (!shChartRef.value) return
  if (!shChart) shChart = echarts.init(shChartRef.value)
  const theme = chartColors()
  const pick = kind => rows.filter(r => r.kind === kind).map(r => ({
    value: r.value,
    itemStyle: r.abnormal ? { color: theme.danger } : undefined,
    symbolSize: r.abnormal ? 10 : 6
  }))
  const hasData = rows.some(r => r.kind === 'sugar' || r.kind === 'heart')
  shChart.setOption({
    color: theme.series,
    tooltip: { trigger: 'axis', backgroundColor: theme.tooltipBg, borderColor: theme.tooltipBorder, textStyle: { color: theme.tooltipText } },
    legend: { data: ['血糖', '心率'], top: 0, itemWidth: 14, itemHeight: 8, textStyle: { fontSize: 12, color: theme.text } },
    grid: { left: 48, right: 48, top: 36, bottom: 28 },
    xAxis: { type: 'category', data: [...new Set(rows.map(r => r.date))].sort(), axisLabel: { fontSize: 11, color: theme.text }, axisLine: { lineStyle: { color: theme.axis } } },
    yAxis: [
      { type: 'value', name: 'mmol/L', min: 0, max: 15, interval: 3, position: 'left',
        nameTextStyle: { fontSize: 11, color: theme.text }, axisLabel: { fontSize: 11, color: theme.text },
        splitLine: { lineStyle: { color: theme.split } } },
      { type: 'value', name: 'bpm', min: 40, max: 140, interval: 20, position: 'right',
        nameTextStyle: { fontSize: 11, color: theme.text }, axisLabel: { fontSize: 11, color: theme.text },
        splitLine: { lineStyle: { color: theme.split } } }
    ],
    series: [
      { name: '血糖', type: 'line', data: pick('sugar'), yAxisIndex: 0, smooth: true },
      { name: '心率', type: 'line', data: pick('heart'), yAxisIndex: 1, smooth: true }
    ],
    graphic: hasData ? [] : [{
      type: 'text', left: 'center', top: 'middle', style: {
        text: '本周还没有血糖/心率记录', fill: theme.muted, fontSize: 13
      }
    }]
  })
}

async function reportPeace() {
  peace.value = await post('/api/mom/peace', { note: `${member.value}今天很好`, member: member.value })
  ElMessage.success(`已记录：${member.value}今天很好 ❤`)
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
  if (!vital.sys && !vital.dia && !vital.sugar && !vital.heart) return ElMessage.warning('请填写至少一项数值')
  try {
    const results = []
    if (vital.sys) results.push(await post('/api/mom/metrics', { kind: 'bp_sys', value: Number(vital.sys), date: vital.date, member: member.value }))
    if (vital.dia) results.push(await post('/api/mom/metrics', { kind: 'bp_dia', value: Number(vital.dia), date: vital.date, member: member.value }))
    if (vital.sugar) results.push(await post('/api/mom/metrics', { kind: 'sugar', value: Number(vital.sugar), date: vital.date, member: member.value }))
    if (vital.heart) results.push(await post('/api/mom/metrics', { kind: 'heart', value: Number(vital.heart), date: vital.date, member: member.value }))
    if (results.some(r => r.abnormal)) ElMessage.warning('有数值异常，请留意身体状态')
    else ElMessage.success('已保存')
    vital.sys = null; vital.dia = null; vital.sugar = null; vital.heart = null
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
onMounted(async () => {
  loadAll()
  window.addEventListener('resize', onResize)
  try {
    const s = await get('/api/settings')
    asrConfigured.value = !!String(s.asrKey || '').trim()
  } catch { asrConfigured.value = false }
})
onUnmounted(() => { window.removeEventListener('resize', onResize); bpChart?.dispose(); shChart?.dispose() })
watch(() => route.params.member, () => { loadAll() })
</script>

<style scoped>
.mom-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 16px; }
.peace-btn { height: 48px !important; padding: 0 28px !important; border-radius: var(--r-full) !important; background: var(--ok-500) !important; border-color: var(--ok-500) !important; color: #fff !important; font-size: 16px !important; font-weight: 600 !important; }
.peace-btn:hover { opacity: .9; }
.peace-done { color: var(--ok-500); font-size: 14px; font-weight: 600; }
.peace-panel { display: flex; align-items: center; gap: 14px; margin-bottom: 16px; padding: 16px 20px; background: rgba(34, 197, 94, .08); border: 1px solid rgba(34, 197, 94, .2); border-radius: var(--r-md); }
.peace-check { flex: none; width: 36px; height: 36px; border-radius: 50%; background: var(--ok-500); color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 20px; }
.peace-name { margin-bottom: 2px; color: var(--text-1); font-size: 16px; font-weight: 600; }
.sec-card { margin-bottom: 14px; }
.sec-sub { margin-left: 12px; color: var(--text-2); font-size: 13px; }
.sec-empty { color: var(--text-3); padding: 8px 0; }
.med-row { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--border); flex-wrap: wrap; }
.med-name { font-weight: 600; font-size: 15px; min-width: 120px; color: var(--text-1); }
.med-dose { color: var(--text-2); font-weight: 400; margin-left: 6px; font-size: 13px; }
.med-slot { display: flex; align-items: center; gap: 8px; }
.med-time { font-size: 14px; color: var(--text-2); }
.med-slot.missed .med-time { color: var(--danger-500); }
.med-add { display: flex; gap: 8px; align-items: center; margin-top: 12px; flex-wrap: wrap; }
.vital-form { display: flex; gap: 16px; align-items: flex-end; flex-wrap: wrap; margin-bottom: 16px; }
.vital-item { flex: 1 1 150px; }
.vital-item label { display: block; color: var(--text-2); font-size: 13px; margin-bottom: 6px; }
.vital-unit { color: var(--text-3); font-size: 12px; }
.vital-input { display: flex; gap: 6px; align-items: center; }
.v-num { width: 86px; }
.v-num :deep(.el-input__inner) { text-align: center; }
.v-sep { color: var(--text-3); }
.vital-actions { display: flex; gap: 10px; align-items: center; }
.metric-card { padding: 14px 16px; margin-bottom: 12px; }
.metric-card:last-child { margin-bottom: 0; }
.metric-title { font-size: 13px; color: var(--text-2); margin: 0 0 6px 2px; }
.metric-chart { width: 100%; height: 220px; }
.photo-add { display: flex; gap: 10px; align-items: center; margin-bottom: 14px; flex-wrap: wrap; }
.photo-list { display: flex; gap: 12px; flex-wrap: wrap; }
.photo-item { width: 150px; border: 1px solid var(--border); border-radius: var(--r-sm); padding: 8px; text-align: center; }
.photo-item img { width: 100%; height: 110px; object-fit: cover; border-radius: 6px; }
.photo-note { font-size: 12px; color: var(--text-2); margin: 6px 0; }
.appt-row { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--border); flex-wrap: wrap; }
.flex-1 { flex: 1; }
@media (max-width: 767px) {
  .mom-head { align-items: stretch; }
  .peace-btn { width: 100%; }
  .vital-form { flex-direction: column; align-items: stretch; }
  .vital-actions { justify-content: space-between; }
  .photo-item { width: calc(50% - 6px); }
  .metric-chart { height: 180px; }
}
</style>