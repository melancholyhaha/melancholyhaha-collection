<template>
  <div>
    <PageHeader title="设置" />

    <div v-if="isMobile" class="settings-mobile-nav">
      <el-select v-model="tab" placeholder="选择设置分组">
        <el-option v-for="t in tabs" :key="t.name" :label="t.label" :value="t.name" />
      </el-select>
    </div>

    <el-tabs
      v-model="tab"
      class="set-tabs"
      :class="{ 'set-tabs--mobile': isMobile }"
      :tab-position="isMobile ? 'top' : 'left'"
    >
      <el-tab-pane label="模型服务" name="ai">
        <div class="settings-form">
          <div class="form-title">AI 服务</div>
          <div class="form-desc">用于语音转写（audio/transcriptions）、图片识别等能力，兼容 OpenAI 接口格式。</div>
          <el-form v-bind="formBind">
            <el-form-item label="接口地址">
              <el-input v-model="f.aiBaseUrl" placeholder="https://open.bigmodel.cn/api/paas/v4" />
            </el-form-item>
            <el-form-item label="API Key">
              <el-input v-model="f.aiKey" type="password" show-password placeholder="智谱 / 通义等 OpenAI 兼容 key" />
            </el-form-item>
            <el-form-item label="模型名">
              <el-input v-model="f.aiModel" placeholder="glm-4v-flash" />
            </el-form-item>

            <el-form-item>
              <div class="form-actions">
                <el-button type="primary" :loading="testing" @click="onTest">测试连接</el-button>
                <el-button @click="saveTab('ai')">保存</el-button>
                <span v-if="testResult" class="test-result" :class="testResult.ok ? 'is-ok' : 'is-err'">
                  {{ testResult.ok ? `连接成功：${testResult.reply || 'ok'}` : `失败：${testResult.error}` }}
                </span>
              </div>
            </el-form-item>
          </el-form>
        </div>
      </el-tab-pane>

      <el-tab-pane label="学期" name="term">
        <div class="settings-form">
          <div class="form-title">学期</div>
          <div class="form-desc">用于计算教学周与课表周次。</div>
          <el-form v-bind="formBind">
            <el-form-item label="学期开始日期">
              <el-date-picker v-model="f.semesterStart" type="date" value-format="YYYY-MM-DD" placeholder="如 2026-09-07" />
            </el-form-item>
            <el-form-item label="学期结束日期">
              <el-date-picker v-model="f.semesterEnd" type="date" value-format="YYYY-MM-DD"
                placeholder="最后一周周日的日期" :disabled-date="d => d <= new Date(f.semesterStart || 0)" />
            </el-form-item>
            <p class="hint">填了结束日期后，系统自动算出总周数，课表只显示这段时间内的周。</p>
            <el-form-item>
              <div class="form-actions">
                <el-button type="primary" @click="saveTab('term')">保存</el-button>
              </div>
            </el-form-item>
          </el-form>
        </div>
      </el-tab-pane>

      <el-tab-pane label="提醒" name="notify">
        <div class="settings-form">
          <div class="form-title">提醒</div>
          <div class="form-desc">决定 DDL 变红、上课提醒与游戏预算的阈值。</div>
          <el-form v-bind="formBind">
            <el-form-item label="上课前提醒">
              <div class="row">
                <el-input-number v-model="f.leadMinutes" :min="0" :max="120" />
                <span class="muted">分钟</span>
              </div>
            </el-form-item>
            <el-form-item label="DDL 紧急阈值">
              <div class="row">
                <el-input-number v-model="f.ddlRedHours" :min="1" :max="168" />
                <span class="muted">小时</span>
              </div>
            </el-form-item>
            <el-form-item label="每日游戏预算">
              <div class="row">
                <el-input-number v-model="f.gameBudgetMinutes" :min="0" :max="600" />
                <span class="muted">分钟</span>
              </div>
            </el-form-item>
            <el-form-item>
              <div class="form-actions">
                <el-button type="primary" @click="saveTab('notify')">保存</el-button>
              </div>
            </el-form-item>
          </el-form>

          <div class="card-list__item setting-row">
            <div class="setting-row__text">
              <div class="setting-row__label">吃药提醒</div>
              <div class="setting-row__desc">到点提醒家人用药，切换后立即保存</div>
            </div>
            <el-switch v-model="f.medReminderOn" @change="saveSwitch('medReminderOn')" />
          </div>
        </div>
      </el-tab-pane>

      <el-tab-pane label="个人" name="me">
        <div class="settings-form">
          <div class="form-title">个人信息</div>
          <div class="form-desc">身高体重用于热量估算，绩点制用于成绩换算。</div>
          <el-form v-bind="formBind">
            <el-form-item label="姓名"><el-input v-model="f.userName" /></el-form-item>
            <el-form-item label="身高">
              <div class="row"><el-input-number v-model="f.heightCm" :min="100" :max="250" /><span class="muted">cm</span></div>
            </el-form-item>
            <el-form-item label="体重">
              <div class="row"><el-input-number v-model="f.weightKg" :min="30" :max="200" /><span class="muted">kg</span></div>
            </el-form-item>
            <el-form-item label="绩点制">
              <el-radio-group v-model="f.gpaScale">
                <el-radio value="4.0">4.0 制</el-radio>
                <el-radio value="5.0">5.0 制</el-radio>
              </el-radio-group>
            </el-form-item>
            <el-form-item label="保研 GPA 目标线">
              <el-input-number v-model="f.gpaTarget" :min="0" :max="5" :step="0.01" />
            </el-form-item>
            <el-form-item label="饮食模式">
              <el-radio-group v-model="f.dietMode">
                <el-radio value="gain">增肌</el-radio>
                <el-radio value="loss">减脂</el-radio>
              </el-radio-group>
            </el-form-item>
            <el-form-item>
              <div class="form-actions">
                <el-button type="primary" @click="saveTab('me')">保存</el-button>
              </div>
            </el-form-item>
          </el-form>
        </div>
      </el-tab-pane>

      <el-tab-pane label="家人" name="family">
        <div class="settings-form">
          <div class="form-title">家人</div>
          <div class="form-desc">每位家人的用药、体检、报平安数据独立保存。</div>

          <div class="family-add">
            <el-input v-model="newMember" placeholder="家人称呼（如：妈妈、爸爸）" @keyup.enter="addMember" />
            <el-button type="primary" @click="addMember">添加</el-button>
          </div>

          <div v-if="familyMembers.length" class="member-list">
            <div v-for="m in familyMembers" :key="m" class="line-item">
              <span class="member-name">{{ m }}</span>
              <el-button text type="danger" size="small" @click="removeMember(m)">移除</el-button>
            </div>
          </div>
          <p v-else class="muted">默认没有家人，可在此或直接在左侧导航「家人」组里添加。</p>

          <p class="muted member-tip">移除家人仅隐藏导航入口，数据保留；如需彻底删除，可在移除时勾选删除健康数据。</p>

          <div v-if="orphans.length" class="orphan-block">
            <div class="muted">以下家人有历史数据但不在名单中：</div>
            <div v-for="o in orphans" :key="o.member" class="line-item">
              <span class="member-name">{{ o.member }}（历史数据）</span>
              <el-button text type="danger" size="small" @click="deleteOrphanData(o.member)">删除其数据</el-button>
            </div>
          </div>
        </div>

        <el-dialog v-model="delMemberOpen" title="移除家人" width="420px">
          <p class="dialog-text">移除「{{ delMemberForm.name }}」后，左侧导航将不再显示其页面。</p>
          <el-checkbox v-model="delMemberForm.delData">同时删除该家人的健康数据（报平安 / 用药 / 体检等，不可恢复）</el-checkbox>
          <template #footer>
            <el-button @click="delMemberOpen = false">取消</el-button>
            <el-button type="danger" @click="confirmRemoveMember">移除</el-button>
          </template>
        </el-dialog>
      </el-tab-pane>

      

      <el-tab-pane label="外观" name="ui">
        <div class="settings-form">
          <div class="form-title">外观</div>
          <div class="form-desc">设置即时生效，不需要额外保存。</div>
          <div class="appearance-actions">
            <el-button size="small" @click="resetAppearance">恢复默认外观</el-button>
            <span class="muted">浅色 · 玻璃 · 蓝绸</span>
          </div>

          <div class="card-list__item setting-row">
            <div class="setting-row__text">
              <div class="setting-row__label">主题</div>
              <div class="setting-row__desc">深色适合夜间，浅色适合白天</div>
            </div>
            <el-radio-group v-model="f.theme" @change="onTheme">
              <el-radio-button value="light">浅色</el-radio-button>
              <el-radio-button value="dark">深色</el-radio-button>
            </el-radio-group>
          </div>

          <div class="card-list__item setting-row">
            <div class="setting-row__text">
              <div class="setting-row__label">风格</div>
              <div class="setting-row__desc">经典保持原样；玻璃为液态透明质感，可选背景图</div>
            </div>
            <el-radio-group v-model="f.skin" @change="onSkin">
              <el-radio-button value="classic">经典</el-radio-button>
              <el-radio-button value="glass">玻璃</el-radio-button>
            </el-radio-group>
          </div>

          <div class="wp-block">
            <div class="wp-head">
              <span class="wp-head__title">背景图</span>
              <el-button text size="small" @click="resetWallpaper">恢复默认</el-button>
            </div>
            <p class="wp-desc">建议选低对比的图；经典风格原图直出，玻璃风格会自动模糊</p>
            <div class="wp-grid">
              <button
                v-for="p in WALLPAPER_PRESETS"
                :key="p.id"
                type="button"
                class="wp-thumb"
                :class="{ 'is-on': f.wallpaperId === p.id }"
                @click="pickWallpaper(p.id)"
              >
                <img :src="p.src" :alt="p.name" />
                <span class="wp-thumb__name">{{ p.name }}</span>
              </button>
              <button
                v-if="f.skin !== 'glass'"
                type="button"
                class="wp-thumb wp-thumb--plain"
                :class="{ 'is-on': !f.wallpaperId }"
                @click="pickWallpaper('')"
              >纯色</button>

              <button
                v-for="u in uploads"
                :key="u.file"
                type="button"
                class="wp-thumb"
                :class="{ 'is-on': f.wallpaperId === u.file }"
                @click="pickWallpaper(u.file)"
              >
                <img :src="u.url" alt="上传的背景图" />
                <span class="wp-thumb__name">我的</span>
                <span class="wp-thumb__del" title="删除这张" @click.stop="delUpload(u)">×</span>
              </button>

              <DropUpload accept="image/*" class="wp-thumb wp-thumb--add" @file="onWallpaperFile" @bad="onWallpaperBad">
                <div class="wp-add">{{ uploading ? '处理中…' : '＋ 上传' }}</div>
              </DropUpload>
            </div>
            
            <div class="wp-sliders">
              <div class="wp-slider">
                <span class="wp-slide-label">模糊</span>
                <el-slider v-model="f.wallpaperBlur" :min="0" :max="60" :show-tooltip="false" @input="previewWallpaper" @change="saveWallpaperNum" />
                <span class="wp-val">{{ f.wallpaperBlur }}px</span>
              </div>
              <div class="wp-slider">
                <span class="wp-slide-label">淡化</span>
                <el-slider v-model="f.wallpaperDim" :min="0" :max="60" :show-tooltip="false" @input="previewWallpaper" @change="saveWallpaperNum" />
                <span class="wp-val">{{ f.wallpaperDim }}%</span>
              </div>
            </div>
            <p class="wp-note">淡化超过 60% 会影响文字可读性；图片只存在本机 data 目录，不上传任何服务器</p>
          </div>

          <div class="card-list__item setting-row">
            <div class="setting-row__text">
              <div class="setting-row__label">大字模式</div>
              <div class="setting-row__desc">字号 ×1.5、按钮加大，切换后立即保存</div>
            </div>
            <el-switch v-model="f.bigFont" @change="saveSwitch('bigFont')" />
          </div>
        </div>
      </el-tab-pane>

      <el-tab-pane label="作息表" name="periods">
        <div class="settings-form">
          <div class="form-title">作息表</div>
          <div class="hint">节次与时间对照表；添加课程选节次、文字粘贴导入时都按这里的起止时间适配。如与学校作息不符可直接修改。</div>

          <div class="period-upload">
            <DropUpload accept="image/*" @file="onPeriodsFile" class="period-upload__drop" />
            <el-button type="primary" :loading="periodsParsing" :disabled="!periodsDataUrl" @click="parsePeriodsImage">AI 识别作息表</el-button>
          </div>
          <p class="muted">选择或将作息时间表图片拖到上方区域，AI 自动识别节次时间。</p>

          <div v-if="periodsError" class="form-error">{{ periodsError }}</div>

          <div v-if="periodsPreview.length" class="periods-preview">
            <div class="list-head">AI 识别结果（可修改，确认后应用）</div>
            <DataList :rows="periodsPreview" size="small" empty-text="暂无识别结果">
              <el-table-column label="节次" width="90">
                <template #default="{ $index }">第 {{ $index + 1 }} 节</template>
              </el-table-column>
              <el-table-column label="开始" width="130">
                <template #default="{ row }">
                  <el-time-picker v-model="row.start" format="HH:mm" value-format="HH:mm" size="small" class="time-picker" />
                </template>
              </el-table-column>
              <el-table-column label="结束" width="130">
                <template #default="{ row }">
                  <el-time-picker v-model="row.end" format="HH:mm" value-format="HH:mm" size="small" class="time-picker" />
                </template>
              </el-table-column>
              <template #card="{ row, index }">
                <div class="preview-item">
                  <span class="text-2">第 {{ index + 1 }} 节</span>
                  <div class="row">
                    <el-time-picker v-model="row.start" format="HH:mm" value-format="HH:mm" size="small" class="time-picker" />
                    <span class="muted">-</span>
                    <el-time-picker v-model="row.end" format="HH:mm" value-format="HH:mm" size="small" class="time-picker" />
                  </div>
                </div>
              </template>
            </DataList>
            <el-button type="primary" class="preview-apply" @click="applyPeriods">应用到作息表</el-button>
          </div>

          <div class="period-list">
            <div v-for="(p, i) in f.periods" :key="i" class="period-row">
              <span class="period-label">第 {{ i + 1 }} 节</span>
              <el-time-picker v-model="p.start" format="HH:mm" value-format="HH:mm" size="small" class="time-picker" />
              <span class="muted">-</span>
              <el-time-picker v-model="p.end" format="HH:mm" value-format="HH:mm" size="small" class="time-picker" />
            </div>
          </div>

          <div class="form-actions">
            <el-button type="primary" @click="saveTab('periods')">保存作息表</el-button>
          </div>
        </div>
      </el-tab-pane>

      <el-tab-pane label="数据" name="data">
        <div class="settings-form">
          <div class="form-title">数据与备份</div>
          <div class="hint">全部数据保存在本机，刷新、关闭浏览器、重启电脑均不丢失。备份文件包含完整数据库与全部图片附件，建议定期保存到非项目目录。</div>

          <el-form v-bind="formBind">
            <el-form-item label="数据位置">
              <span class="mono">{{ info?.dataDir || '加载中…' }}</span>
            </el-form-item>
            <el-form-item label="一键备份">
              <el-button type="primary" @click="doBackup">导出备份文件（zip）</el-button>
            </el-form-item>
            <el-form-item label="数据导出">
              <div class="export-row">
                <el-button @click="download('/api/settings/export/json')">导出全部数据（JSON）</el-button>
                <el-button @click="download('/api/settings/export/expenses.csv')">导出记账（CSV）</el-button>
                <el-button @click="download('/api/settings/export/todos.csv')">导出待办（CSV）</el-button>
              </div>
              <div class="muted">导出的是纯文本，随时可用记事本打开</div>
            </el-form-item>
            <el-form-item label="恢复导入">
              <div class="restore-row">
                <input type="file" accept=".zip" @change="onRestoreFile" />
                <el-button type="warning" plain :disabled="!restoreFile" @click="doRestore">恢复</el-button>
              </div>
              <div class="muted">恢复会覆盖当前全部数据</div>
            </el-form-item>
          </el-form>

          <div class="danger-zone">
            <div class="danger-zone__title">危险操作</div>
            <div class="danger-zone__row">
              <div class="setting-row__text">
                <div class="setting-row__label">清空全部数据</div>
                <div class="setting-row__desc">数据库与图片附件都会被删除，不可恢复</div>
              </div>
              <el-button type="danger" plain @click="doReset">清空全部数据</el-button>
            </div>
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { reactive, ref, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import DataList from '../components/DataList.vue'
import { useBreakpoint } from '../composables/useBreakpoint'
import { useSettingsStore } from '../stores/settings'
import { get, post, put, del } from '../api'
import { WALLPAPER_PRESETS, applyWallpaper } from '../composables/useWallpaper'
import { compressWallpaper } from '../utils/wallpaper-image'
import { toMemberArray } from '../utils/member.js'
import DropUpload from '../components/DropUpload.vue'

const { isMobile } = useBreakpoint()
const tabs = [
  { name: 'ai', label: '模型服务' },
  { name: 'term', label: '学期' },
  { name: 'notify', label: '提醒' },
  { name: 'me', label: '个人' },
  { name: 'family', label: '家人' },

  { name: 'ui', label: '外观' },
  { name: 'periods', label: '作息表' },
  { name: 'data', label: '数据' }
]
const formBind = computed(() => (
  isMobile.value
    ? { labelPosition: 'top', labelWidth: 'auto' }
    : { labelPosition: 'right', labelWidth: '150px' }
))

const store = useSettingsStore()
const tab = ref('ai')
const testing = ref(false)
const testResult = ref(null)
const f = reactive({ ...store.s })
const info = ref(null)
const restoreFile = ref(null)
let restoreBase64 = null
const periodsPreview = ref([])
const periodsDataUrl = ref('')
const periodsParsing = ref(false)
const periodsError = ref('')

onMounted(async () => {
  if (!store.loaded) await store.load()
  Object.assign(f, store.s)
  familyMembers.value = toMemberArray(store.s.familyMembers)
  info.value = await get('/api/settings/info')
  await loadUploads()
})

function onPeriodsFile(file) {
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    periodsDataUrl.value = reader.result
    periodsError.value = ''
  }
  reader.readAsDataURL(file)
}

