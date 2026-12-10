<template>
  <div>
    <PageHeader title="饮食">
      <el-radio-group v-model="uiMode" size="small" @change="saveUiMode">
        <el-radio-button value="fitness">健身版</el-radio-button>
        <el-radio-button value="plain">普通版</el-radio-button>
      </el-radio-group>
    </PageHeader>

    <el-tabs v-model="tab">
      <!-- 今日三餐 -->
      <el-tab-pane label="三餐记录" name="today">
        <div class="card date-bar">
          <el-button size="small" @click="dayDate = todayStr(); loadEntries()">回到今天</el-button>
          <el-date-picker
            v-model="dayDate"
            type="date"
            value-format="YYYY-MM-DD"
            :clearable="false"
            size="small"
            style="width: 150px"
            @change="loadEntries"
          />
          <span class="muted date-bar__tip">历史记录</span>
        </div>

        <div class="card today-card">
          <div class="today-goals">
            <div class="stat-label">今日目标</div>
            <div class="goal-mode">
              <el-radio-group v-model="goalForm.mode" size="small" @change="saveGoals">
                <el-radio-button value="gain">增肌</el-radio-button>
                <el-radio-button value="loss">减脂</el-radio-button>
              </el-radio-group>
              <span class="muted">体重</span>
              <el-input-number v-model="goalForm.weight" :min="30" :max="200" size="small" style="width: 110px" @change="saveGoals" />
              <span class="muted">kg</span>
            </div>
            <div class="macro-grid" :class="dietUi === 'fitness' ? 'is-4' : 'is-2'">
              <div class="macro">
                <div class="macro__label">热量</div>
                <div class="macro__num">{{ totals.calories }}<span>/{{ goals?.target_calories }}</span></div>
                <el-progress :percentage="calPct" :show-text="false" :stroke-width="8" />
              </div>
              <div class="macro">
                <div class="macro__label">蛋白质</div>
                <div class="macro__num">{{ totals.protein }}<span>g / {{ goals?.target_protein }}g</span></div>
                <el-progress :percentage="proPct" :show-text="false" :stroke-width="8" />
              </div>
              <template v-if="dietUi === 'fitness'">
                <div class="macro">
                  <div class="macro__label">脂肪</div>
                  <div class="macro__num">{{ totals.fat }}<span>g / {{ goals?.target_fat }}g</span></div>
                  <el-progress :percentage="fatPct" :show-text="false" :stroke-width="8" />
                </div>
                <div class="macro">
                  <div class="macro__label">碳水</div>
                  <div class="macro__num">{{ totals.carbs }}<span>g / {{ goals?.target_carbs }}g</span></div>
                  <el-progress :percentage="carPct" :show-text="false" :stroke-width="8" />
                </div>
              </template>
            </div>
            <p class="muted goal-bmi">
              BMI {{ goals?.bmi ?? '—' }}
              <template v-if="(goals?.bmi ?? 0) > 25"> · 蛋白按理想体重计算</template>
            </p>
          </div>

          <div class="today-ring">
            <el-progress type="dashboard" :percentage="calPct" :color="calColor" :width="170" :stroke-width="14">
              <template #default>
                <div class="stat-num ring-num">{{ totals.calories }}</div>
                <div class="stat-label">已摄入 / {{ goals?.target_calories }} kcal</div>
              </template>
            </el-progress>
          </div>

          </div>

        <RemoteSearch class="page-search" placeholder="搜索食物名或备注" scope="diet" />

        <!-- 三餐卡片 -->
        <el-row :gutter="16">
          <el-col v-for="m in meals" :key="m.key" :xs="24" :sm="12" :md="6" class="meal-col">
            <div class="card meal-card">
              <div class="card-title">
                <span class="meal-name">{{ m.name }}</span>
                <span class="meal-sum">
                  {{ mealSum(m.key).calories }} kcal<template v-if="dietUi === 'fitness'"> · {{ mealSum(m.key).protein }}g</template>
                </span>
              </div>

              <div v-for="e in mealEntries(m.key)" :key="e.id" class="line-item food-row">
                <div class="food-main">
                  <el-image
                    v-if="e.photo"
                    :src="`/${e.photo}`"
                    :preview-src-list="[`/${e.photo}`]"
                    preview-teleported
                    class="food-photo"
                    fit="cover"
                  />
                  <span class="food-name truncate">{{ e.name }}</span>
                  <span class="food-src">{{ e.source === 'ai' ? 'AI' : '手动' }}</span>
                </div>
                <div class="food-side">
                  <span class="food-cal">
                    {{ e.calories }}kcal
                    <template v-if="dietUi === 'fitness'"> · P {{ e.protein }} · C {{ e.carbs ?? 0 }} · F {{ e.fat ?? 0 }}</template>
                    <template v-else> · 蛋白 {{ e.protein }}g</template>
                  </span>
                  <el-button text type="danger" size="small" @click="delEntry(e)">删</el-button>
                </div>
              </div>

              <div v-if="!mealEntries(m.key).length" class="meal-empty muted">还没记录</div>

              <div class="meal-actions">
                <el-select v-model="m.pick" filterable placeholder="从食物库选" size="small" class="meal-select" @change="onPick(m.key, $event)">
                  <el-option v-for="f in commonFoods" :key="f.name" :label="f.name" :value="f.name" />
                </el-select>
                <el-input-number v-model="m.grams" :min="10" :max="2000" :step="50" size="small" style="width: 110px" />
                <span class="muted">g</span>
              </div>
            </div>
          </el-col>
        </el-row>

        <div class="diet-entry-grid">
        <!-- 手动录入 -->
        <div class="card manual-box">
          <div class="card-title">
            <span>✍ 手动录入</span>
            <span class="muted">不在食物库里的，也能先记一笔</span>
          </div>
          <div class="manual-flow">
            <el-button type="primary" @click="openManual">手动录入一笔</el-button>
          </div>
        </div>

        <!-- AI 识别 -->
        <div class="card ai-box">
          <div class="card-title">
            <span>AI 拍照识别</span>
            <span class="muted">上传餐盘照片，自动估算营养</span>
          </div>
          <div class="ai-flow">
            <DropUpload accept="image/*" @file="onFile" style="min-width: 220px" />
            <div v-if="shotPreview" class="shot-preview"><img :src="shotPreview" alt="待识别的餐盘照片" /></div>
            <el-button type="primary" :loading="recognizing" :disabled="!shotDataUrl" @click="recognize">AI 识别营养</el-button>
          </div>
          <el-alert v-if="recognizeError" type="error" :title="recognizeError" :closable="false" class="ai-error" />

          <div v-if="aiFoods.length" class="ai-result">
            <div class="muted ai-hint">识别结果（可修改后录入）：</div>
            <DataList :rows="aiFoods">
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

              <template #card="{ row }">
                <div class="ai-card">
                  <el-input v-model="row.name" size="small" placeholder="食物名" />
                  <div class="ai-card__row">
                    <span class="muted">热量</span>
                    <el-input-number v-model="row.calories" :min="0" size="small" controls-position="right" />
                    <span class="muted">kcal</span>
                  </div>
                  <div class="ai-card__row">
                    <span class="muted">蛋白</span>
                    <el-input-number v-model="row.protein" :min="0" :step="0.5" size="small" controls-position="right" />
                    <span class="muted">g</span>
                  </div>
                  <div class="muted ai-card__portion">份量 {{ row.portion || '—' }}</div>
                </div>
              </template>
            </DataList>

            <div class="ai-save">
              <span class="muted">归入：</span>
              <el-radio-group v-model="aiMeal" size="small">
                <el-radio-button v-for="m in meals" :key="m.key" :value="m.key">{{ m.name }}</el-radio-button>
              </el-radio-group>
              <el-button type="primary" class="ai-save__btn" @click="saveAiFoods">确认录入 {{ aiFoods.length }} 项</el-button>
            </div>
          </div>
        </div>
        </div>
      </el-tab-pane>

      <!-- 买菜清单 -->
      <el-tab-pane label="买菜清单" name="shopping">
        <div class="card">
          <div class="card-title">
            <span>买菜清单</span>
            <span class="pill" :class="pendingShops ? 'pill--brand' : 'pill--ok'">{{ pendingShops ? `${pendingShops} 项待买` : '全部买齐' }}</span>
          </div>
          <div class="shop-add">
            <el-input v-model="newShop" placeholder="要买什么（如：鸡胸肉 500g）" class="shop-input" @keyup.enter="addShop" />
            <el-button type="primary" @click="addShop">添加</el-button>
          </div>

          <EmptyState
            v-if="!shopping.length"
            icon="ShoppingCart"
            title="清单还是空的"
            description="把要买的菜记下来，去超市时逐项勾掉"
          />

          <div v-for="s in shopping" :key="s.id" class="line-item shop-row" :class="{ done: s.done }">
            <div class="shop-main">
              <el-checkbox :model-value="!!s.done" @change="toggleShop(s)" />
              <span class="shop-name truncate">{{ s.name }}</span>
            </div>
            <el-button text type="danger" size="small" @click="delShop(s)">删除</el-button>
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="manual.open" title="手动录入" width="min(460px, 92vw)" align-center class="manual-dialog">
      <el-form label-width="70px">
        <el-form-item label="食物名" required>
          <el-input v-model="manual.name" placeholder="如 食堂红烧肉" />
        </el-form-item>
        <el-form-item label="餐次">
          <el-radio-group v-model="manual.meal" size="small">
            <el-radio-button v-for="m in meals" :key="m.key" :value="m.key">{{ m.name }}</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="热量">
          <el-input-number v-model="manual.calories" :min="0" :max="5000" />
          <span class="muted manual-unit">kcal</span>
        </el-form-item>
        <el-form-item label="蛋白质">
          <el-input-number v-model="manual.protein" :min="0" :max="500" :step="0.5" />
          <span class="muted manual-unit">g</span>
        </el-form-item>
        <el-form-item v-if="dietUi === 'fitness'" label="碳水">
          <el-input-number v-model="manual.carbs" :min="0" :max="1000" />
          <span class="muted manual-unit">g</span>
        </el-form-item>
        <el-form-item v-if="dietUi === 'fitness'" label="脂肪">
          <el-input-number v-model="manual.fat" :min="0" :max="500" />
          <span class="muted manual-unit">g</span>
        </el-form-item>
        <el-form-item label="份量">
          <el-input v-model="manual.portion" placeholder="如 1 碗 250g" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="manual.note" placeholder="可选" />
        </el-form-item>
      </el-form>
      <p class="muted manual-tip">不知道热量就先空着，之后再补</p>
      <template #footer>
        <el-button @click="manual.open = false">取消</el-button>
        <el-button type="primary" :loading="manual.saving" @click="saveManual">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { get, post, put, del } from '../api'
