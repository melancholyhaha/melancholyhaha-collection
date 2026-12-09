<template>
  <div class="collections">
    <div class="col-head">
      <div>
        <h2 class="col-title">我的收藏</h2>

      </div>
      <el-button type="primary" @click="openAdd">＋ 添加</el-button>
    </div>

    <RemoteSearch class="page-search" placeholder="搜索收藏、自定义板块条目" scope="collection" />

    <div class="glass-panel">
    <div class="col-tabs">
      <button
        v-for="t in allTabs"
        :key="t.kind"
        type="button"
        class="col-tab"
        :class="{ 'is-active': activeKind === t.kind }"
        @click="activeKind = t.kind"
        @contextmenu.prevent="t.custom && removeTab(t)"
      >
        <span v-if="t.emoji" class="col-tab__emoji">{{ t.emoji }}</span>
        <span v-else class="col-tab__emoji col-tab__emoji--text">{{ t.label.slice(0, 1) }}</span>
        <span>{{ t.label }}</span>
        <span class="col-tab__count">{{ grouped[t.kind]?.length || 0 }}</span>
      </button>
      <button type="button" class="col-tab col-tab--add" @click="openNewGroup">＋ 板块</button>
    </div>

    <div v-loading="loading" class="col-grid">
      <div
        v-for="item in current"
        :key="item.id"
        class="col-card card card-hover"
        :class="{ 'is-clickable': !!item.url }"
        @click="openLink(item)"
      >
        <div class="col-cover" :style="item.cover ? { backgroundImage: `url(${coverUrl(item.cover)})` } : null">
          <span v-if="!item.cover" class="col-cover__ph">{{ activeEmoji }}</span>
          <span v-if="item.play_count" class="col-play">×{{ item.play_count }}</span>
        </div>
        <div class="col-info">
          <div class="col-name truncate">{{ item.title }}</div>
          <div v-if="item.subtitle" class="col-sub truncate">{{ item.subtitle }}</div>
          <div v-if="item.note" class="col-note truncate">{{ item.note }}</div>
        </div>
        <div class="col-actions" @click.stop>
          <el-button size="small" text @click="play(item)">▶ 记一次</el-button>
          <el-button size="small" text @click="openEdit(item)">✎ 编辑</el-button>
          <el-button size="small" text type="danger" @click="remove(item)">删除</el-button>
        </div>
      </div>
      <el-empty
        v-if="!loading && !current.length"
        :description="`还没有${activeLabel}，点右上角添加`"
        class="col-empty"
      />
    </div>
    </div>

    <el-dialog v-model="dialogOpen" :title="editing ? '编辑收藏' : '添加收藏'" width="460px">
      <el-form label-width="64px">
        <el-form-item label="类型">
          <el-select v-model="form.kind" style="width: 100%">
            <el-option v-for="t in allTabs" :key="t.kind" :label="`${t.emoji} ${t.label}`" :value="t.kind" />
          </el-select>
        </el-form-item>
        <el-form-item label="标题">
          <el-input v-model="form.title" placeholder="歌名 / 片名 / 书名 / 链接标题" />
        </el-form-item>
        <el-form-item label="副标题">
          <el-input v-model="form.subtitle" placeholder="歌手 / 导演 / 作者" />
        </el-form-item>
        <el-form-item label="链接">
          <el-input v-model="form.url" placeholder="https://…" />
        </el-form-item>
        <el-form-item label="封面">
          <DropUpload accept="image/*" @file="onCover" @bad="onCoverBad" class="cover-upload">
            <div class="cover-preview" :style="form.cover ? { backgroundImage: `url(${coverUrl(form.cover)})` } : null">
              <span v-if="!form.cover" class="cover-hint">
                <el-icon><Upload /></el-icon>
                点击选择，或把图片拖到这里
              </span>
              <button v-else type="button" class="cover-del" @click.stop="form.cover = ''">移除</button>
            </div>
          </DropUpload>
        </el-form-item>
        <el-form-item label="短评">
          <el-input v-model="form.note" type="textarea" :rows="2" placeholder="一句话短评" />
        </el-form-item>
        <el-form-item label="评分">
          <el-rate v-model="form.rating" :max="5" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogOpen = false">取消</el-button>
        <el-button type="primary" @click="save">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="addOpen" title="新建板块" width="min(380px, 92vw)" align-center>
      <el-form label-width="72px">
        <el-form-item label="板块名称">
          <el-input v-model="newTabName" placeholder="如 周边 / 餐厅 / 展览" @keyup.enter="saveNewGroup" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="addOpen = false">取消</el-button>
        <el-button type="primary" @click="saveNewGroup">创建</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { get, post, put, del } from '../api'
import { Upload } from '@element-plus/icons-vue'
import RemoteSearch from '../components/RemoteSearch.vue'
import DropUpload from '../components/DropUpload.vue'
import { matchKeyword } from '../utils/filter.js'
import { useSettingsStore } from '../stores/settings'

