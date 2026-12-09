<template>
  <div class="empty-state">
    <el-icon class="empty-state__icon"><component :is="iconComp" /></el-icon>
    <p class="empty-state__title">{{ title }}</p>
    <p v-if="description" class="empty-state__desc">{{ description }}</p>
    <div v-if="$slots.default" class="empty-state__action">
      <slot />
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import * as Icons from '@element-plus/icons-vue'

const props = defineProps({
  icon: { type: [String, Object], default: 'Box' },
  title: { type: String, default: '还没有内容' },
  description: { type: String, default: '' }
})

const iconComp = computed(() => (typeof props.icon === 'string' ? Icons[props.icon] || Icons.Box : props.icon))
</script>

<style scoped>
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: var(--s-8) var(--s-4);
}
.empty-state__icon {
  font-size: 48px;
  color: var(--text-3);
  opacity: .55;
  margin-bottom: var(--s-3);
}
.empty-state__title {
  margin: 0;
  font-size: var(--fs-14);
  font-weight: 600;
  color: var(--text-2);
}
.empty-state__desc {
  margin: 6px 0 0;
  font-size: var(--fs-12);
  color: var(--text-2);
  max-width: 320px;
}
.empty-state__action { margin-top: var(--s-4); }
</style>