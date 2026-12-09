<template>
  <div ref="rootRef" class="gsearch" :class="{ 'is-open': open }">
    <div class="gsearch__box">
      <el-icon class="gsearch__icon"><Search /></el-icon>
      <input
        ref="inputRef"
        v-model="kw"
        class="gsearch__input"
        :placeholder="placeholder"
        @focus="open = true"
        @input="onInput"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.enter.prevent="submit()"
        @keydown.esc="close()"
      />
      <button v-if="kw" type="button" class="gsearch__clear" title="清空（Ctrl+Z 撤回）" @click="clear">×</button>
      <kbd class="gsearch__kbd">Ctrl K</kbd>
    </div>

    <div v-if="open" class="gsearch__panel">
      <template v-if="!kw.trim()">
        <div class="gs-sec">
          <div class="gs-sec__t">热门</div>
          <div class="gs-chips">
            <button v-for="h in HOT" :key="h" type="button" class="gs-chip" @click="pick(h)">{{ h }}</button>
          </div>
        </div>
        <div v-if="recent.length" class="gs-sec">
          <div class="gs-sec__t">最近搜过</div>
          <button v-for="r in recent" :key="r" type="button" class="gs-row" @click="pick(r)">
            <span class="gs-row__t">{{ r }}</span>
          </button>
        </div>
      </template>

      <template v-else>
        <div class="gs-tabs">
          <button type="button" :class="{ on: filter === 'all' }" @click="filter = 'all'">全部 {{ results.length }}</button>
          <button
            v-for="g in groups" :key="g.key" type="button"
            :class="{ on: filter === g.key }"
            @click="filter = g.key"
          >{{ g.label }} {{ g.items.length }}</button>
        </div>
        <div class="gs-list">
          <button
            v-for="(it, i) in shown" :key="it.type + '-' + it.id + '-' + i"
            type="button" class="gs-row" :class="{ on: i === active }"
            @mouseenter="active = i" @click="go(it)"
          >
            <span class="gs-row__k">{{ typeLabel(it.type) }}</span>
            <span class="gs-row__t">{{ it.title }}</span>
            <span class="gs-row__s">{{ it.subtitle }}</span>
          </button>
          <div v-if="!shown.length" class="gs-empty">
            {{ loading ? '搜索中…' : '没找到，换个词试试' }}
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, nextTick, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { Search } from '@element-plus/icons-vue'
import { get } from '../api'

const router = useRouter()
const rootRef = ref(null)
const inputRef = ref(null)
const kw = ref('')
const open = ref(false)
const loading = ref(false)
const results = ref([])
const filter = ref('all')
const active = ref(0)
const hidden = ref('')
const recent = ref(loadRecent())

const HOT = ['高数', '待办', '身份证', '健身', '游戏', '期末']
const placeholder = '搜全部：课程、待办、账目、日记…'

const LABELS = {
  course: '课表', todo: '待办', diary: '日记', collection: '收藏',
  agenda: '日程', diet: '饮食', entertainment: '游戏', family: '家人',
  finance: '财务', fitness: '健身', habit: '打卡', study: '学业',
  stuff_card: '校园卡', stuff_docs: '证件', stuff_items: '物品', stuff_travel: '出行'
}
function typeLabel(t) { return LABELS[t] || '其他' }

const groups = computed(() => {
  const map = new Map()
  for (const it of results.value) {
    if (!map.has(it.type)) map.set(it.type, [])
    map.get(it.type).push(it)
  }
  return [...map].map(([key, items]) => ({ key, label: typeLabel(key), items }))
})

const shown = computed(() => {
  if (filter.value === 'all') return results.value
  return results.value.filter(it => it.type === filter.value)
})

function loadRecent() {
  try { return JSON.parse(localStorage.getItem('lm-recent-search') || '[]') } catch { return [] }
}

let timer = null
function onInput() {
  clearTimeout(timer)
  const q = kw.value.trim()
  if (!q) { results.value = []; return }
  timer = setTimeout(() => run(q), 220)
}

async function run(q) {
  loading.value = true
  try {
    const rows = await get(`/api/search?q=${encodeURIComponent(q)}&scope=all`)
    results.value = Array.isArray(rows) ? rows : []
    filter.value = 'all'
    active.value = 0
  } catch {
    results.value = []
  } finally {
    loading.value = false
  }
}

function move(step) {
  const n = shown.value.length
  if (!n) return
  active.value = (active.value + step + n) % n
}

function submit() {
  const it = shown.value[active.value]
  if (it) go(it)
}

function go(it) {
  pushRecent(kw.value)
  close()
  kw.value = ''
  results.value = []
  router.push({ path: it.route, query: it.query || {} })
}

