<template>
  <div class="search-input-wrap">
    <el-input
      v-model="q"
      :placeholder="placeholder"
      clearable
      :prefix-icon="Search"
      @input="onInput"
    />
    <p v-if="shownHint" class="search-hint">{{ shownHint }}</p>
  </div>
</template>

<script setup>
import { ref, computed, onUnmounted } from 'vue'
import { Search } from '@element-plus/icons-vue'

const props = defineProps({
  placeholder: { type: String, default: '搜索…' },
  scope: { type: String, default: '' },
  remote: { type: Boolean, default: false },
  hint: { type: String, default: '' }
})
const emit = defineEmits(['search'])

const q = ref('')
let timer = null

const shownHint = computed(() => {
  if (props.hint) return props.hint
  return props.remote ? '搜索全部内容' : '只搜索本页内容 · Ctrl+K 搜全部'
})

// 250ms 防抖：remote 模式交给父页面走后端，否则本地过滤
function onInput(v) {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    const kw = String(v || '').trim()
    if (props.remote) emit('search', kw, { remote: true, scope: props.scope })
    else emit('search', kw)
  }, 250)
}
onUnmounted(() => { if (timer) clearTimeout(timer) })
</script>

<style scoped>
.search-input-wrap { max-width: 320px; }
.search-hint { margin: 4px 0 0; font-size: 11px; color: var(--text-3); }
</style>