const TABS = [
  { kind: 'music', label: '音乐', emoji: '🎵' },
  { kind: 'movie', label: '影视', emoji: '🎬' },
  { kind: 'book', label: '书', emoji: '📖' },
  { kind: 'link', label: '链接', emoji: '🔗' }
]

const activeKind = ref('music')
const list = ref([])
const loading = ref(false)
const kw = ref('')

// 自定义板块：存 settings，TABS 为内置四类
const settings = useSettingsStore()
const customTabs = ref([])
const allTabs = computed(() => [...TABS, ...customTabs.value])
const addOpen = ref(false)
const newTabName = ref('')

const EMOJI_MAP = [
  [/周边|手办|谷子|玩具/, '🧸'], [/餐厅|美食|吃/, '🍜'], [/展览|展|美术馆/, '🖼️'],
  [/游戏/, '🎮'], [/动漫|番/, '📺'], [/旅行|城市/, '🗺️'], [/咖啡/, '☕'],
  [/衣服|穿搭/, '👕'], [/植物|花/, '🌿'], [/工具/, '🧰']
]
function emojiOf(name) {
  for (const [re, e] of EMOJI_MAP) if (re.test(name)) return e
  return ''
}
function parseTabs() {
  try {
    const arr = JSON.parse(settings.s.collectionTabs || '[]')
    customTabs.value = Array.isArray(arr) ? arr : []
  } catch { customTabs.value = [] }
}
function openNewGroup() { newTabName.value = ''; addOpen.value = true }
async function saveNewGroup() {
  const name = newTabName.value.trim().slice(0, 10)
  if (!name) return ElMessage.warning('板块名称必填')
  const kind = 'g' + Date.now()
  customTabs.value.push({ kind, label: name, emoji: emojiOf(name), custom: true })
  await settings.save({ collectionTabs: JSON.stringify(customTabs.value) })
  activeKind.value = kind
  addOpen.value = false
  ElMessage.success('已添加板块')
}
async function removeTab(t) {
  if (!t.custom) return
  const n = (grouped.value[t.kind] || []).length
  try {
    await ElMessageBox.confirm(n ? `该板块还有 ${n} 条收藏，删除后归到「链接」` : `删除板块「${t.label}」？`, '确认', { type: 'warning' })
  } catch { return }
  for (const it of (grouped.value[t.kind] || [])) await put(`/api/collections/${it.id}`, { ...it, kind: 'link' })
  customTabs.value = customTabs.value.filter(x => x.kind !== t.kind)
  await settings.save({ collectionTabs: JSON.stringify(customTabs.value) })
  if (activeKind.value === t.kind) activeKind.value = 'link'
  await load()
  ElMessage.success('已删除板块')
}

const grouped = computed(() => {
  const g = { music: [], movie: [], book: [], link: [] }
  for (const it of list.value) (g[it.kind] || g.link).push(it)
  return g
})
const current = computed(() => {
  const arr = grouped.value[activeKind.value] || []
  return arr.filter(it => matchKeyword(it, kw.value, ['title', 'subtitle', 'url', 'note']))
})
const activeLabel = computed(() => TABS.find(t => t.kind === activeKind.value)?.label || '收藏')
const activeEmoji = computed(() => TABS.find(t => t.kind === activeKind.value)?.emoji || '⭐')

const dialogOpen = ref(false)
const editing = ref(null)
const form = reactive({ kind: 'music', title: '', subtitle: '', url: '', cover: '', note: '', rating: 0 })

function coverUrl(c) {
  return c && !/^(https?:|data:|\/)/.test(c) ? `/${c}` : c
}

function toDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = reject
    r.readAsDataURL(file)
  })
}

async function onCover(file) {
  if (file.size > 4 * 1024 * 1024) return ElMessage.warning('图片别超过 4MB')
  try {
    const dataUrl = await toDataUrl(file)
    const { url } = await post('/api/collections/cover', { dataUrl })
    form.cover = url
  } catch {
    ElMessage.error('封面上传失败')
  }
}
function onCoverBad() { ElMessage.warning('只能上传图片') }

async function load() {
  loading.value = true
  try {
    list.value = await get('/api/collections')
  } finally {
    loading.value = false
  }
}

function openAdd() {
  editing.value = null
  Object.assign(form, { kind: activeKind.value, title: '', subtitle: '', url: '', cover: '', note: '', rating: 0 })
  dialogOpen.value = true
}

function openEdit(item) {
  editing.value = item
  Object.assign(form, {
    kind: item.kind,
    title: item.title,
    subtitle: item.subtitle || '',
    url: item.url || '',
    cover: item.cover || '',
    note: item.note || '',
    rating: item.rating || 0
  })
  dialogOpen.value = true
}