function pick(word) {
  kw.value = word
  nextTick(() => run(word))
}

function pushRecent(q) {
  const v = String(q || '').trim()
  if (!v) return
  recent.value = [v, ...recent.value.filter(x => x !== v)].slice(0, 8)
  localStorage.setItem('lm-recent-search', JSON.stringify(recent.value))
}

function clear() {
  hidden.value = kw.value
  kw.value = ''
  results.value = []
}

function undo() {
  if (!hidden.value) return
  kw.value = hidden.value
  hidden.value = ''
  onInput()
}

function close() { open.value = false }

function onDocClick(e) {
  if (!rootRef.value?.contains(e.target)) close()
}

function onKey(e) {
  const k = e.key.toLowerCase()
  if ((e.ctrlKey || e.metaKey) && k === 'k') {
    e.preventDefault()
    inputRef.value?.focus()
    open.value = true
  }
  if ((e.ctrlKey || e.metaKey) && k === 'z' && document.activeElement === inputRef.value) {
    e.preventDefault()
    undo()
  }
  if (e.key === 'Escape') close()
}

onMounted(() => {
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onKey)
})
onUnmounted(() => {
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('keydown', onKey)
  clearTimeout(timer)
})
</script>

<style scoped>
.gsearch { position: relative; width: 100%; max-width: 420px; }

.gsearch__box {
  display: flex; align-items: center; gap: 8px;
  height: 40px; padding: 0 12px;
  border-radius: 999px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  box-shadow: var(--sh-card);
  transition: box-shadow var(--t-fast), border-color var(--t-fast);
}
.gsearch.is-open .gsearch__box,
.gsearch__box:focus-within {
  border-color: var(--brand-500);
  box-shadow: 0 0 0 3px var(--brand-50);
}
.gsearch__icon { color: var(--text-3); font-size: 16px; }
.gsearch__input {
  flex: 1; min-width: 0; border: 0; outline: 0; background: transparent;
  font-size: var(--fs-14); color: var(--text-1);
}
.gsearch__input::placeholder { color: var(--text-3); }
.gsearch__clear {
  border: 0; background: transparent; cursor: pointer;
  color: var(--text-3); font-size: 18px; line-height: 1; padding: 0 2px;
}
.gsearch__kbd {
  font: 11px/1 ui-monospace, monospace; color: var(--text-3);
  border: 1px solid var(--border); border-radius: 5px; padding: 3px 5px;
  white-space: nowrap;
}

.gsearch__panel {
  position: absolute; z-index: 3000; top: calc(100% + 8px); left: 0; right: 0;
  max-height: 460px; overflow: auto;
  border-radius: var(--r-lg); padding: 8px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  box-shadow: var(--sh-pop);
}

.gs-sec { padding: 6px 6px 10px; }
.gs-sec__t { font-size: var(--fs-12); color: var(--text-3); margin-bottom: 6px; }
.gs-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.gs-chip {
  border: 1px solid var(--border); background: var(--bg-subtle);
  color: var(--text-2); border-radius: 999px; padding: 5px 12px; font-size: var(--fs-13); cursor: pointer;
}
.gs-chip:hover { border-color: var(--brand-500); color: var(--brand-600); }

.gs-tabs { display: flex; gap: 6px; overflow-x: auto; padding: 4px 4px 10px; border-bottom: 1px solid var(--border); }
.gs-tabs button {
  flex: 0 0 auto; border: 0; background: transparent; color: var(--text-3);
  font-size: var(--fs-13); padding: 5px 9px; border-radius: 8px; cursor: pointer;
  white-space: nowrap;
}
.gs-tabs button.on { color: var(--brand-600); background: var(--brand-50); font-weight: 600; }

.gs-list { display: flex; flex-direction: column; padding: 4px; }
.gs-row {
  display: flex; align-items: baseline; gap: 8px; width: 100%;
  border: 0; background: transparent; text-align: left; cursor: pointer;
  padding: 9px 8px; border-radius: 9px;
}
.gs-row.on { background: var(--brand-50); }
.gs-row__k { flex: 0 0 auto; font-size: var(--fs-11); color: var(--brand-600); background: var(--brand-50); border-radius: 5px; padding: 2px 6px; }
.gs-row__t { flex: 0 1 auto; font-size: var(--fs-14); color: var(--text-1); font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gs-row__s { flex: 1 1 0; min-width: 0; font-size: var(--fs-12); color: var(--text-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gs-empty { padding: 22px 10px; text-align: center; color: var(--text-3); font-size: var(--fs-13); }

@media (max-width: 767px) {
  .gsearch { max-width: 100%; }
  .gsearch__kbd { display: none; }
  .gsearch__panel { max-height: 60vh; }
}
</style>