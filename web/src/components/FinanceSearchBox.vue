<template>
  <div class="fin-search">
    <RemoteSearch placeholder="搜索全部财务记录" scope="finance" hint="只搜索财务 · 点结果跳对应页" />
  </div>
</template>

<script setup>
import RemoteSearch from './RemoteSearch.vue'
</script>

<style scoped>
.fin-search { max-width: 480px; margin-bottom: var(--s-3); }
</style>