<template>
  <div class="search-input-wrap">
    <el-input
      v-model="q"
      :placeholder="placeholder"
      clearable
      :prefix-icon="Search"
      @input="onInput"
    />
  </div>
</template>

<script setup>
import { ref, onUnmounted } from 'vue'
import { Search } from '@element-plus/icons-vue'

defineProps({ placeholder: { type: String, default: '搜索…' } })
const emit = defineEmits(['search'])

const q = ref('')
let timer = null

// 250ms 防抖：本地过滤，不打后端
function onInput(v) {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => emit('search', String(v || '').trim()), 250)
}
onUnmounted(() => { if (timer) clearTimeout(timer) })
</script>

<style scoped>
.search-input-wrap { max-width: 320px; }
</style>