async function parsePeriodsImage() {
  periodsParsing.value = true
  periodsError.value = ''
  try {
    const r = await post('/api/timetable/parse-periods-image', { image: periodsDataUrl.value })
    periodsPreview.value = r.periods.map(p => ({ ...p }))
  } catch (e) {
    periodsError.value = String(e.message || e).replace(/^\d+:\s*/, '')
  }
  periodsParsing.value = false
}

function applyPeriods() {
  f.periods = periodsPreview.value.map(p => ({ start: p.start, end: p.end }))
  saveTab('periods')
  periodsPreview.value = []
  periodsDataUrl.value = ''
}

const TAB_FIELDS = {
  ai: ['aiBaseUrl', 'aiKey', 'aiModel'],
  term: ['semesterStart', 'semesterEnd'],
  notify: ['leadMinutes', 'ddlRedHours', 'gameBudgetMinutes', 'medReminderOn'],
  me: ['userName', 'heightCm', 'weightKg', 'gpaScale', 'gpaTarget', 'dietMode'],
  
  ui: ['theme', 'skin'],
  periods: ['periods']
}

async function saveTab(name) {
  const payload = {}
  for (const k of TAB_FIELDS[name] || []) {
    // 掩码防护：未修改的密钥（含 ****）不提交，避免覆盖真值
    if (k === 'aiKey' && String(f[k] || '').includes('****')) continue
    payload[k] = f[k]
  }
  await store.save(payload)
  ElMessage.success('已保存')
}

