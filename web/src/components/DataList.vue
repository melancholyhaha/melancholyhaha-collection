<template>
  <!-- 桌面/平板：表格；手机：卡片流（matchMedia 驱动，不靠 CSS 隐藏） -->
  <el-table v-if="!isMobile" :data="rows" v-bind="$attrs">
    <slot />
  </el-table>
  <div v-else class="card-list">
    <div v-for="(r, i) in rows" :key="i" class="card-list__item">
      <slot name="card" :row="r">
        <div class="card-list__title">{{ r[fields?.[0]?.prop] }}</div>
        <div v-for="f in fields?.slice(1)" :key="f.prop" class="card-list__row">
          <span class="card-list__label">{{ f.label }}</span>
          <span class="card-list__value">{{ r[f.prop] }}</span>
        </div>
        <div v-if="$slots.actions" class="card-list__actions"><slot name="actions" :row="r" /></div>
      </slot>
    </div>
  </div>
</template>

<script setup>
import { useBreakpoint } from '../composables/useBreakpoint'

defineProps({
  rows: { type: Array, required: true },
  fields: { type: Array, default: null }
})
const { isMobile } = useBreakpoint()
</script>

<style scoped>
.card-list { display: flex; flex-direction: column; gap: 10px; }
.card-list__item {
  background: var(--bg-card); border: 1px solid var(--border);
  border-radius: var(--r-md); box-shadow: var(--sh-card); padding: var(--s-4);
}
.card-list__title { font-weight: 600; color: var(--text-1); margin-bottom: 6px; display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.card-list__amount { font-size: 16px; font-variant-numeric: tabular-nums; color: var(--text-1); }
.card-list__row { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; padding: 3px 0; }
.card-list__label { color: var(--text-3); flex-shrink: 0; }
.card-list__value { color: var(--text-2); text-align: right; word-break: break-all; }
.card-list__actions { margin-top: 8px; display: flex; justify-content: flex-end; gap: 8px; }
</style>