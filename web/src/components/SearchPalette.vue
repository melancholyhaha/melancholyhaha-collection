<template>
  <el-dialog
    v-model="open"
    width="560px"
    :show-close="false"
    append-to-body
    align-center
    class="search-dialog"
    @opened="focusInput"
  >
    <el-input
      ref="inputRef"
      v-model="q"
      size="large"
      placeholder="搜索全部（课程、待办、日记、收藏…）"
      class="search-input"
      @keydown.down.prevent="onDown"
      @keydown.up.prevent="onUp"
      @keydown.enter.prevent="onEnter"
      @keydown.esc.prevent="open = false"
    />

    <div v-if="!q.trim()" class="search-hint">输入关键词开始搜索，回车打开结果</div>
    <div v-else-if="searched && !results.length" class="search-empty">没有找到相关内容</div>

    <div v-else class="search-list">
      <button
        v-for="(r, i) in results"
        :key="`${r.type}-${r.id}`"
        type="button"
        class="search-item"
        :class="{ 'is-active': i === active }"
        @mouseenter="active = i"
        @click="choose(r)"
      >
        <span class="search-item__emoji">{{ TYPE_META[r.type]?.emoji || '🔎' }}</span>
        <span class="search-item__body">
          <span class="search-item__title">
            <span v-for="(seg, j) in segments(r.title)" :key="j" :class="{ hit: seg.hit }">{{ seg.text }}</span>
          </span>
          <span class="search-item__sub">
            <span v-for="(seg, j) in segments(r.subtitle)" :key="j" :class="{ hit: seg.hit }">{{ seg.text }}</span>
          </span>
        </span>
        <span class="search-item__type">{{ TYPE_META[r.type]?.label || '' }}</span>
      </button>
    </div>

    <div class="search-foot">↑↓ 选择 · Enter 打开 · Esc 关闭</div>
  </el-dialog>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { get } from '../api'

const props = defineProps({ modelValue: { type: Boolean, default: false } })
const emit = defineEmits(['update:modelValue'])
const open = computed({
  get: () => props.modelValue,
  set: v => emit('update:modelValue', v)
})

const router = useRouter()
const TYPE_META = {
  course: { label: '课程', emoji: '📚' },
  todo: { label: '待办', emoji: '✅' },
  diary: { label: '日记', emoji: '📔' },
  collection: { label: '收藏', emoji: '⭐' }
}

const inputRef = ref(null)
const q = ref('')
const results = ref([])
const active = ref(0)
const searched = ref(false)
let timer = null

function focusInput() {
  nextTick(() => inputRef.value?.focus?.())
}

watch(q, v => {
  clearTimeout(timer)
  active.value = 0
  searched.value = false
  if (!v.trim()) {
    results.value = []
    return
  }
  timer = setTimeout(async () => {
    results.value = await get(`/api/search?q=${encodeURIComponent(v.trim())}`)
    searched.value = true
    active.value = 0
  }, 180)
})

watch(open, v => {
  if (v) {
    q.value = ''
    results.value = []
    searched.value = false
    active.value = 0
    focusInput()
  }
})

function onDown() {
  if (!results.value.length) return
  active.value = (active.value + 1) % results.value.length
}
function onUp() {
  if (!results.value.length) return
  active.value = (active.value - 1 + results.value.length) % results.value.length
}
function onEnter() {
  choose(results.value[active.value])
}
function choose(r) {
  if (!r) return
  router.push({ path: r.route, query: r.query || {} })
  open.value = false
}

// 关键词高亮：把文本切成命中/未命中片段，避免 v-html 注入
function segments(text) {
  const s = String(text ?? '')
  const key = q.value.trim()
  if (!key) return [{ text: s, hit: false }]
  const lower = s.toLowerCase()
  const k = key.toLowerCase()
  const out = []
  let i = 0
  while (i < s.length) {
    const idx = lower.indexOf(k, i)
    if (idx === -1) {
      out.push({ text: s.slice(i), hit: false })
      break
    }
    if (idx > i) out.push({ text: s.slice(i, idx), hit: false })
    out.push({ text: s.slice(idx, idx + key.length), hit: true })
    i = idx + key.length
  }
  return out.length ? out : [{ text: s, hit: false }]
}

function onKeydown(e) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    const p = router.currentRoute.value.path
    if (p === '/settings' || p === '/focus') return
    e.preventDefault()
    open.value = !open.value
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<style scoped>
.search-input { margin-bottom: var(--s-2); }
.search-hint, .search-empty {
  padding: var(--s-5) 0;
  text-align: center;
  color: var(--text-3);
  font-size: var(--fs-13);
}
.search-list { display: flex; flex-direction: column; gap: 2px; max-height: 360px; overflow-y: auto; }
.search-item {
  display: flex;
  align-items: center;
  gap: var(--s-3);
  width: 100%;
  padding: 8px 10px;
  border: none;
  border-radius: var(--r-8);
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.search-item.is-active { background: var(--brand-50); }
.search-item__emoji { font-size: 18px; }
.search-item__body { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.search-item__title {
  font-size: var(--fs-14);
  color: var(--text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.search-item__sub {
  font-size: var(--fs-12);
  color: var(--text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.search-item__type { font-size: var(--fs-11); color: var(--text-3); flex-shrink: 0; }
.hit { color: var(--brand-600); font-weight: 700; background: var(--brand-50); border-radius: 3px; }
.search-foot {
  margin-top: var(--s-3);
  padding-top: var(--s-2);
  border-top: 1px solid var(--border);
  font-size: var(--fs-11);
  color: var(--text-3);
  text-align: center;
}
</style>