function onTheme(v) {
  store.save({ theme: v })
}

function onSkin(v) {
  store.save({ skin: v })
  if (v === 'glass' && !f.wallpaperId) pickWallpaper(WALLPAPER_PRESETS[0].id)
}

function resetAppearance() {
  Object.assign(f, {
    theme: 'light', skin: 'glass', wallpaperId: 'preset-1',
    wallpaperBlur: 5, wallpaperDim: 0
  })
  applyWallpaper(f)
  store.save({ theme: 'light', skin: 'glass', wallpaperId: 'preset-1', wallpaperBlur: 5, wallpaperDim: 0 })
  ElMessage.success('已恢复默认外观')
}

// ---- 背景图（只改 CSS 变量，不碰 DOM）----
const uploading = ref(false)
const uploads = ref([])
async function loadUploads() {
  try { uploads.value = await get('/api/wallpaper/list') } catch { uploads.value = [] }
}
async function delUpload(u) {
  try { await del(`/api/wallpaper/${encodeURIComponent(u.file)}`) } catch { /* 文件可能已不存在 */ }
  uploads.value = uploads.value.filter(x => x.file !== u.file)
  if (f.wallpaperId === u.file) await pickWallpaper('')
  ElMessage.success('已删除')
}
function previewWallpaper() { applyWallpaper(f) }
function saveWallpaperNum() {
  store.save({ wallpaperBlur: Number(f.wallpaperBlur), wallpaperDim: Number(f.wallpaperDim) })
    .catch(() => ElMessage.error('背景参数没保存成功'))
}
async function pickWallpaper(id) {
  f.wallpaperId = id
  applyWallpaper(f)
  try { await store.save({ wallpaperId: id }) } catch { ElMessage.error('背景没保存成功') }
}
function onWallpaperBad() { ElMessage.error('只支持 jpg / png / webp 图片') }
async function onWallpaperFile(file) {
  if (!file) return
  uploading.value = true
  try {
    const blob = await compressWallpaper(file)
    const fd = new FormData()
    fd.append('file', blob, 'wallpaper.webp')
    const res = await post('/api/wallpaper', fd)
    f.wallpaperId = res.file || 'custom'
    f.wallpaperUpdatedAt = Number(res.updatedAt) || Date.now()
    applyWallpaper(f)
    await store.save({ wallpaperId: f.wallpaperId, wallpaperUpdatedAt: f.wallpaperUpdatedAt })
    await loadUploads()
    ElMessage.success('背景已更新')
  } catch {
    ElMessage.error('图片处理失败，换一张试试')
  } finally {
    uploading.value = false
  }
}
async function resetWallpaper() {
  try { await del('/api/wallpaper') } catch { /* 文件可能不存在 */ }
  await pickWallpaper('preset-1')
}

