<template>
  <div class="wallpaper-layer" aria-hidden="true" />
  <el-container class="shell">
    <el-aside :width="asideWidth" class="side" :class="{ 'side-open': drawerOpen, 'is-rail': isTablet }">
      <AppSidebar :rail="isTablet" />
    </el-aside>
    <div class="side-mask" :class="{ show: drawerOpen }" @click="drawerOpen = false" />

    <el-main ref="mainRef" class="main">
      <div class="global-search-wrap">
        <GlobalSearchBar />
      </div>
      <router-view v-slot="{ Component }">
        <component :is="Component" class="page page-enter" />
      </router-view>
    </el-main>
  </el-container>

  <el-button class="hamburger" :icon="Menu" circle aria-label="打开菜单" @click="drawerOpen = true" />
  <div v-if="isMobile && route.path !== '/settings'" class="notice-wrap">
    <el-button class="search-trigger" :icon="Search" circle aria-label="全局搜索（Ctrl+K）" @click="ui.openSearch()" />
    <NoticeBell />
  </div>
  <SearchPalette v-model="ui.searchOpen" />

  <!-- 液态玻璃折射滤镜：全局只定义一次，classic 下无引用 -->
  <svg width="0" height="0" style="position:absolute" aria-hidden="true">
    <filter id="lg-refract" x="0%" y="0%" width="100%" height="100%" filterUnits="objectBoundingBox">
      <feTurbulence type="fractalNoise" baseFrequency="0.008 0.008" numOctaves="1" seed="5" result="turbulence" />
      <feComponentTransfer in="turbulence" result="mapped">
        <feFuncR type="gamma" amplitude="1" exponent="10" offset="0.5" />
        <feFuncG type="gamma" amplitude="0" exponent="1" offset="0" />
        <feFuncB type="gamma" amplitude="0" exponent="1" offset="0.5" />
      </feComponentTransfer>
      <feGaussianBlur in="turbulence" stdDeviation="3" result="softMap" />
      <feSpecularLighting in="softMap" surfaceScale="5" specularConstant="1" specularExponent="100" lighting-color="white" result="specLight">
        <fePointLight x="-200" y="-200" z="300" />
      </feSpecularLighting>
      <feComposite in="specLight" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="litImage" />
      <feDisplacementMap in="SourceGraphic" in2="softMap" scale="34" xChannelSelector="R" yChannelSelector="G" />
    </filter>
  </svg>
</template>

<script setup>
import AppSidebar from './components/AppSidebar.vue'
import GlobalSearchBar from './components/GlobalSearchBar.vue'
import NoticeBell from './components/NoticeBell.vue'
import SearchPalette from './components/SearchPalette.vue'
import { useBreakpoint } from './composables/useBreakpoint'
import { useSettingsStore } from './stores/settings'
import { useNoticeStore } from './stores/notice'
import { useUiStore } from './stores/ui'
import { ref, computed, watch, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { Menu, Search } from '@element-plus/icons-vue'

const settings = useSettingsStore()
const notice = useNoticeStore()
const ui = useUiStore()
const { isMobile, isTablet } = useBreakpoint()

// 移动端抽屉侧栏：路由跳转后自动收起
const route = useRoute()
const mainRef = ref(null)
const drawerOpen = ref(false)

watch(() => route.fullPath, () => {
  drawerOpen.value = false
  if (mainRef.value?.$el) mainRef.value.$el.scrollTop = 0
})
watch(isMobile, (m) => { if (!m) drawerOpen.value = false })

// 桌面 210 / 平板 64 图标条 / 手机 240 抽屉
const asideWidth = computed(() => (isMobile.value ? '240px' : isTablet.value ? '64px' : '210px'))

onMounted(() => {
  if (!settings.loaded) settings.load()
  notice.startPolling()
})
</script>

<style>
html, body, #app { margin: 0; height: 100%; }
body { overscroll-behavior-y: none; }

.shell { height: 100vh; overflow: hidden; }

.side {
  background: var(--bg-card);
  border-right: 1px solid var(--border);
  transition: width .2s var(--ease);
  overflow: hidden;
  flex-shrink: 0;
}

.main {
  height: 100vh;
  overflow-y: auto;
  overflow-x: hidden;
  background: var(--bg-page);
}

.global-search-wrap {
  position: sticky;
  top: 0;
  z-index: 100;
  display: flex;
  justify-content: flex-end;
  padding: 10px 0 6px;
  pointer-events: none;
}
.global-search-wrap > * { pointer-events: auto; }

.notice-wrap { position: fixed; top: 14px; right: 18px; z-index: var(--z-float); display: flex; align-items: center; gap: 8px; }

/* 大字模式（×1.5 适配）：字号由令牌缩放，这里只修组件高度与行高 */
html.big-font .el-button { font-size: 17px; height: auto; padding: 10px 18px; }
html.big-font .el-button--large { font-size: 21px; }
html.big-font .el-input__inner { font-size: 17px; }
html.big-font .el-form-item__label { font-size: 17px; }
html.big-font .el-menu-item { font-size: 18px; height: auto; line-height: 1.6; padding-top: 10px; padding-bottom: 10px; }
html.big-font .el-card__body { font-size: 17px; }
html.big-font .el-table { font-size: 16px; }
html.big-font .el-tabs__item { font-size: 18px; }
html.big-font .card { padding: calc(16px * 1.2); }
html.big-font .card-title { margin-bottom: 12px; }
html.big-font .agenda-row { padding: 8px 0; }

.hamburger { display: none; }
.side-mask { display: none; }

/* ---------- 手机：抽屉 ---------- */
@media (max-width: 767px) {
  .side {
    position: fixed; top: 0; left: 0; bottom: 0; z-index: var(--z-aside);
    transform: translateX(-100%);
    transition: transform .25s var(--ease);
    box-shadow: var(--sh-pop);
  }
  .side.side-open { transform: translateX(0); }
  .side-mask {
    display: block; position: fixed; inset: 0; z-index: var(--z-mask);
    background: rgba(16, 24, 40, .45);
    opacity: 0; pointer-events: none; transition: opacity .2s;
    backdrop-filter: blur(2px);
  }
  .side-mask.show { opacity: 1; pointer-events: auto; }
  .hamburger {
    display: inline-flex;
    position: fixed; top: 10px; left: 12px; z-index: var(--z-float);
    background: var(--bg-card);
    border-color: var(--border);
    box-shadow: var(--sh-card);
  }
  .notice-wrap { top: 10px; right: 12px; }
}
</style>