<template>
  <div>
    <div class="page-title">学业与成长</div>
    <el-tabs v-model="tab">
      <!-- 成绩与绩点 -->
      <el-tab-pane label="成绩与绩点" name="gpa">
        <div class="gpa-top">
          <div class="gpa-big">
            <div class="gpa-label">加权 GPA（{{ scale }} 制）</div>
            <div class="gpa-num">{{ gpa?.gpa ?? '0.000' }}</div>
            <div class="gpa-sub">加权平均分 {{ gpa?.weightedAvg ?? '-' }} · 共 {{ gpa?.totalCredits ?? 0 }} 学分</div>
            <div class="gpa-gap" :class="!gpa?.totalCredits ? 'empty' : gpa?.gap <= 0 ? 'ok' : 'warn'">
              {{ !gpa?.totalCredits ? '还没有成绩记录' : gpa?.gap <= 0 ? `已超目标线 ${Math.abs(gpa?.gap ?? 0)}` : `距目标线还差 ${gpa?.gap}` }}
            </div>
          </div>
          <div class="gpa-ctrl">
            <el-radio-group v-model="scale" @change="loadGpa">
              <el-radio-button value="4.0">4.0 制</el-radio-button>
              <el-radio-button value="5.0">5.0 制</el-radio-button>
            </el-radio-group>
            <span class="gpa-ctrl-label">
              <el-tooltip content="你希望达到的 GPA，用于计算差距" placement="top">
                <span>目标 GPA</span>
              </el-tooltip>
            </span>
            <el-input-number v-model="target" :min="0" :max="5" :step="0.05" aria-label="目标 GPA" @change="loadGpa" />
          </div>
        </div>

        <div class="sim-box">
          <div class="sim-title">保研线模拟器：填假设成绩，立刻看对 GPA 的影响</div>
          <div class="sim-input">
            <el-input v-model="hyp.course" placeholder="课程名" style="width: 140px" />
            <el-input-number v-model="hyp.credit" :min="0.5" :max="10" placeholder="学分" style="width: 120px" />
            <el-input-number v-model="hyp.score" :min="0" :max="100" placeholder="预计分数" style="width: 130px" />
            <el-button @click="addHyp">加入模拟</el-button>
            <el-button type="danger" text @click="hyps = []">清空</el-button>
          </div>
          <el-tag v-for="(h, i) in hyps" :key="i" closable @close="hyps.splice(i, 1)" style="margin-right: 6px">
            {{ h.course || '假设课' }}：{{ h.credit }}学分/{{ h.score }}分
          </el-tag>
          <div v-if="hypResult" class="sim-result">
            模拟后 GPA：<b>{{ hypResult.gpa }}</b>（{{ hypResult.gap <= 0 ? '已超目标' : `距目标还差 ${hypResult.gap}` }}）
          </div>
        </div>

        <div class="list-head">
          <span>成绩单存档</span>
          <el-button type="primary" size="small" @click="gradeOpen = true">录入成绩</el-button>
        </div>
        <DataList :data="grades" size="small">
          <el-table-column prop="course" label="课程" />
          <el-table-column prop="credit" label="学分" width="80" />
          <el-table-column prop="score" label="分数" width="80" />
          <el-table-column label="类型" width="90">
            <template #default="{ row }">{{ { required: '必修', optional: '选修', public: '公选' }[row.category] || row.category }}</template>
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
            <div class="card-list__title">{{ row.course }}<span class="card-list__amount">{{ row.score }} 分 · {{ studyGp(row.score) }}</span></div>
            <div class="card-list__row"><span class="card-list__label">学分</span><span class="card-list__value">{{ row.credit }}</span></div>
            <div class="card-list__row"><span class="card-list__label">类型</span><span class="card-list__value">{{ { required: '必修', optional: '选修', public: '公选' }[row.category] || row.category }}</span></div>
            <div class="card-list__row"><span class="card-list__label">学期</span><span class="card-list__value">{{ row.term }}</span></div>
            <div class="card-list__actions">
              <el-button text size="small" @click="editGrade(row)">编辑</el-button>
              <el-button text type="danger" size="small" @click="delGrade(row)">删除</el-button>
            </div>
          </template>
        </DataList>
      </el-tab-pane>

      <!-- 竞赛/证书/项目 -->
      <el-tab-pane label="竞赛·证书·项目" name="comp">
        <div class="list-head">
          <span>共 {{ comps.length }} 项</span>
          <el-button type="primary" size="small" @click="compOpen = true; Object.assign(compForm, { id: null, name: '', category: '竞赛', status: '备赛中', target_date: '', progress: 0, note: '' })">添加</el-button>
        </div>
        <el-row :gutter="12">
          <el-col v-for="c in comps" :key="c.id" :span="8" style="margin-bottom: 12px">
            <el-card shadow="never">
              <div class="comp-head">
                <b>{{ c.name }}</b>
                <el-tag size="small">{{ c.category }}</el-tag>
              </div>
              <div class="comp-status">{{ c.status }}<template v-if="c.target_date"> · 目标 {{ c.target_date }}</template></div>
              <el-progress :percentage="c.progress || 0" />
              <div class="comp-note">{{ c.note }}</div>
              <div style="margin-top: 8px">
                <el-button size="small" @click="openEditComp(c)">编辑</el-button>
                <el-button size="small" type="danger" text @click="delComp(c)">删除</el-button>
              </div>
            </el-card>
          </el-col>
        </el-row>
      </el-tab-pane>

      <!-- 考试规划 -->
      <el-tab-pane label="考试与规划节点" name="plan">
        <div class="list-head">
          <span>考研 / 考公 / 四六级 / 毕设节点</span>
          <el-button type="primary" size="small" @click="msOpen = true">添加节点</el-button>
        </div>
        <div v-for="(nodes, plan) in plans" :key="plan" class="plan-group">
          <div class="plan-name">{{ plan }}</div>
          <el-timeline>
            <el-timeline-item v-for="n in nodes" :key="n.id" :timestamp="n.node_date || '时间待定'" :type="n.done ? 'success' : 'primary'">
              <span :class="{ done: n.done }">{{ n.node_name }}</span>
              <el-checkbox :model-value="!!n.done" style="margin-left: 10px" @change="toggleMs(n)">已完成</el-checkbox>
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
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { get, post, put, del } from '../api'
import DataList from '../components/DataList.vue'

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
.gpa-top { display: flex; gap: 24px; align-items: flex-start; margin-bottom: 16px; flex-wrap: wrap; }
.gpa-big { border: 1px solid var(--el-border-color); border-radius: 12px; padding: 16px 24px; min-width: 260px; }
.gpa-label { color: var(--el-text-color-secondary); }
.gpa-num { font-size: 44px; font-weight: 800; color: var(--el-color-primary); line-height: 1.2; }
.gpa-sub { color: var(--el-text-color-secondary); font-size: 13px; }
.gpa-gap { margin-top: 6px; font-weight: 600; }
.gpa-gap.ok { color: var(--el-color-success); }
.gpa-gap.warn { color: var(--el-color-danger); }
.gpa-gap.empty { color: var(--el-text-color-secondary); font-weight: normal; }
.gpa-ctrl { display: flex; align-items: center; gap: 10px; }
.gpa-ctrl-label { font-weight: 600; }
.tip { color: var(--el-text-color-secondary); }
.sim-box { border: 1px dashed var(--el-border-color); border-radius: 10px; padding: 12px 16px; margin-bottom: 16px; }
.sim-title { font-weight: 600; margin-bottom: 10px; }
.sim-input { display: flex; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; }
.sim-result { margin-top: 10px; color: var(--el-color-primary); }
.sim-result b { font-size: 18px; }
.list-head { display: flex; justify-content: space-between; align-items: center; margin: 14px 0 10px; font-weight: 600; }
.comp-head { display: flex; justify-content: space-between; align-items: center; }
.comp-status { color: var(--el-text-color-secondary); font-size: 13px; margin: 6px 0; }
.comp-note { color: var(--el-text-color-secondary); font-size: 12px; }
.plan-group { margin-bottom: 18px; }
.plan-name { font-weight: 700; margin-bottom: 8px; }
.done { text-decoration: line-through; color: var(--el-text-color-secondary); }
</style>