async function saveSwitch(key) {
  await store.save({ [key]: f[key] })
  ElMessage.success('已保存')
}

// 家人名单（设置里添加/移除，导航「家人」组动态显示）
const familyMembers = ref([])
const newMember = ref('')

async function addMember() {
  const n = (newMember.value || '').trim().slice(0, 10)
  if (!n) return ElMessage.warning('请输入称呼')
  if (familyMembers.value.includes(n)) return ElMessage.warning('已有该称呼')
  familyMembers.value.push(n)
  await store.save({ familyMembers: [...familyMembers.value] })
  newMember.value = ''
  ElMessage.success('已添加，导航「家人」组已更新')
}

// 移除家人：弹窗提供「同时删除健康数据」选项（默认勾选）
const delMemberOpen = ref(false)
const delMemberForm = reactive({ name: '', delData: true })
const orphans = ref([])

function removeMember(name) {
  delMemberForm.name = name
  delMemberForm.delData = true
  delMemberOpen.value = true
}

async function confirmRemoveMember() {
  const name = delMemberForm.name
  if (delMemberForm.delData) {
    await del(`/api/mom/member/${encodeURIComponent(name)}`)
    familyMembers.value = familyMembers.value.filter(x => x !== name)
    ElMessage.success(`已移除「${name}」并删除其健康数据`)
  } else {
    familyMembers.value = familyMembers.value.filter(x => x !== name)
    await store.save({ familyMembers: [...familyMembers.value] })
    ElMessage.success(`已移除「${name}」，数据保留`)
  }
  delMemberOpen.value = false
  loadOrphans()
}

