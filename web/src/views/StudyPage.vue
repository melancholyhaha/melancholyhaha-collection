<template>
  <div>
    <PageHeader title="学业与成长" subtitle="成绩、绩点、竞赛证书与升学节点" />

    <RemoteSearch class="page-search" placeholder="搜索成绩、证书或考试节点" scope="study" hint="只搜索学业与成长" />

    <el-tabs v-model="tab">
      <!-- 成绩与绩点 -->
      <el-tab-pane label="成绩与绩点" name="gpa">
        <div class="card gpa-card">
          <div class="gpa-main">
            <span class="stat-label">加权 GPA（{{ scale }} 制）</span>
            <div class="stat-num">{{ gpa?.gpa ?? '0.000' }}</div>
            <div class="muted gpa-sub">加权平均分 {{ gpa?.weightedAvg ?? '-' }} · 共 {{ gpa?.totalCredits ?? 0 }} 学分</div>
            <span class="pill gpa-gap" :class="gapClass">{{ gapText }}</span>
          </div>
          <div class="gpa-ctrl">
            <el-radio-group v-model="scale" size="small" @change="loadGpa">
              <el-radio-button value="4.0">4.0 制</el-radio-button>
              <el-radio-button value="5.0">5.0 制</el-radio-button>
            </el-radio-group>
            <div class="gpa-target">
              <el-tooltip content="你希望达到的 GPA，用于计算差距" placement="top">
                <span class="stat-label gpa-ctrl-label">目标 GPA</span>
              </el-tooltip>
              <el-input-number v-model="target" :min="0" :max="5" :step="0.05" size="small" aria-label="目标 GPA" @change="loadGpa" />
            </div>
          </div>
        </div>

        <div class="card sim-box">
          <div class="card-title">
            <span>保研线模拟器</span>
            <span class="muted">填假设成绩，立刻看对 GPA 的影响</span>
          </div>
          <div class="sim-input">
            <el-input v-model="hyp.course" placeholder="课程名" style="width: 140px" />
            <el-input-number v-model="hyp.credit" :min="0.5" :max="10" placeholder="学分" style="width: 120px" />
            <el-input-number v-model="hyp.score" :min="0" :max="100" placeholder="预计分数" style="width: 130px" />
            <el-button @click="addHyp">加入模拟</el-button>
            <el-button type="danger" text @click="hyps = []">清空</el-button>
          </div>
          <div v-if="hyps.length" class="sim-tags">
            <span v-for="(h, i) in hyps" :key="i" class="pill pill--brand sim-tag">
              {{ h.course || '假设课' }}：{{ h.credit }}学分 / {{ h.score }}分
              <button type="button" class="sim-tag__x" aria-label="移除" @click="hyps.splice(i, 1)">×</button>
            </span>
          </div>
          <div v-if="hypResult" class="sim-result">
            模拟后 GPA：<b>{{ hypResult.gpa }}</b>（{{ hypResult.gap <= 0 ? '已超目标' : `距目标还差 ${hypResult.gap}` }}）
          </div>
        </div>

        <div class="card">
          <div class="card-title">
            <span>成绩单存档</span>
            <el-button type="primary" size="small" @click="gradeOpen = true">录入成绩</el-button>
          </div>

          <EmptyState
            v-if="!grades.length"
            icon="Tickets"
            title="还没有成绩记录"
            description="录入第一门成绩后，GPA 与差距会自动重算"
          >
            <el-button type="primary" @click="gradeOpen = true">录入成绩</el-button>
          </EmptyState>

          <template v-else>
            <section v-for="g in gradeGroups" :key="g.term" class="grade-group">
              <div class="card-title grade-group__head">
                <span>{{ g.term }}</span>
                <span class="pill">{{ g.rows.length }} 门 · {{ g.credits }} 学分</span>
              </div>
              <DataList :rows="g.rows" row-key="id" empty-text="这个学期还没有成绩">
                <el-table-column prop="course" label="课程" />
                <el-table-column prop="credit" label="学分" width="80" />
                <el-table-column prop="score" label="分数" width="80" />
                <el-table-column label="类型" width="90">
                  <template #default="{ row }">{{ categoryText(row.category) }}</template>
                </el-table-column>
                <el-table-column prop="term" label="学期" width="120" />
                <el-table-column label="绩点" width="80">
                  <template #default="{ row }">{{ studyGp(row.score) }}</template>
                </el-table-column>
                <el-table-column label="" width="130">
                  <template #default="{ row }">
                    <el-button text size="small" @click="editGrade(row)">编辑</el-button>
                    <el-button text type="danger" size="small" @click="delGrade(row)">删除</el-button>
                  </template>
                </el-table-column>

                <template #card="{ row }">
                  <div class="grade-card">
                    <div class="row-between">
                      <span class="grade-card__name truncate">{{ row.course }}</span>
                      <span class="pill" :class="scoreClass(row.score)">{{ row.score }} 分</span>
                    </div>
                    <div class="grade-card__meta">
                      {{ row.credit }} 学分 · 绩点 {{ studyGp(row.score) }} · {{ categoryText(row.category) }}
                    </div>
                    <div class="row-between grade-card__foot">
                      <span class="muted">{{ row.term }}</span>
                      <span>
                        <el-button text size="small" @click="editGrade(row)">编辑</el-button>
                        <el-button text type="danger" size="small" @click="delGrade(row)">删除</el-button>
                      </span>
                    </div>
                  </div>
                </template>
              </DataList>
            </section>
          </template>
        </div>
      </el-tab-pane>

      <!-- 竞赛/证书/项目 -->
      <el-tab-pane label="竞赛·证书·项目" name="comp">
        <div class="list-head">
          <span class="stat-label">共 {{ comps.length }} 项</span>
          <el-button type="primary" size="small" @click="compOpen = true; Object.assign(compForm, { id: null, name: '', category: '竞赛', status: '备赛中', target_date: '', progress: 0, note: '' })">添加</el-button>
        </div>

        <EmptyState
          v-if="!comps.length"
          icon="Trophy"
          title="还没有竞赛、证书或项目"
          description="记录备赛进度与目标日期，期末复盘时更有底"
        >
          <el-button type="primary" @click="compOpen = true; Object.assign(compForm, { id: null, name: '', category: '竞赛', status: '备赛中', target_date: '', progress: 0, note: '' })">添加一项</el-button>
        </EmptyState>

        <el-row v-else :gutter="16">
          <el-col v-for="c in filteredComps" :key="c.id" :xs="24" :sm="12" :md="8" class="comp-col">
            <div class="card card-hover comp-card">
              <div class="card-title">
                <span class="comp-name truncate">{{ c.name }}</span>
                <span class="pill">{{ c.category }}</span>
              </div>
              <div class="muted comp-status">{{ c.status }}<template v-if="c.target_date"> · 目标 {{ c.target_date }}</template></div>
              <el-progress :percentage="c.progress || 0" :show-text="false" :stroke-width="6" class="comp-progress" />
              <div class="comp-note clamp-2">{{ c.note || '还没有备注' }}</div>
              <div class="comp-actions">
                <el-button size="small" @click="openEditComp(c)">编辑</el-button>
                <el-button size="small" type="danger" text @click="delComp(c)">删除</el-button>
              </div>
            </div>
          </el-col>
        </el-row>
      </el-tab-pane>

      <!-- 考试规划 -->
      <el-tab-pane label="考试与规划节点" name="plan">
        <div class="list-head">
          <span class="stat-label">考研 / 考公 / 四六级 / 毕设节点</span>
          <el-button type="primary" size="small" @click="msOpen = true">添加节点</el-button>
        </div>

        <EmptyState
          v-if="!Object.keys(plans || {}).length"
          icon="Flag"
          title="还没有规划节点"
          description="把报名、初试、复试这类节点记下来，倒计时就不会漏"
        >
          <el-button type="primary" @click="msOpen = true">添加节点</el-button>
        </EmptyState>

        <div v-for="(nodes, plan) in filteredPlans" :key="plan" class="card plan-group">
          <div class="card-title">
            <span>{{ plan }}</span>
            <span class="pill">{{ nodes.length }} 个节点</span>
          </div>
          <el-timeline>
            <el-timeline-item v-for="n in nodes" :key="n.id" :timestamp="n.node_date || '时间待定'" :type="n.done ? 'success' : 'primary'">
              <span :class="{ done: n.done }">{{ n.node_name }}</span>
              <el-checkbox :model-value="!!n.done" class="plan-check" @change="toggleMs(n)">已完成</el-checkbox>
              <el-button text type="danger" size="small" @click="delMs(n)">删除</el-button>
            </el-timeline-item>
          </el-timeline>
        </div>
      </el-tab-pane>
    </el-tabs>

    <!-- 成绩对话框 -->
    <el-dialog v-model="gradeOpen" :title="gradeForm.id ? '编辑成绩' : '录入成绩'" width="420px">
      <el-form label-width="80px">
        <el-form-item label="课程"><el-input v-model="gradeForm.course" /></el-form-item>
        <el-form-item label="学分"><el-input-number v-model="gradeForm.credit" :min="0.5" :max="20" /></el-form-item>
        <el-form-item label="分数"><el-input-number v-model="gradeForm.score" :min="0" :max="100" /></el-form-item>
        <el-form-item label="类型">
          <el-radio-group v-model="gradeForm.category">
            <el-radio value="required">必修</el-radio>
            <el-radio value="optional">选修</el-radio>
            <el-radio value="public">公选</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="学期"><el-input v-model="gradeForm.term" placeholder="如 2026-2027-1" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="gradeOpen = false">取消</el-button>
        <el-button type="primary" @click="saveGrade">保存</el-button>
      </template>
    </el-dialog>

    <!-- 竞赛对话框 -->
    <el-dialog v-model="compOpen" title="竞赛 / 证书 / 项目" width="420px">
      <el-form label-width="80px">
        <el-form-item label="名称"><el-input v-model="compForm.name" /></el-form-item>
        <el-form-item label="类别">
          <el-radio-group v-model="compForm.category">
            <el-radio value="竞赛">竞赛</el-radio>
            <el-radio value="证书">证书</el-radio>
            <el-radio value="项目">项目</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="状态"><el-input v-model="compForm.status" placeholder="备赛中 / 进行中 / 已完成" /></el-form-item>
        <el-form-item label="目标日期"><el-date-picker v-model="compForm.target_date" type="date" value-format="YYYY-MM-DD" /></el-form-item>
        <el-form-item label="进度"><el-slider v-model="compForm.progress" :max="100" /></el-form-item>
        <el-form-item label="备注"><el-input v-model="compForm.note" type="textarea" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="compOpen = false">取消</el-button>
        <el-button type="primary" @click="saveComp">保存</el-button>
      </template>
    </el-dialog>

    <!-- 里程碑对话框 -->
    <el-dialog v-model="msOpen" title="添加规划节点" width="420px">
      <el-form label-width="80px">
        <el-form-item label="计划名"><el-input v-model="msForm.plan_name" placeholder="考研 / 四六级 / 毕设" /></el-form-item>
        <el-form-item label="节点"><el-input v-model="msForm.node_name" placeholder="如：初试 / 报名" /></el-form-item>
        <el-form-item label="日期"><el-date-picker v-model="msForm.node_date" type="date" value-format="YYYY-MM-DD" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="msOpen = false">取消</el-button>
        <el-button type="primary" @click="addMs">添加</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { get, post, put, del } from '../api'