import { todayLocal } from '../utils/date'
import { useSettingsStore } from '../stores/settings'
import RemoteSearch from '../components/RemoteSearch.vue'
import DropUpload from '../components/DropUpload.vue'
import PageHeader from '../components/PageHeader.vue'
import EmptyState from '../components/EmptyState.vue'
import DataList from '../components/DataList.vue'

const tab = ref('today')
const settings = useSettingsStore()
const dietUi = computed(() => (settings.s.dietUiMode === 'plain' ? 'plain' : 'fitness'))
const dayDate = ref(todayLocal())
const isToday = computed(() => dayDate.value === todayLocal())
function saveUiMode(v) {
  settings.save({ dietUiMode: v })
}
const goals = ref(null)
const goalForm = reactive({ mode: 'gain', weight: 60 })
const day = ref({ byMeal: {}, totals: { calories: 0, protein: 0 } })
const kw = ref('')
function mealEntries(key) {
  const arr = day.value.byMeal?.[key] || []
  const k = kw.value
  return k ? arr.filter(e => String(e.name).includes(k)) : arr
}
const meals = reactive([
  { key: 'breakfast', name: '早餐', pick: '', grams: 200 },
  { key: 'lunch', name: '午餐', pick: '', grams: 300 },
  { key: 'dinner', name: '晚餐', pick: '', grams: 300 },
  { key: 'snack', name: '加餐', pick: '', grams: 200 }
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

// ---- 手动录入 ----
const manual = reactive({ open: false, saving: false, name: '', meal: 'lunch', calories: null, protein: null, carbs: null, fat: null, portion: '', note: '' })
function timeMeal() {
  const h = new Date().getHours()
  if (h < 10) return meals[0].key
  if (h < 15) return meals[1].key
  if (h < 21) return meals[2].key
  return meals[3].key
}
function openManual() {
  manual.meal = timeMeal()
  manual.open = true
}
async function saveManual() {
  if (!manual.name.trim()) return ElMessage.warning('食物名必填')
  manual.saving = true
  try {
    await post('/api/diet/entries', {
      meal: manual.meal,
      name: manual.name.trim(),
      calories: Number(manual.calories) || 0,
      protein: Number(manual.protein) || 0,
      carbs: Number(manual.carbs) || 0,
      fat: Number(manual.fat) || 0,
      portion: manual.portion.trim(),
      note: manual.note.trim(),
      source: 'manual'
    })
    // 清空表单但保留餐次，方便连续记几样
    manual.name = ''
    manual.calories = null
    manual.protein = null
    manual.carbs = null
    manual.fat = null
    manual.portion = ''
    manual.note = ''
    await loadEntries()
    ElMessage.success('已记一笔')
  } catch (e) {
    ElMessage.error('保存失败，请检查热量/蛋白范围')
  } finally {
    manual.saving = false
  }
}


const pendingShops = computed(() => shopping.value.filter(s => !s.done).length)
const totals = computed(() => ({ calories: 0, protein: 0, carbs: 0, fat: 0, ...(day.value?.totals || {}) }))
const calPct = computed(() => Math.min(100, Math.round(totals.value.calories / (goals.value?.target_calories || 1) * 100)))
const proPct = computed(() => Math.min(100, Math.round(totals.value.protein / (goals.value?.target_protein || 1) * 100)))
const fatPct = computed(() => Math.min(100, Math.round((totals.value.fat || 0) / (goals.value?.target_fat || 1) * 100)))
const carPct = computed(() => Math.min(100, Math.round((totals.value.carbs || 0) / (goals.value?.target_carbs || 1) * 100)))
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
  return todayLocal()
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
    aiFoods.value = await post('/api/diet/recognize', { image: shotDataUrl.value, mode: dietUi.value })
    if (aiFoods.value.length) ElMessage.success(`识别出 ${aiFoods.value.length} 种食物，确认后录入`)
  } catch (e) {
    recognizeError.value = String(e.message).replace(/^\\d+:\\s*/, '')
  }
  recognizing.value = false
}