async function loadOrphans() {
  orphans.value = await get('/api/mom/orphan-members')
}

async function deleteOrphanData(name) {
  await ElMessageBox.confirm(`删除「${name}」的全部健康数据？该操作不可恢复。`, '确认', { type: 'warning' })
  await del(`/api/mom/member/${encodeURIComponent(name)}`)
  ElMessage.success('已删除')
  loadOrphans()
}

async function onTest() {
  testing.value = true
  testResult.value = null
  try {
    const payload = { aiBaseUrl: f.aiBaseUrl, aiModel: f.aiModel }
    // 用户刚输入的新 key（非掩码）一并提交用于测试；掩码则沿用库里的旧值
    const typedKey = String(f.aiKey || '').trim()
    if (typedKey && !typedKey.includes('****')) payload.aiKey = typedKey

    testResult.value = await post('/api/ai/test', payload)
    // 测试通过且用的是新 key：顺手落库，避免"测试成功但忘了点保存"
    if (testResult.value?.ok && payload.aiKey) {
      await store.save({ aiBaseUrl: f.aiBaseUrl, aiModel: f.aiModel, aiKey: typedKey })
      ElMessage.success('连接成功，配置已保存')
    }
  } catch (e) {
    testResult.value = { ok: false, error: String(e.message || e) }
  }
  testing.value = false
}

