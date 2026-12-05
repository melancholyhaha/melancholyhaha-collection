<template>
  <div class="data-list">
    <!-- 桌面 / 平板：表格 -->
    <el-table v-if="!isMobile" :data="rows" v-bind="$attrs">
      <slot />
    </el-table>

    <!-- 手机：卡片流（DOM 里没有表格，20 行 × 6 列也不会卡） -->
    <div v-else class="card-list">
      <div v-for="(row, i) in rows" :key="rowKey ? row[rowKey] : i" class="card-list__item">
        <slot name="card" :row="row" :index="i" />
      </div>
      <div v-if="!rows || !rows.length" class="data-list__empty">
        {{ emptyText }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { useBreakpoint } from '../composables/useBreakpoint'

defineOptions({ inheritAttrs: false })

defineProps({
  rows: { type: Array, default: () => [] },
  rowKey: { type: String, default: '' },
  emptyText: { type: String, default: '暂时没有记录' }
})

const { isMobile } = useBreakpoint()
</script>

<style scoped>
.data-list { width: 100%; }
.data-list__empty {
  text-align: center;
  color: var(--text-3);
  font-size: var(--fs-13);
  padding: var(--s-6) 0;
}
</style>