<template>
  <div class="fin-search">
    <SearchInput placeholder="搜索全部财务记录" @search="onSearch" />
    <div v-if="kw && results.length" class="fin-search__list">
      <div v-for="r in results" :key="r.type + '-' + r.id" class="fin-search__item" @click="go(r)">
        <span class="fin-search__title truncate">{{ r.title }}</span>
        <span class="fin-search__sub muted">{{ r.subtitle }}</span>
      </div>
    </div>
    <div v-else-if="kw" class="fin-search__empty muted">没有匹配的财务记录</div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import SearchInput from './SearchInput.vue'
import { useFinanceSearch } from '../composables/useFinanceSearch'

const kw = ref('')
const results = ref([])
const fin = useFinanceSearch()
const router = useRouter()

onMounted(fin.load)

function onSearch(v) {
  kw.value = v
  results.value = v ? fin.filter(v) : []
}
function go(r) {
  router.push({ path: r.route, query: { id: r.id } })
}
</script>

<style scoped>
.fin-search { max-width: 480px; margin-bottom: var(--s-3); }
.fin-search__list {
  margin-top: var(--s-2);
  border: 1px solid var(--border);
  border-radius: var(--r-sm);
  background: var(--bg-card);
  box-shadow: var(--sh-pop);
  max-height: 280px;
  overflow: auto;
}
.fin-search__item {
  display: flex; align-items: center; justify-content: space-between; gap: var(--s-3);
  padding: 8px 12px; cursor: pointer; border-bottom: 1px solid var(--border);
}
.fin-search__item:last-child { border-bottom: none; }
.fin-search__item:hover { background: var(--bg-hover); }
.fin-search__title { font-size: var(--fs-13); color: var(--text-1); min-width: 0; }
.fin-search__sub { font-size: var(--fs-12); flex-shrink: 0; }
.fin-search__empty { padding: var(--s-3) 0; font-size: var(--fs-12); }
</style>