import PageHeader from '../components/PageHeader.vue'
import EmptyState from '../components/EmptyState.vue'
import DataList from '../components/DataList.vue'
import RemoteSearch from '../components/RemoteSearch.vue'
import { matchKeyword } from '../utils/filter.js'

const tab = ref('gpa')
const grades = ref([])
const gpa = ref(null)
const scale = ref('4.0')
const target = ref(3.5)
const comps = ref([])
const plans = ref({})
const gradeOpen = ref(false)
const gradeForm = reactive({ id: null, course: '', credit: 3, score: 90, category: 'required', term: '' })
const compOpen = ref(false)
const compForm = reactive({ id: null, name: '', category: '竞赛', status: '备赛中', target_date: '', progress: 0, note: '' })
const msOpen = ref(false)
const msForm = reactive({ plan_name: '', node_name: '', node_date: '' })
const hyp = reactive({ course: '', credit: 3, score: 90 })
const hyps = ref([])
const hypResult = ref(null)

// 板块内搜索：一个关键词同时过滤三个 tab（切 tab 不清空）
const kw = ref('')
const filteredGrades = computed(() => grades.value.filter(g => matchKeyword(g, kw.value, ['course', 'term', 'category'])))
const filteredComps = computed(() => comps.value.filter(c => matchKeyword(c, kw.value, ['name', 'category', 'status', 'note'])))
const filteredPlans = computed(() => {
  const out = {}
  for (const [plan, nodes] of Object.entries(plans.value || {})) {
    const hit = nodes.filter(n => matchKeyword(n, kw.value, ['node_name', 'node_date', 'plan_name', plan]))
    if (hit.length) out[plan] = hit
  }
  return out
})