function doBackup() {
  const a = document.createElement('a')
  a.href = '/api/settings/backup'
  a.download = ''
  a.click()
}

function download(url) {
  const a = document.createElement('a')
  a.href = url
  a.download = ''
  document.body.appendChild(a)
  a.click()
  a.remove()
  ElMessage.success('已开始导出')
}

function onRestoreFile(ev) {
  const file = ev.target.files?.[0]
  if (!file) return
  restoreFile.value = file.name
  const reader = new FileReader()
  reader.onload = () => {
    const buf = new Uint8Array(reader.result)
    let bin = ''
    for (let i = 0; i < buf.length; i += 0x8000) {
      bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
    }
    restoreBase64 = btoa(bin)
  }
  reader.readAsArrayBuffer(file)
}

async function doRestore() {
  await ElMessageBox.confirm(`用「${restoreFile.value}」覆盖当前全部数据？此操作不可撤销。`, '恢复确认', { type: 'warning', confirmButtonText: '确认恢复' })
  const r = await post('/api/settings/restore', { zipBase64: restoreBase64 })
  ElMessage.success(r.message || '恢复完成')
  setTimeout(() => location.reload(), 800)
}

async function doReset() {
  await ElMessageBox.confirm('将清空全部数据（数据库 + 图片附件），不可恢复！', '危险操作', { type: 'error', confirmButtonText: '我确定要清空' })
  await ElMessageBox.confirm('再次确认：真的要清空全部数据吗？建议先备份。', '最后确认', { type: 'error', confirmButtonText: '清空' })
  await post('/api/settings/reset', {})
  ElMessage.success('数据已清空')
  setTimeout(() => location.reload(), 800)
}
</script>

