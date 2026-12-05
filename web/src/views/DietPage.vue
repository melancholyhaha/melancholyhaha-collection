<template>
  <div>
    <PageHeader title="饮食" subtitle="记录每一餐，也看看目标完成得怎么样">
      <el-radio-group v-model="uiMode" size="small" @change="saveUiMode">
        <el-radio-button value="fitness">健身版</el-radio-button>
        <el-radio-button value="plain">普通版</el-radio-button>
      </el-radio-group>
    </PageHeader>
    <el-tabs v-model="tab">
      <!-- 今日三餐 -->
      <el-tab-pane label="三餐记录" name="today">
        <div class="diet-date-bar">
          <el-button size="small" @click="dayDate = todayStr(); loadEntries()">回到今天</el-button>
          <el-date-picker v-model="dayDate" type="date" value-format="YYYY-MM-DD" :clearable="false" size="small" style="width: 150px" @change="loadEntries" />
          <span class="tip">选择日期可查看任意一天的摄入情况（历史记录）</span>
        </div>
        <div class="diet-top">
          <div class="goal-box">
            <div class="goal-title">今日目标</div>
            <div class="goal-mode">
              <el-radio-group v-model="goalForm.mode" size="small" @change="saveGoals">
                <el-radio-button value="gain">增肌</el-radio-button>
                <el-radio-button value="loss">减脂</el-radio-button>
              </el-radio-group>
              <span class="tip">体重</span>
              <el-input-number v-model="goalForm.weight" :min="30" :max="200" size="small" style="width: 110px" @change="saveGoals" />
              <span class="tip">kg</span>
            </div>
            <div class="goal-detail">
              目标热量 <b>{{ goals?.target_calories }}</b> kcal<template v-if="dietUi === 'fitness'"> · 蛋白质 <b>{{ goals?.target_protein }}</b> g<span class="tip">（增肌蛋白 1.6g/kg / 减脂缺口 -400）</span></template>
            </div>
          </div>
          <div class="ring-box">
            <el-progress type="dashboard" :percentage="calPct" :color="calColor" :width="170" :stroke-width="14">
              <template #default>
                <div class="ring-num">{{ totals.calories }}</div>
                <div class="ring-label">已摄入 / {{ goals?.target_calories }} kcal</div>
              </template>
            </el-progress>
          </div>
          <div class="protein-box" v-if="dietUi === 'fitness'">
            <div class="ring-num">{{ totals.protein }}g</div>
            <div class="ring-label">蛋白质 / {{ goals?.target_protein }}g</div>
            <el-progress :percentage="proPct" :color="proColor" :stroke-width="12" style="width: 180px; margin-top: 8px" />
          </div>
        </div>

        <!-- 三餐卡片 -->
        <el-row :gutter="14">
          <el-col v-for="m in meals" :key="m.key" :xs="24" :sm="8">
            <div class="card meal-card">
              <div class="meal-head">
                <b>{{ m.name }}</b>
                <span class="meal-sum">{{ mealSum(m.key).calories }} kcal<template v-if="dietUi === 'fitness'"> · {{ mealSum(m.key).protein }}g</template></span>
              </div>
              <div v-for="e in day.byMeal?.[m.key] || []" :key="e.id" class="food-row">
                <el-image v-if="e.photo" :src="`/${e.photo}`" :preview-src-list="[`/${e.photo}`]" preview-teleported style="width: 26px; height: 26px; border-radius: 4px; flex-shrink: 0" fit="cover" />
                <span class="flex-1">{{ e.name }}<span class="food-src">（{{ e.source === 'ai' ? 'AI' : '手动' }}）</span></span>
                <span class="food-cal">{{ e.calories }}kcal<template v-if="dietUi === 'fitness'"> / {{ e.protein }}g</template></span>
                <el-button text type="danger" size="small" @click="delEntry(e)">删</el-button>
              </div>

              <div v-if="!(day.byMeal?.[m.key] || []).length" class="meal-empty">还没记录</div>
              <div class="meal-actions">
                <el-select v-model="m.pick" filterable placeholder="从食物库选" size="small" style="flex: 1" @change="onPick(m.key, $event)">
                  <el-option v-for="f in commonFoods" :key="f.name" :label="f.name" :value="f.name" />
                </el-select>
                <el-input-number v-model="m.grams" :min="10" :max="2000" :step="50" size="small" style="width: 110px" />
                <span class="tip">g</span>
              </div>
            </div>
          </el-col>
        </el-row>

        <!-- AI 识别 -->
        <div class="ai-box">
          <div class="ai-title">AI 拍照识别</div>
          <div class="ai-flow">
            <DropUpload accept="image/*" @file="onFile" style="min-width: 220px" />
            <div v-if="shotPreview" class="shot-preview"><img :src="shotPreview" /></div>
            <el-button type="primary" :loading="recognizing" :disabled="!shotDataUrl" @click="recognize">AI 识别营养</el-button>
          </div>
          <el-alert v-if="recognizeError" type="error" :title="recognizeError" :closable="false" style="margin-top: 10px" />
          <div v-if="aiFoods.length" style="margin-top: 12px">
            <div class="tip" style="margin-bottom: 6px">识别结果（可修改后录入）：</div>
            <el-table :data="aiFoods" size="small">
              <el-table-column label="食物" width="160">
                <template #default="{ row }"><el-input v-model="row.name" size="small" /></template>
              </el-table-column>
              <el-table-column label="热量kcal" width="130">
                <template #default="{ row }"><el-input-number v-model="row.calories" :min="0" size="small" style="width: 110px" /></template>
              </el-table-column>
              <el-table-column label="蛋白g" width="130">
                <template #default="{ row }"><el-input-number v-model="row.protein" :min="0" :step="0.5" size="small" style="width: 110px" /></template>
              </el-table-column>
              <el-table-column label="份量" min-width="120">
                <template #default="{ row }">{{ row.portion }}</template>
              </el-table-column>
            </el-table>
            <div class="ai-save">
              归入：
              <el-radio-group v-model="aiMeal" size="small">
                <el-radio-button v-for="m in meals" :key="m.key" :value="m.key">{{ m.name }}</el-radio-button>
              </el-radio-group>
              <el-button type="success" style="margin-left: 12px" @click="saveAiFoods">确认录入 {{ aiFoods.length }} 项</el-button>
            </div>
          </div>
        </div>
      </el-tab-pane>

      <!-- 买菜清单 -->
      <el-tab-pane label="买菜清单" name="shopping">
        <div class="income-add">
          <el-input v-model="newShop" placeholder="要买什么（如：鸡胸肉 500g）" style="width: 280px" @keyup.enter="addShop" />
          <el-button type="primary" @click="addShop">添加</el-button>
        </div>
        <div v-for="s in shopping" :key="s.id" class="shop-row" :class="{ done: s.done }">
          <el-checkbox :model-value="!!s.done" @change="toggleShop(s)" />
          <span class="shop-name">{{ s.name }}</span>
          <el-button text type="danger" size="small" @click="delShop(s)">删除</el-button>
        </div>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { get, post, put, del } from '../api'