const gapText = computed(() => {
  if (!gpa.value?.totalCredits) return '还没有成绩记录'
  return gpa.value.gap <= 0
    ? `已超目标线 ${Math.abs(gpa.value.gap ?? 0)}`
    : `距目标线还差 ${gpa.value.gap}`
})
const gapClass = computed(() => {
  if (!gpa.value?.totalCredits) return ''
  return gpa.value.gap <= 0 ? 'pill--ok' : 'pill--warn'
})

// 按学期分组：新学期在前；同名课程归到各自学期
const gradeGroups = computed(() => {
  const map = new Map()
  for (const g of filteredGrades.value) {
    const term = g.term || '未标注学期'
    if (!map.has(term)) map.set(term, [])
    map.get(term).push(g)
  }
  return [...map.entries()]
    .sort((a, b) => String(b[0]).localeCompare(String(a[0])))
    .map(([term, rows]) => ({
      term,
      rows,
      credits: Math.round(rows.reduce((s, r) => s + Number(r.credit || 0), 0) * 10) / 10
    }))
})

function categoryText(category) {
  return { required: '必修', optional: '选修', public: '公选' }[category] || category || '—'
}

function scoreClass(score) {
  const s = Number(score)
  if (s >= 90) return 'pill--ok'
  if (s >= 60) return 'pill--brand'
  return 'pill--danger'
}