<style scoped>
.settings-mobile-nav { max-width: 640px; margin: 0 auto var(--s-4); }
.settings-mobile-nav :deep(.el-select) { width: 100%; }

.set-tabs { max-width: 1000px; }
.export-row { display: flex; gap: var(--s-2); flex-wrap: wrap; }
.set-tabs :deep(.el-tabs__header.is-left) {
  width: 160px;
  margin-right: var(--s-6);
}
.set-tabs :deep(.el-tabs__nav-wrap::after) { display: none; }
.set-tabs :deep(.el-tabs__active-bar) { display: none; }
.set-tabs :deep(.el-tabs__item) {
  height: 44px;
  line-height: 44px;
  justify-content: flex-start;
  padding: 0 var(--s-3);
  border-left: 3px solid transparent;
  border-radius: var(--r-sm);
  color: var(--text-2);
  font-size: var(--fs-14);
  transition: color var(--t-fast), background var(--t-fast), border-color var(--t-fast);
}
.set-tabs :deep(.el-tabs__item.is-left) { text-align: left; }
.set-tabs :deep(.el-tabs__item:hover) { color: var(--brand-600); }
.set-tabs :deep(.el-tabs__item.is-active) {
  color: var(--brand-600);
  background: var(--brand-50);
  border-left-color: var(--brand-500);
  font-weight: 600;
}
.set-tabs :deep(.el-tabs__content) { overflow: visible; }

.set-tabs--mobile :deep(.el-tabs__header) { display: none; }
.set-tabs--mobile { max-width: none; }

.settings-form {
  max-width: 640px;
  margin: 0 auto;
  padding: var(--s-5);
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--r-md);
  box-shadow: var(--sh-card);
}
.form-title { font-size: var(--fs-16); font-weight: 600; color: var(--text-1); }
.form-desc { margin: var(--s-1) 0 var(--s-4); font-size: var(--fs-12); color: var(--text-3); line-height: 1.6; }

.form-actions { display: flex; align-items: center; flex-wrap: wrap; gap: var(--s-2); }
.form-actions .el-button { margin-left: 0; }
.test-result { font-size: var(--fs-12); }
.test-result.is-ok { color: var(--ok-500); }
.test-result.is-err { color: var(--danger-500); }
.form-error {
  margin: var(--s-2) 0;
  padding: var(--s-2) var(--s-3);
  border-radius: var(--r-sm);
  background: var(--danger-50);
  color: var(--danger-500);
  font-size: var(--fs-12);
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-4);
  margin-top: var(--s-3);
  border-radius: var(--r-sm);
  transition: transform .16s var(--ease, ease), box-shadow .16s, background .16s;
}
.setting-row:hover {
  transform: translateY(-1px);
  background: var(--bg-hover);
  box-shadow: 0 1px 0 rgba(255, 255, 255, .55) inset, 0 2px 6px rgba(16, 24, 40, .10);
}
.setting-row__text { min-width: 0; }
.setting-row__label { font-size: var(--fs-14); font-weight: 500; color: var(--text-1); }
.setting-row__desc { margin-top: 2px; font-size: var(--fs-12); color: var(--text-3); }

.hint {
  margin: var(--s-3) 0 var(--s-4);
  padding: var(--s-3) var(--s-4);
  background: var(--brand-50);
  border-left: 3px solid var(--brand-500);
  border-radius: var(--r-sm);
  font-size: var(--fs-12);
  line-height: 1.7;
  color: var(--text-2);
}

.family-add { display: flex; gap: var(--s-2); margin-bottom: var(--s-3); }
.member-list { margin-top: var(--s-2); }
.member-name { font-size: var(--fs-14); font-weight: 500; color: var(--text-1); }
.member-tip { margin-top: var(--s-3); line-height: 1.6; }
.orphan-block { margin-top: var(--s-4); padding-top: var(--s-3); border-top: 1px solid var(--border); }

