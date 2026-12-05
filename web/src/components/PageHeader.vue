<template>
  <div class="page-header">
    <div class="ph-text">
      <h1 class="ph-title">{{ title }}</h1>
      <div v-if="subtitle" class="ph-sub">{{ subtitle }}</div>
      <slot name="sub" />
    </div>
    <div v-if="$slots.default" class="ph-actions">
      <slot />
    </div>
  </div>
</template>

<script setup>
defineProps({
  title: { type: String, default: '' },
  subtitle: { type: String, default: '' }
})
</script>

<style scoped>
.page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--s-4);
  margin-bottom: var(--s-4);
}
.ph-text { min-width: 0; }
.ph-title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  line-height: 1.3;
  color: var(--text-1);
}
.ph-sub {
  margin-top: 4px;
  font-size: 12px;
  color: var(--text-3);
}
.ph-actions {
  display: flex;
  align-items: center;
  gap: var(--s-2);
  flex-shrink: 0;
}
@media (max-width: 767px) {
  .page-header { flex-direction: column; align-items: stretch; }
  .ph-actions { justify-content: flex-end; }
}
</style>