function studyGp(score) {
  const s = Number(score)
  if (scale.value === '5.0') return s < 60 ? 0 : Math.min(5, (s - 60) / 10 + 1)
  if (s >= 90) return 4.0
  if (s >= 85) return 3.7
  if (s >= 82) return 3.3
  if (s >= 78) return 3.0
  if (s >= 75) return 2.7
  if (s >= 72) return 2.3
  if (s >= 68) return 2.0
  if (s >= 64) return 1.5
  if (s >= 60) return 1.0
  return 0
}

async function loadAll() {
  grades.value = await get('/api/study/grades')
  comps.value = await get('/api/study/competitions')
  plans.value = await get('/api/study/milestones')
  await loadGpa()
}

async function loadGpa() {
  gpa.value = await post('/api/study/gpa', { scale: scale.value, target: target.value })
}

async function addHyp() {
  if (!hyp.credit || hyp.score === undefined || hyp.score === null) return ElMessage.warning('填写学分与分数')
  hyps.value.push({ course: hyp.course, credit: hyp.credit, score: hyp.score })
  hyp.course = ''
  hypResult.value = await post('/api/study/gpa', { scale: scale.value, target: target.value, hypothetical: hyps.value })
}

async function saveGrade() {
  if (!gradeForm.course || !gradeForm.credit) return ElMessage.warning('课程与学分必填')
  if (gradeForm.id) await put(`/api/study/grades/${gradeForm.id}`, { ...gradeForm })
  else await post('/api/study/grades', { ...gradeForm })
  gradeOpen.value = false
  gradeForm.id = null
  loadAll()
}

function editGrade(g) {
  Object.assign(gradeForm, { ...g, id: g.id })
  gradeOpen.value = true
}

async function delGrade(g) {
  await ElMessageBox.confirm(`删除「${g.course}」成绩？`, '确认', { type: 'warning' })
  await del(`/api/study/grades/${g.id}`)
  loadAll()
}

