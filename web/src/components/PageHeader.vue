<template>
  <header class="page-header">
    <div class="page-header__main">
      <h1 class="page-header__title">
        {{ title }}
        <slot name="badge" />
        <span v-if="!isHome" class="page-header__utils">
          <button v-if="search && !isSettings" type="button" class="page-header__icon" title="全局搜索（Ctrl+K）" @click="ui.openSearch()">
            <el-icon><Search /></el-icon>
          </button>
          <NoticeBell />
        </span>
      </h1>
      <p v-if="subtitle" class="page-header__sub">{{ subtitle }}</p>
      <slot name="meta" />
    </div>
    <div v-if="isHome" class="page-header__search">
      <RemoteSearch placeholder="搜全部：课程、待办、账目、日记…" hint="搜索全部内容 · 点结果直接跳转" :limit="6" />
    </div>
    <div v-if="$slots.default" class="page-header__actions">
      <slot />
    </div>
  </header>
</template>

<script setup>
import { computed } from 'vue'
import { Search } from '@element-plus/icons-vue'
import { useRoute } from 'vue-router'
import NoticeBell from './NoticeBell.vue'
import RemoteSearch from './RemoteSearch.vue'
import { useUiStore } from '../stores/ui'

defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  search: { type: Boolean, default: true }
})

const ui = useUiStore()
const route = useRoute()
const isSettings = computed(() => route.path === '/settings')
const isHome = computed(() => route.path === '/')
</script>

<style scoped>
.page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--s-3);
  margin-bottom: var(--s-5);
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
.page-header__utils {
  display: inline-flex;
  align-items: center;
  gap: var(--s-1);
  margin-left: var(--s-2);
}
.page-header__icon {
  width: 32px; height: 32px;
  display: inline-flex; align-items: center; justify-content: center;
  border: 1px solid transparent; border-radius: var(--r-sm);
  background: transparent; color: var(--text-2);
  font-size: 16px; cursor: pointer;
  transition: background var(--t-fast), border-color var(--t-fast);
}
.page-header__icon:hover { background: var(--bg-subtle); border-color: var(--border); }
.page-header__sub {
  margin: 4px 0 0;
  font-size: var(--fs-13);
  color: var(--text-3);
}
.page-header__actions {
  display: flex;
  align-items: center;
  gap: var(--s-2);
  flex-shrink: 0;
}
.page-header__search { flex: 0 0 320px; max-width: 320px; min-width: 0; }
@media (max-width: 767px) {
  .page-header { flex-wrap: wrap; }
  .page-header__search { flex-basis: 100%; max-width: 100%; margin-top: var(--s-2); }
}
@media (max-width: 767px) {
  .page-header__title { font-size: var(--fs-18); }
  .page-header__utils { display: none; }
  .page-header__actions {
    width: 100%;
    overflow-x: auto;
    scrollbar-width: none;
    -webkit-overflow-scrolling: touch;
    padding-bottom: 2px;
  }
  .page-header__actions::-webkit-scrollbar { display: none; }
  .page-header__actions > * { flex: 0 0 auto; }
}
</style>