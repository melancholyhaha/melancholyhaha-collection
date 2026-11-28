<template>
  <el-menu router :default-active="route.path" :default-openeds="openGroups" class="sidebar-menu">
    <el-menu-item index="/">
      <el-icon><component :is="Icons.HomeFilled" /></el-icon>
      <span>首页</span>
    </el-menu-item>
    <el-sub-menu v-for="(items, g) in groups" :key="g" :index="g" class="group-sub">
      <template #title>
        <el-icon><component :is="GROUP_ICONS[g] || Icons.Menu" /></el-icon>
        <span>{{ g }}</span>
      </template>
      <template v-for="i in items" :key="i.path">
        <el-sub-menu v-if="i.children && i.children.length" :index="'sub-' + i.path" class="sub-fin">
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
import { NAV_ITEMS, GROUP_ICONS } from '../nav-items.js'

const route = useRoute()
const groups = computed(() => {
  const g = {}
  for (const i of NAV_ITEMS.filter(x => x.path !== '/')) (g[i.group] = g[i.group] || []).push(i)
  return g
})

const openGroups = computed(() => Object.keys(groups.value))
</script>

<style scoped>
.sidebar-menu { border-right: none; height: 100vh; }
/* 组级标题（学业/工作/生活/家人/杂项）：分组小字风格 */
.sidebar-menu :deep(.group-sub > .el-sub-menu__title) {
  font-size: 12px; color: var(--el-text-color-secondary); letter-spacing: 2px;
}
/* 带子级的页面项（如财务）：与健身/饮食等菜单项完全同款（高度/字号/颜色/内边距对齐） */
.sidebar-menu :deep(.sub-fin > .el-sub-menu__title) {
  height: 56px; line-height: 56px; font-size: 14px; color: var(--el-menu-text-color);
  padding: 0 20px; letter-spacing: normal;
}
/* 子级页面项缩进与父级对齐 */
.sidebar-menu :deep(.sub-fin .el-menu-item) {
  font-size: 14px;
}
/* 财务行隐藏折叠箭头：视觉与健身/饮食/游戏·娱乐完全一致（点击行仍可展开子菜单） */
.sidebar-menu :deep(.sub-fin > .el-sub-menu__title .el-sub-menu__icon-arrow) {
  display: none;
}
</style>