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
        <div v-else-if="i.add" class="family-add-item" @click="onAddFamily">
          <el-icon><component :is="Icons.Plus" /></el-icon>
          <span>＋ 添加家人</span>
        </div>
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
import { useSettingsStore } from '../stores/settings'
import { ElMessage, ElMessageBox } from 'element-plus'
import { toMemberArray } from '../utils/member.js'

const route = useRoute()
const st = useSettingsStore()
if (!st.loaded) st.load()

// 家人组动态项（设置里添加的家人，默认无）
const familyItems = computed(() => {
  return toMemberArray(st.s.familyMembers).map(n => ({ path: `/family/${encodeURIComponent(n)}`, name: n, icon: 'User', group: '家人' }))
})

const groups = computed(() => {
  const g = {}
  // 家人组常驻：已添加家人 + 固定「＋ 添加家人」入口（默认空也能点着加）
  for (const i of [...NAV_ITEMS.filter(x => x.path !== '/'), ...familyItems.value, { path: '__add-family__', name: '＋ 添加家人', icon: 'Plus', group: '家人', add: true }]) (g[i.group] = g[i.group] || []).push(i)
  return g
})

const openGroups = computed(() => {
  if (route.path.startsWith('/family/')) return ['家人']
  const cur = NAV_ITEMS.find(x => x.path === route.path || (x.children || []).some(c => c.path === route.path))
  return cur ? [cur.group] : []
})

// 导航里直接添加家人（不必去设置页）
async function onAddFamily() {
  try {
    const { value } = await ElMessageBox.prompt('输入家人称呼（如：妈妈、爸爸）', '添加家人', {
      confirmButtonText: '添加',
      cancelButtonText: '取消',
      inputPattern: /\S+/,
      inputErrorMessage: '称呼不能为空'
    })
    const n = (value || '').trim().slice(0, 10)
    if (!n) return
    const list = familyItems.value.map(x => x.name)
    if (list.includes(n)) { ElMessage.warning('已有该称呼'); return }
    await st.save({ familyMembers: [...list, n] })
    ElMessage.success(`已添加「${n}」`)
  } catch { /* 取消 */ }
}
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
/* 「＋ 添加家人」固定入口：与普通菜单项同款视觉 */
.family-add-item {
  height: 56px; font-size: 14px; color: var(--el-menu-text-color);
  padding: 0 20px; cursor: pointer; display: flex; align-items: center; gap: 8px;
  background: transparent; box-sizing: border-box;
}
.family-add-item:hover { background: var(--el-fill-color-light); color: var(--el-color-primary); }
</style>