async function save() {
  const title = form.title.trim()
  if (!title) return ElMessage.warning('标题必填')
  const body = { ...form, title }
  if (editing.value) await put(`/api/collections/${editing.value.id}`, body)
  else await post('/api/collections', body)
  dialogOpen.value = false
  ElMessage.success('已保存')
  activeKind.value = form.kind
  await load()
}

async function remove(item) {
  try {
    await ElMessageBox.confirm(`确定删除「${item.title}」？`, '提示', { type: 'warning' })
  } catch {
    return
  }
  await del(`/api/collections/${item.id}`)
  ElMessage.success('已删除')
  await load()
}

async function play(item) {
  const r = await post(`/api/collections/${item.id}/play`, {})
  ElMessage.success(`已记一次：${item.title}（共 ${r.play_count} 次）`)
  await load()
}

function openLink(item) {
  if (item.url) window.open(item.url, '_blank', 'noopener')
}

onMounted(async () => {
  if (!settings.loaded) await settings.load()
  parseTabs()
  await load()
})
</script>

<style scoped>
.collections {
  display: flex;
  flex-direction: column;
  gap: var(--s-4);
}
.col-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--s-4);
}
.col-title {
  margin: 0 0 2px;
  font-size: var(--fs-22);
  font-weight: 650;
  color: var(--text-1);
}
.col-tabs {
  display: flex;
  gap: var(--s-2);
  flex-wrap: wrap;
  border-bottom: 1px solid var(--border-1);
  padding-bottom: var(--s-2);
}
.col-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid var(--border);
  background: rgba(255, 255, 255, .55);
  color: var(--text-1);
  font-size: var(--fs-14);
  padding: 6px 14px;
  border-radius: 999px;
  cursor: pointer;
  transition: background .18s ease, color .18s ease, border-color .18s ease;
}
.col-tab:hover { background: rgba(255, 255, 255, .85); }
.col-tab.is-active {
  background: var(--brand-500);
  border-color: var(--brand-500);
  color: #fff;
  font-weight: 600;
}
html.dark .col-tab { background: rgba(255, 255, 255, .08); }
html.dark .col-tab:hover { background: rgba(255, 255, 255, .14); }
.col-tab.is-active .col-tab__count { background: rgba(255, 255, 255, .22); color: #fff; }
.col-tab__emoji { font-size: var(--fs-14); }
.col-tab__emoji--text {
  display: inline-flex; align-items: center; justify-content: center;
  width: 18px; height: 18px; border-radius: 5px;
  background: var(--brand-500); color: #fff;
  font-size: 11px; font-weight: 700;
}
.col-tab--add { border-style: dashed; color: var(--text-3); }
.col-tab__count {
  font-size: var(--fs-11);
  color: var(--text-3);
  background: rgba(0, 0, 0, .06);
  border-radius: 999px;
  padding: 0 6px;
}
.col-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: var(--s-4);
  min-height: 120px;
}
.col-card {
  padding: var(--s-3);
  display: flex;
  flex-direction: column;
  gap: var(--s-2);
}
.col-card.is-clickable { cursor: pointer; }
.col-cover {
  position: relative;
  aspect-ratio: 1 / 1;
  border-radius: var(--r-8);
  background: var(--bg-subtle) center / cover no-repeat;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.col-cover__ph { font-size: 40px; opacity: .6; }
.col-play {
  position: absolute;
  top: 6px;
  right: 6px;
  font-size: var(--fs-11);
  font-weight: 600;
  color: #fff;
  background: rgba(0, 0, 0, .45);
  border-radius: 999px;
  padding: 1px 8px;
}
.col-info { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.col-name { font-weight: 600; color: var(--text-1); }
.col-sub, .col-note { font-size: var(--fs-12); color: var(--text-3); }
.col-actions {
  display: flex;
  gap: 2px;
  flex-wrap: wrap;
  opacity: 0;
  transition: opacity .18s ease;
}
.col-card:hover .col-actions { opacity: 1; }
.col-empty { grid-column: 1 / -1; }
.cover-upload { padding: 0; border: 0; background: transparent; }
.cover-preview {
  width: 100%; aspect-ratio: 16 / 10; border-radius: 10px;
  background: var(--bg-subtle) center / cover no-repeat;
  border: 1px dashed var(--border);
  display: flex; align-items: center; justify-content: center;
  position: relative; cursor: pointer;
}
.cover-hint { display: flex; flex-direction: column; align-items: center; gap: 6px; color: var(--text-3); font-size: 12.5px; }
.cover-del {
  position: absolute; right: 8px; top: 8px;
  border: 0; border-radius: 999px; padding: 3px 9px; font-size: 12px;
  background: rgba(0, 0, 0, .55); color: #fff; cursor: pointer;
}

@media (max-width: 767px) {
  .col-grid { grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: var(--s-3); }
  .col-actions { opacity: 1; }
  .col-cover { aspect-ratio: 4 / 3; }
}
</style>