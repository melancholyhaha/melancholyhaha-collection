<template>
  <div class="empty-state">
    <el-icon class="es-icon"><component :is="icon" /></el-icon>
    <div class="es-text">{{ text }}</div>
    <div v-if="$slots.default" class="es-action"><slot /></div>
  </div>
</template>

<script setup>
import { Box } from '@element-plus/icons-vue'

defineProps({
  text: { type: String, default: '这里还没有内容' },
  icon: { type: Object, default: () => Box }
})
</script>

<style scoped>
.empty-state { display: flex; flex-direction: column; align-items: center; gap: var(--s-3); padding: 40px var(--s-4); }
.es-icon { font-size: 48px; color: var(--text-3); }
.es-text { font-size: 14px; color: var(--text-3); }
.es-action { margin-top: var(--s-1); }
</style>