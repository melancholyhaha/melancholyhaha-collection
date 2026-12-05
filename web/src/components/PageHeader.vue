<template>
  <header class="page-header">
    <div class="page-header__main">
      <h1 class="page-header__title">
        {{ title }}
        <slot name="badge" />
      </h1>
      <p v-if="subtitle" class="page-header__sub">{{ subtitle }}</p>
      <slot name="meta" />
    </div>
    <div v-if="$slots.default" class="page-header__actions">
      <slot />
    </div>
  </header>
</template>

<script setup>
defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' }
})
</script>

<style scoped>
.page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--s-3);
  margin-bottom: var(--s-5);
  /* 右上角固定着通知铃，标题行让出位置 */
  padding-right: 52px;
}
.page-header__main { min-width: 0; }
.page-header__title {
  display: flex;
  align-items: center;
  gap: var(--s-2);
  margin: 0;
  font-size: var(--fs-22);
  font-weight: 650;
  line-height: 1.3;
  color: var(--text-1);
  letter-spacing: -.01em;
}
.page-header__sub {
  margin: 4px 0 0;
  font-size: var(--fs-13);
  color: var(--text-3);
}
.page-header__actions {
  display: flex;
  align-items: center;
  gap: var(--s-2);
  flex-wrap: wrap;
  flex-shrink: 0;
}
@media (max-width: 767px) {
  .page-header { padding-right: 0; }
  .page-header__title { font-size: var(--fs-18); }
  .page-header__actions { width: 100%; }
}
</style>