.period-upload { display: flex; align-items: center; gap: var(--s-3); flex-wrap: wrap; }
.period-upload__drop { min-width: 240px; }
.periods-preview { margin: var(--s-4) 0; }
.list-head { margin: var(--s-3) 0; font-size: var(--fs-13); font-weight: 600; color: var(--text-2); }
.preview-item { display: flex; align-items: center; justify-content: space-between; gap: var(--s-2); }
.preview-apply { margin-top: var(--s-3); }
.period-list { margin-top: var(--s-4); }
.period-row { display: flex; align-items: center; gap: var(--s-2); margin-bottom: var(--s-2); }
.period-label { width: 64px; font-size: var(--fs-13); color: var(--text-2); }
.time-picker { width: 110px; }

.restore-row { display: flex; align-items: center; gap: var(--s-2); flex-wrap: wrap; }

.danger-zone {
  margin-top: var(--s-5);
  padding: var(--s-4);
  border: 1px solid var(--danger-50);
  border-radius: var(--r-md);
  background: var(--danger-50);
}
.danger-zone__title { font-size: var(--fs-12); font-weight: 600; color: var(--danger-500); text-transform: uppercase; letter-spacing: .04em; }
.danger-zone__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-4);
  margin-top: var(--s-3);
}
.danger-zone__row .el-button { flex-shrink: 0; }

.mono { font-family: Consolas, monospace; font-size: var(--fs-12); color: var(--text-2); word-break: break-all; }
.dialog-text { margin-top: 0; font-size: var(--fs-14); color: var(--text-2); }

/* ---------- 背景图面板 ---------- */
.wp-block { margin-top: var(--s-4); padding-top: var(--s-4); border-top: 1px solid var(--border); }
.wp-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--s-1); }
.wp-head__title { font-size: var(--fs-13); font-weight: 600; color: var(--text-2); }
.wp-desc { margin: 0 0 var(--s-3); font-size: var(--fs-12); color: var(--text-3); }
.wp-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--s-2); }
.wp-thumb {
  position: relative; display: block; width: 100%; padding: 0;
  border: 1px solid var(--border); border-radius: var(--r-sm);
  overflow: hidden; background: var(--bg-subtle); cursor: pointer;
  font: inherit; color: inherit;
}
.wp-thumb img { display: block; width: 100%; height: 68px; object-fit: cover; }
.wp-thumb__name { display: block; padding: 4px 0; font-size: var(--fs-11); color: var(--text-2); text-align: center; }
.wp-thumb__del {
  position: absolute; right: 4px; top: 4px;
  width: 18px; height: 18px; border-radius: 50%;
  background: rgba(0, 0, 0, .55); color: #fff;
  font-size: 12px; line-height: 18px; text-align: center;
  cursor: pointer;
}
.wp-thumb.is-on { border: 2px solid var(--brand-500); }
.wp-thumb.is-on::after {
  content: '✓'; position: absolute; right: 4px; top: 4px;
  width: 16px; height: 16px; border-radius: 50%;
  background: var(--brand-500); color: #fff;
  font-size: 11px; line-height: 16px; text-align: center;
}
.wp-thumb--plain, .wp-thumb--add {
  height: 92px; display: flex; align-items: center; justify-content: center;
  border-style: dashed; font-size: var(--fs-12); color: var(--text-2);
}

.wp-add { font-size: var(--fs-12); color: var(--text-3); }
.wp-sliders { display: flex; flex-direction: column; gap: var(--s-2); margin-top: var(--s-4); }
.wp-slider { display: flex; align-items: center; gap: var(--s-3); font-size: var(--fs-12); color: var(--text-2); }
.wp-slide-label { flex: 0 0 28px; }
.wp-slider .el-slider { flex: 1; }
.wp-val { flex: 0 0 44px; text-align: right; color: var(--text-3); font-variant-numeric: tabular-nums; }
.wp-note { margin: var(--s-3) 0 0; font-size: var(--fs-11); color: var(--text-3); }

@media (max-width: 767px) {
  .settings-form { max-width: none; padding: var(--s-4); border-radius: var(--r-md); }
  .setting-row { align-items: flex-start; }
  .danger-zone__row { flex-direction: column; align-items: flex-start; }
  .period-label { width: 56px; }
  .time-picker { width: 100px; }
  .form-actions { width: 100%; }
}

@media (min-width: 768px) {
  .settings-form :deep(.el-form-item:last-child) { margin-bottom: 0; }
}
</style>