async function saveAiFoods() {
  let photoPath = ''
  for (const f of aiFoods.value) {
    const r = await post('/api/diet/entries', {
      meal: aiMeal.value, name: f.name, calories: f.calories, protein: f.protein, carbs: f.carbs || 0, fat: f.fat || 0, source: 'ai',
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
.date-bar {
  display: flex; align-items: center; gap: var(--s-2); flex-wrap: wrap;
  margin-bottom: var(--s-4);
}
.date-bar__tip { margin-left: var(--s-1); }

.today-card {
  display: flex; align-items: stretch; gap: var(--s-6); flex-wrap: wrap;
  margin-bottom: var(--s-4);
}
.today-goals { flex: 1 1 260px; min-width: 240px; }
.goal-mode { display: flex; align-items: center; gap: var(--s-2); margin: var(--s-3) 0; flex-wrap: wrap; }
.macro-grid { display: grid; gap: 12px; margin-top: var(--s-2); }
.macro-grid.is-2 { grid-template-columns: repeat(2, 1fr); }
.macro-grid.is-4 { grid-template-columns: repeat(4, 1fr); }
@media (max-width: 767px) { .macro-grid.is-4 { grid-template-columns: repeat(2, 1fr); } }
.macro__label { font-size: var(--fs-12); color: var(--text-3); }
.macro__num { font-size: var(--fs-22); font-weight: 700; }
.macro__num span { font-size: var(--fs-12); font-weight: 400; color: var(--text-3); margin-left: 2px; }
.goal-bmi { margin: var(--s-2) 0 0; font-size: var(--fs-11); }

.today-ring {
  display: flex; align-items: center; justify-content: center;
  padding: 0 var(--s-2);
}
.ring-num { line-height: 1.1; }

.today-protein {
  flex: 0 1 180px; min-width: 160px;
  display: flex; flex-direction: column; justify-content: center; gap: 2px;
  border-left: 1px solid var(--border); padding-left: var(--s-5);
}
.protein-bar { width: 100%; margin-top: var(--s-2); }

.meal-col { margin-bottom: var(--s-4); }
.meal-card { height: 100%; display: flex; flex-direction: column; }
.meal-name { font-size: var(--fs-14); font-weight: 600; color: var(--text-1); }
.meal-sum { font-size: var(--fs-12); color: var(--text-3); }

.food-row { gap: var(--s-2); }
.line-item.food-row { flex-wrap: wrap; row-gap: 2px; }
.food-main { display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1 1 100%; }
.food-photo { width: 26px; height: 26px; border-radius: var(--r-xs); flex-shrink: 0; }
.food-name { font-size: var(--fs-13); color: var(--text-1); min-width: 0; flex: 1 1 auto; }
.food-src { font-size: var(--fs-11); color: var(--text-3); flex-shrink: 0; }
.food-side { display: flex; align-items: center; gap: var(--s-1); flex-shrink: 0; margin-left: auto; font-size: 11px; }
.food-cal { font-size: var(--fs-12); color: var(--text-3); }

.meal-empty { font-size: var(--fs-13); padding: var(--s-2) 0; }
.meal-actions {
  display: flex; align-items: center; gap: 6px;
  margin-top: auto; padding-top: var(--s-3);
  border-top: 1px solid var(--border);
}
.meal-select { flex: 1; min-width: 0; }

.ai-box { margin-top: 0; }
.ai-flow { display: flex; align-items: center; gap: var(--s-4); flex-wrap: wrap; }
.shot-preview { flex: 0 0 132px; width: 132px; min-width: 0; }
.shot-preview img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: var(--r-sm); display: block; }
.diet-entry-grid { display: grid; grid-template-columns: 1fr; gap: var(--s-3); }
@media (max-width: 900px) { .diet-entry-grid { grid-template-columns: 1fr; } }
.ai-error { margin-top: var(--s-3); }
.ai-result { margin-top: var(--s-4); }
.ai-hint { margin-bottom: 6px; }
.ai-save { margin-top: var(--s-3); display: flex; align-items: center; gap: var(--s-2); flex-wrap: wrap; }
.ai-save__btn { margin-left: var(--s-1); }

.ai-card { display: flex; flex-direction: column; gap: var(--s-2); }
.ai-card__row { display: flex; align-items: center; gap: var(--s-2); }
.ai-card__portion { font-size: var(--fs-12); }

.shop-add { display: flex; gap: var(--s-2); margin: var(--s-3) 0; flex-wrap: wrap; }
.shop-input { width: 280px; max-width: 100%; }
.shop-main { display: flex; align-items: center; gap: var(--s-2); min-width: 0; flex: 1; }
.shop-name { font-size: var(--fs-13); color: var(--text-1); }
.shop-row.done .shop-name { text-decoration: line-through; color: var(--text-3); }

/* ---------- 手动录入 ---------- */
/* 手动录入：单列后改成一条横向操作条，避免右边大片空白 */
.manual-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-4);
  flex-wrap: wrap;
}
.manual-box .card-title {
  margin-bottom: 0;
  flex: 1 1 260px;
  min-width: 0;
  justify-content: flex-start;
  gap: var(--s-3);
}
.manual-flow { display: flex; align-items: center; gap: var(--s-2); flex: 0 0 auto; }
.manual-unit { margin-left: 6px; font-size: var(--fs-12); }
.manual-tip { margin: var(--s-2) 0 0; font-size: var(--fs-12); }

@media (max-width: 767px) {
  .date-bar__tip { display: none; }
  .today-card { gap: var(--s-4); }
  .today-goals { min-width: 0; }
  .today-protein { border-left: 0; border-top: 1px solid var(--border); padding-left: 0; padding-top: var(--s-4); flex: 1 1 100%; }
  .meal-actions { flex-wrap: wrap; }
  .meal-select { flex: 1 1 100%; }
  .ai-save__btn { width: 100%; }
  .ai-flow { flex-direction: column; align-items: stretch; }
  .ai-flow > * { width: 100% !important; min-width: 0 !important; }
  .ai-flow > .shot-preview { flex: 0 0 auto; width: 132px !important; }
}
</style>