<template>
  <div class="page-header">
    <div>
      <div class="ph-title">{{ title }}</div>
      <div v-if="subtitle" class="ph-sub">{{ subtitle }}</div>
    </div>
    <div class="ph-actions"><slot /></div>
  </div>
</template>

<script setup>
defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' }
})
</script>

<style scoped>
.page-header { display: flex; align-items: center; justify-content: space-between; margin: 4px 0 16px; gap: 12px; flex-wrap: wrap; }
.ph-title { font-size: 22px; font-weight: 600; color: var(--text-1); }
.ph-sub { font-size: 13px; color: var(--text-3); margin-top: 2px; }
.ph-actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
</style>