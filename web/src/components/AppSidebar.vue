<template>
  <el-menu router :default-active="route.path" class="sidebar-menu">
    <el-menu-item index="/">
      <el-icon><component :is="Icons.HomeFilled" /></el-icon>
      <span>首页</span>
    </el-menu-item>
    <template v-for="(items, g) in groups" :key="g">
      <div class="group-title">{{ g }}</div>
      <el-menu-item v-for="i in items" :key="i.path" :index="i.path">
        <el-icon><component :is="Icons[i.icon] || Icons.Menu" /></el-icon>
        <span>{{ i.name }}</span>
      </el-menu-item>
    </template>
    <div class="group-title">系统</div>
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
import { NAV_ITEMS } from '../router'

const route = useRoute()
const groups = computed(() => {
  const g = {}
  for (const i of NAV_ITEMS) (g[i.group] = g[i.group] || []).push(i)
  return g
})
</script>

<style scoped>
.sidebar-menu { border-right: none; height: 100vh; }
.group-title {
  font-size: 12px; color: var(--el-text-color-secondary);
  padding: 14px 20px 4px; letter-spacing: 2px;
}
</style>