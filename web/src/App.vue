<template>
  <el-container class="shell">
    <el-aside width="210px" class="side" :class="{ 'side-open': drawerOpen }">
      <AppSidebar />
    </el-aside>
    <div class="side-mask" :class="{ show: drawerOpen }" @click="drawerOpen = false" />
    <el-main class="main">
      <router-view />
    </el-main>
  </el-container>
  <el-button class="hamburger" :icon="Menu" circle @click="drawerOpen = true" />
  <div class="notice-wrap">
    <NoticeBell />
  </div>
</template>

<script setup>
import AppSidebar from './components/AppSidebar.vue'
import NoticeBell from './components/NoticeBell.vue'
import { useSettingsStore } from './stores/settings'
import { useNoticeStore } from './stores/notice'
import { ref, watch, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { Menu } from '@element-plus/icons-vue'


const settings = useSettingsStore()
const notice = useNoticeStore()
// 移动端抽屉侧栏：路由跳转后自动收起
const route = useRoute()
const drawerOpen = ref(false)
watch(() => route.path, () => { drawerOpen.value = false })
onMounted(() => {
  if (!settings.loaded) settings.load()
  notice.startPolling()
})
</script>

<style>
html, body, #app { margin: 0; height: 100%; }
.shell { height: 100vh; }
.side { border-right: 1px solid var(--el-border-color); }
.main { background: var(--bg-page); }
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

.page-title { font-size: 22px; font-weight: 600; margin: 4px 0 16px; color: var(--text-1); }

/* 移动端（<=768px）：侧栏变抽屉 + 汉堡按钮 + 表格横滚 */
.hamburger { display: none; position: fixed; top: 10px; left: 10px; z-index: 2100; }
.side-mask { display: none; }

@media (max-width: 768px) {
  .side {
    position: fixed; top: 0; left: 0; bottom: 0; z-index: 2050;
    transform: translateX(-100%); transition: transform .25s ease;
    background: var(--el-bg-color);
  }
  .side.side-open { transform: translateX(0); }
  .side-mask {
    display: block; position: fixed; inset: 0; z-index: 2040;
    background: rgba(0, 0, 0, .4); opacity: 0; pointer-events: none; transition: opacity .2s;
  }
  .side-mask.show { opacity: 1; pointer-events: auto; }
  .hamburger { display: inline-flex; }
  .main { padding: 52px 12px 16px; }
  .notice-wrap { top: 10px; right: 10px; }
  /* 表格窄屏防列压扁，内部整体可横向滑动（页面本身不出横滚条） */
  .el-table .el-table__cell { white-space: nowrap; }
  .el-table__inner-wrapper { overflow-x: auto; }
  /* 手机可点目标 ≥44px */
  .el-button { min-height: 44px; }
  .el-button--small { min-height: 36px; padding: 0 14px; }
  .el-input__wrapper { min-height: 44px; }
}

/* 平板（768–1199）：侧栏收成 64px 图标条 */
@media (min-width: 768px) and (max-width: 1199px) {
  .side { width: 64px !important; }
  .side .brand-zone { justify-content: center; padding: 12px 8px; }
  .side .brand-zone .brand-text { display: none; }
  .side .el-menu-item, .side .el-sub-menu__title { justify-content: center; padding: 0 !important; }
  .side .el-menu-item span, .side .el-sub-menu__title span, .side .family-add-item span { display: none; }
  .side .family-add-item { justify-content: center; }
}
</style>