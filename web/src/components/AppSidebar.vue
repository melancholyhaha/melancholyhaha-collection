<template>
  <el-menu router :default-active="route.path" :default-openeds="openGroups" class="sidebar-menu">
    <el-menu-item index="/">
      <el-icon><component :is="Icons.HomeFilled" /></el-icon>
      <span>首页</span>
    </el-menu-item>
    <el-sub-menu v-for="(items, g) in groups" :key="g" :index="g">
      <template #title>
        <el-icon><component :is="GROUP_ICONS[g] || Icons.Menu" /></el-icon>
        <span>{{ g }}</span>
      </template>
      <template v-for="i in items" :key="i.path">
        <el-sub-menu v-if="i.children && i.children.length" :index="'sub-' + i.path">
          <template #title>
            <el-icon><component :is="Icons[i.icon] || Icons.Menu" /></el-icon>
            <span>{{ i.name }}</span>
          </template>
          <el-menu-item v-for="c in i.children" :key="c.path" :index="c.path">
            <el-icon><component :is="Icons[c.icon] || Icons.Menu" /></el-icon>
            <span>{{ c.name }}</span>
          </el-menu-item>
        </el-sub-menu>
        <el-menu-item v-else :index="i.path">
          <el-icon><component :is="Icons[i.icon] || Icons.Menu" /></el-icon>
          <span>{{ i.name }}</span>
        </el-menu-item>
      </template>
    </el-sub-menu>
    <el-menu-item index="/settings">
      <el-icon><component :is="Icons.Setting" /></el-icon>
      <span>设置</span>
    </el-menu-item>
  </el-menu>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import * as Icons from '@element-plus/icons-vue'
import { NAV_ITEMS } from '../nav-items.js'

const GROUP_ICONS = { 学业: 'Medal', 生活: 'Basketball', 家人: 'User', 杂项: 'Box' }

const route = useRoute()
const groups = computed(() => {
  const g = {}
  for (const i of NAV_ITEMS) (g[i.group] = g[i.group] || []).push(i)
  return g
})

const openGroups = computed(() => Object.keys(groups.value))
</script>

<style scoped>
.sidebar-menu { border-right: none; height: 100vh; }
.sidebar-menu :deep(.el-sub-menu__title) {
  font-size: 12px; color: var(--el-text-color-secondary); letter-spacing: 2px;
}
</style>