import { useSettingsStore } from '../stores/settings'
import DropUpload from '../components/DropUpload.vue'
import PageHeader from '../components/PageHeader.vue'

const tab = ref('today')
const settings = useSettingsStore()
const dietUi = computed(() => (settings.s.dietUiMode === 'plain' ? 'plain' : 'fitness'))
const dayDate = ref(new Date().toISOString().slice(0, 10))
const isToday = computed(() => dayDate.value === new Date().toISOString().slice(0, 10))
function saveUiMode(v) {
  settings.save({ dietUiMode: v })
}
const goals = ref(null)
const goalForm = reactive({ mode: 'gain', weight: 60 })
const day = ref({ byMeal: {}, totals: { calories: 0, protein: 0 } })
const meals = reactive([
  { key: 'breakfast', name: '早餐', pick: '', grams: 200 },
  { key: 'lunch', name: '午餐', pick: '', grams: 300 },
  { key: 'dinner', name: '晚餐', pick: '', grams: 300 }
])
const commonFoods = ref([])
const shopping = ref([])
const newShop = ref('')

const shotDataUrl = ref('')
const shotPreview = ref('')
const recognizing = ref(false)
const recognizeError = ref('')
const aiFoods = ref([])
const aiMeal = ref('lunch')

const totals = computed(() => day.value?.totals || { calories: 0, protein: 0 })
const calPct = computed(() => Math.min(100, Math.round(totals.value.calories / (goals.value?.target_calories || 1) * 100)))
const proPct = computed(() => Math.min(100, Math.round(totals.value.protein / (goals.value?.target_protein || 1) * 100)))
const calColor = computed(() => (calPct.value >= 100 ? 'var(--danger-500)' : calPct.value >= 85 ? 'var(--warn-500)' : 'var(--ok-500)'))
const proColor = computed(() => (proPct.value >= 100 ? 'var(--ok-500)' : 'var(--brand-500)'))

function mealSum(key) {
  const list = day.value.byMeal?.[key] || []
  return {
    calories: Math.round(list.reduce((s, e) => s + e.calories, 0) * 10) / 10,
    protein: Math.round(list.reduce((s, e) => s + e.protein, 0) * 10) / 10
  }
}

async function loadAll() {
  goals.value = await get('/api/diet/goals')
  goalForm.mode = goals.value.mode
  goalForm.weight = goals.value.weight
  day.value = await get('/api/diet/entries')
  commonFoods.value = await get('/api/diet/common-foods')
  shopping.value = await get('/api/diet/shopping')
}

async function saveGoals() {
  goals.value = { ...goals.value, ...(await put('/api/diet/goals', { ...goalForm })) }
}

function onPick(mealKey, foodName) {
  const m = meals.find(x => x.key === mealKey)
  const f = commonFoods.value.find(x => x.name === foodName)
  if (!f || !m) return
  post('/api/diet/entries', {
    meal: mealKey, name: `${f.name} ${m.grams}g`,
    calories: Math.round(f.calories * m.grams / 100),
    protein: Math.round(f.protein * m.grams / 100 * 10) / 10,
    source: 'manual'
  }).then(() => {
    m.pick = ''
    loadToday()
  })
}

