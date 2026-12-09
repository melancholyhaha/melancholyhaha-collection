<template>
  <div class="rs-wrap">
    <SearchInput :placeholder="placeholder" :hint="hint" remote :scope="scope" @search="run" />
    <ul v-if="showPanel && hits.length" class="rs-panel">
      <li v-for="h in hits" :key="h.type + '-' + h.id" class="rs-item" @click="go(h)">
        <span class="rs-type">{{ typeLabel(h.type) }}</span>
        <span class="rs-main">
          <span class="rs-title">{{ h.title }}</span>
          <span v-if="h.subtitle" class="rs-sub">{{ h.subtitle }}</span>
        </span>
      </li>
    </ul>
    <p v-else-if="showPanel && kw && !loading" class="rs-empty">没有匹配「{{ kw }}」</p>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import SearchInput from './SearchInput.vue'
import { get } from '../api'

const props = defineProps({
  placeholder: { type: String, default: '搜索…' },
  scope: { type: String, default: '' },
  hint: { type: String, default: '' },
  panel: { type: Boolean, default: true },
  limit: { type: Number, default: 8 }
})
const emit = defineEmits(['search', 'hits'])

const router = useRouter()
const hits = ref([])
const kw = ref('')
const loading = ref(false)
let seq = 0

const TYPE_LABEL = {
  course: '课程', todo: '待办', diary: '日记', collection: '收藏', finance: '账目',
  income: '收入', diet: '饮食', habit: '习惯', grade: '成绩', award: '竞赛证书',
  exam: '考试', exercise: '训练', workout: '训练记录', body: '体测', game: '游戏',
  show: '剧集', wishlist: '心愿', doc: '证件', item: '物品', card: '校园卡',
  travel: '出行', ticket: '票据', med: '用药', health: '健康', contact: '联系人'
}
function typeLabel(t) { return TYPE_LABEL[t] || t }

const showPanel = ref(props.panel)

async function run(v) {
  const k = String(v ?? '').trim()
  kw.value = k
  emit('search', k)
  if (!k) {
    hits.value = []
    emit('hits', [])
    return
  }
  const my = ++seq
  loading.value = true
  try {
    const url = `/api/search?q=${encodeURIComponent(k)}${props.scope ? `&scope=${props.scope}` : ''}`
    const rows = await get(url)
    if (my !== seq) return
    hits.value = rows.slice(0, props.limit)
    emit('hits', hits.value)
  } catch {
    if (my === seq) {
      hits.value = []
      emit('hits', [])
    }
  } finally {
    if (my === seq) loading.value = false
  }
}

function go(h) {
  hits.value = []
  router.push({ path: h.route, query: h.query || {} })
}
</script>

<style scoped>
.rs-wrap { position: relative; }
.rs-wrap :deep(.search-input-wrap) { max-width: 100%; }
.rs-panel {
  position: absolute;
  z-index: 30;
  left: 0;
  right: 0;
  margin: 6px 0 0;
  padding: 4px;
  list-style: none;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--r-md);
  box-shadow: 0 8px 26px rgba(16, 24, 40, .14);
  max-height: 320px;
  overflow-y: auto;
}
.rs-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 7px 9px;
  border-radius: var(--r-sm);
  cursor: pointer;
}
.rs-item:hover { background: var(--bg-subtle); }
.rs-type {
  flex: 0 0 auto;
  padding: 1px 6px;
  margin-top: 1px;
  border-radius: 999px;
  background: var(--brand-50);
  color: var(--brand-600);
  font-size: 10.5px;
  line-height: 16px;
}
.rs-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.rs-title {
  font-size: var(--fs-13);
  color: var(--text-1);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rs-sub {
  font-size: 11.5px;
  color: var(--text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rs-empty { margin: 6px 0 0; font-size: 11px; color: var(--text-3); }
</style>