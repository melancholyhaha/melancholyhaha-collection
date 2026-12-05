<template>
  <div class="data-list">
    <el-table v-if="!isMobile" v-bind="$attrs" :data="data">
      <slot />
    </el-table>
    <div v-else class="card-list">
      <div v-for="(row, i) in data" :key="row[rowKey] ?? i" class="dl-item card">
        <slot name="card" :row="row" :index="i" />
      </div>
      <div v-if="!data.length" class="dl-empty">
        <slot name="empty">暂无记录</slot>
      </div>
    </div>
  </div>
</template>

<script setup>
import { useBreakpoint } from '../composables/useBreakpoint'

defineOptions({ inheritAttrs: false })

defineProps({
  data: { type: Array, default: () => [] },
  rowKey: { type: String, default: 'id' }
})

const { isMobile } = useBreakpoint()
</script>

<style scoped>
.card-list { display: flex; flex-direction: column; gap: var(--s-2); }
.dl-item { padding: var(--s-3) var(--s-4); }
.dl-empty { padding: var(--s-5); text-align: center; color: var(--text-3); font-size: 13px; }
</style>