function todayStr() {
  return new Date().toISOString().slice(0, 10)
}

async function loadEntries() {
  day.value = await get(`/api/diet/entries?date=${dayDate.value}`)
}

async function loadToday() {
  dayDate.value = todayStr()
  await loadEntries()
}

async function delEntry(e) {
  await del(`/api/diet/entries/${e.id}`)
  loadToday()
}

function onFile(file) {
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    shotDataUrl.value = reader.result
    shotPreview.value = reader.result
    recognizeError.value = ''
  }
  reader.readAsDataURL(file)
}

async function recognize() {
  recognizing.value = true
  recognizeError.value = ''
  aiFoods.value = []
  try {
    aiFoods.value = await post('/api/diet/recognize', { image: shotDataUrl.value })
    if (aiFoods.value.length) ElMessage.success(`识别出 ${aiFoods.value.length} 种食物，确认后录入`)
  } catch (e) {
    recognizeError.value = String(e.message).replace(/^\d+:\s*/, '')
  }
  recognizing.value = false
}

async function saveAiFoods() {
  let photoPath = ''
  for (const f of aiFoods.value) {
    const r = await post('/api/diet/entries', {
      meal: aiMeal.value, name: f.name, calories: f.calories, protein: f.protein, source: 'ai',
      photoDataUrl: photoPath ? undefined : shotDataUrl.value,
      photoPath: photoPath || undefined
    })
    if (r.photo) photoPath = r.photo
  }
  ElMessage.success('已录入')
  aiFoods.value = []
  shotDataUrl.value = ''
  shotPreview.value = ''
  loadToday()
}

async function addShop() {
  if (!newShop.value.trim()) return ElMessage.warning('填写名称')
  await post('/api/diet/shopping', { name: newShop.value })
  newShop.value = ''
  shopping.value = await get('/api/diet/shopping')
}

async function toggleShop(s) {
  await put(`/api/diet/shopping/${s.id}`, { done: !s.done })
  shopping.value = await get('/api/diet/shopping')
}

async function delShop(s) {
  await del(`/api/diet/shopping/${s.id}`)
  shopping.value = await get('/api/diet/shopping')
}

onMounted(loadAll)
</script>

<style scoped>
.diet-top { display: flex; gap: 24px; align-items: stretch; margin-bottom: 18px; flex-wrap: wrap; }
.goal-box { border: 1px solid var(--border); border-radius: var(--r-md); padding: 12px 18px; background: var(--bg-card); }
.ring-box {
  border: 1px solid var(--border); border-radius: var(--r-md); padding: 12px 18px;
  display: flex; align-items: center; justify-content: center; background: var(--bg-card);
}
.goal-title { font-weight: 600; margin-bottom: 8px; color: var(--text-1); }
.goal-mode { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.goal-detail b { color: var(--brand-500); }
.tip { color: var(--text-3); font-size: 12px; margin: 0 4px; }
.ring-num { font-size: 30px; font-weight: 700; color: var(--text-1); font-variant-numeric: tabular-nums; }
.ring-label { font-size: 12px; color: var(--text-3); }
.protein-box { text-align: center; display: flex; flex-direction: column; justify-content: center; }
.meal-card { display: flex; flex-direction: column; }
.meal-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 6px; }
.meal-sum { color: var(--text-3); font-size: 13px; }
.food-row { display: flex; align-items: center; gap: 6px; padding: 5px 0; border-bottom: 1px solid var(--border); font-size: 13px; }
.flex-1 { flex: 1; }
.food-src { color: var(--text-3); font-size: 11px; }
.food-cal { color: var(--text-2); }
.meal-empty { color: var(--text-3); font-size: 13px; padding: 8px 0; }
.meal-actions { display: flex; align-items: center; gap: 6px; margin-top: auto; padding-top: 10px; }
.ai-box { border: 1px dashed var(--border); border-radius: var(--r-md); padding: 16px; margin-top: 18px; max-width: 760px; background: var(--bg-subtle); }
.ai-title { font-weight: 600; font-size: 15px; margin-bottom: 10px; color: var(--text-1); }
.ai-flow { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
.shot-preview img { max-height: 140px; border-radius: var(--r-sm); }
.ai-save { margin-top: 12px; display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.shop-row { display: flex; align-items: center; gap: 10px; padding: 9px 8px; border-bottom: 1px solid var(--border); max-width: 420px; }
.shop-row.done .shop-name { text-decoration: line-through; color: var(--text-3); }
.shop-name { flex: 1; }
.income-add { display: flex; gap: 8px; margin-bottom: 14px; }

/* 移动端（<=768px）：三餐行换行，食物选择器独占一行 */
@media (max-width: 768px) {
  .meal-actions { flex-wrap: wrap; }
  .meal-actions .el-select { flex: 1 1 100% !important; }
  .diet-date-bar .tip { display: none; }
}
</style>