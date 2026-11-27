<template>
  <el-container class="shell">
    <el-aside width="210px" class="side">
      <AppSidebar />
    </el-aside>
    <el-main class="main">
      <router-view />
    </el-main>
  </el-container>
  <div class="notice-wrap">
    <NoticeBell />
  </div>
</template>

<script setup>
import AppSidebar from './components/AppSidebar.vue'
import NoticeBell from './components/NoticeBell.vue'
import { useSettingsStore } from './stores/settings'
import { useNoticeStore } from './stores/notice'
import { onMounted } from 'vue'

const settings = useSettingsStore()
const notice = useNoticeStore()
onMounted(() => {
  if (!settings.loaded) settings.load()
  notice.startPolling()
})
</script>

<style>
html, body, #app { margin: 0; height: 100%; }
.shell { height: 100vh; }
.side { border-right: 1px solid var(--el-border-color); }
.main { background: var(--el-bg-color); }
.notice-wrap { position: fixed; top: 14px; right: 18px; z-index: 2000; }

/* 大字模式（×1.5 适配） */
html.big-font { font-size: 18px; }
html.big-font .el-button { font-size: 17px; }
html.big-font .el-button--large { font-size: 21px; }
html.big-font .el-input__inner { font-size: 17px; }
html.big-font .el-form-item__label { font-size: 17px; }
html.big-font .el-menu-item { font-size: 20px; height: 52px; }
html.big-font .el-card__body { font-size: 17px; }
html.big-font .el-table { font-size: 16px; }
html.big-font .el-tabs__item { font-size: 18px; }

.page-title { font-size: 22px; font-weight: 600; margin: 4px 0 16px; }
</style>