function openEditComp(c) {
  Object.assign(compForm, { ...c, id: c.id })
  compOpen.value = true
}

async function saveComp() {
  if (!compForm.name) return ElMessage.warning('名称必填')
  if (compForm.id) await put(`/api/study/competitions/${compForm.id}`, { ...compForm })
  else await post('/api/study/competitions', { ...compForm })
  compOpen.value = false
  compForm.id = null
  loadAll()
}

async function delComp(c) {
  await ElMessageBox.confirm(`删除「${c.name}」？`, '确认', { type: 'warning' })
  await del(`/api/study/competitions/${c.id}`)
  loadAll()
}

async function addMs() {
  if (!msForm.plan_name || !msForm.node_name) return ElMessage.warning('计划名与节点必填')
  await post('/api/study/milestones', { ...msForm })
  msOpen.value = false
  msForm.plan_name = ''; msForm.node_name = ''; msForm.node_date = ''
  loadAll()
}

async function toggleMs(n) {
  await put(`/api/study/milestones/${n.id}`, { done: !n.done })
  loadAll()
}

async function delMs(n) {
  await del(`/api/study/milestones/${n.id}`)
  loadAll()
}

onMounted(loadAll)
</script>

<style scoped>
.gpa-card {
  display: flex; align-items: flex-start; justify-content: space-between;
  gap: var(--s-5); flex-wrap: wrap; margin-bottom: var(--s-4);
  background: var(--bg-card);
}
.gpa-main { min-width: 220px; }
.gpa-main .stat-num { margin: 4px 0 2px; }
.gpa-sub { margin-bottom: var(--s-2); }
.gpa-gap { height: 24px; }
.gpa-ctrl { display: flex; flex-direction: column; align-items: flex-end; gap: var(--s-3); }
.gpa-target { display: flex; align-items: center; gap: var(--s-2); }
.gpa-target .el-input-number { width: 120px; }

.sim-box { margin-bottom: var(--s-4); }
.sim-input { display: flex; gap: var(--s-2); flex-wrap: wrap; }
.sim-tags { display: flex; flex-wrap: wrap; gap: var(--s-2); margin-top: var(--s-3); }
.sim-tag { gap: 6px; }
.sim-tag__x {
  border: 0; background: transparent; cursor: pointer; padding: 0 2px;
  font-size: var(--fs-14); line-height: 1; color: inherit;
}
.sim-result { margin-top: var(--s-3); font-size: var(--fs-13); color: var(--text-2); }
.sim-result b { font-size: var(--fs-18); color: var(--brand-500); }

.grade-group { margin-bottom: var(--s-5); }
.grade-group:last-child { margin-bottom: 0; }
.grade-group__head { margin-bottom: var(--s-2); }

.grade-card__name { font-size: var(--fs-14); font-weight: 600; color: var(--text-1); }
.grade-card__meta { margin-top: 4px; font-size: var(--fs-12); color: var(--text-3); }
.grade-card__foot { margin-top: var(--s-2); }

.list-head {
  display: flex; justify-content: space-between; align-items: center;
  margin: 0 0 var(--s-3); gap: var(--s-2);
}
.comp-col { margin-bottom: var(--s-4); }
.comp-card { height: 100%; }
.comp-name { font-size: var(--fs-14); font-weight: 600; color: var(--text-1); min-width: 0; }
.comp-status { margin-bottom: var(--s-2); }
.comp-progress { margin-bottom: var(--s-2); }
.comp-note { font-size: var(--fs-12); color: var(--text-3); min-height: 32px; }
.comp-actions { margin-top: var(--s-2); display: flex; justify-content: flex-end; }

.plan-group { margin-bottom: var(--s-4); }
.plan-group :deep(.el-timeline) { padding-left: 2px; }
.plan-check { margin-left: 10px; }
.done { text-decoration: line-through; color: var(--text-3); }

@media (max-width: 767px) {
  .gpa-card { gap: var(--s-4); }
  .gpa-ctrl { align-items: flex-start; width: 100%; }
  .gpa-target { width: 100%; justify-content: space-between; }
  .gpa-target .el-input-number { flex: 1; max-width: 160px; }
}
</style>