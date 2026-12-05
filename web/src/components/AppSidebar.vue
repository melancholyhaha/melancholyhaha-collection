<template>
  <div class="side-inner">
    <div class="brand">
      <div class="brand-logo">生</div>
      <div class="brand-meta">
        <div class="brand-name">生活管家</div>
        <div class="brand-date">{{ todayText }}</div>
      </div>
    </div>
    <el-menu router :default-active="route.path" :default-openeds="openGroups" :collapse="isTablet" :collapse-transition="false" class="sidebar-menu">
      <el-menu-item index="/">
        <el-icon><component :is="Icons.HomeFilled" /></el-icon>
        <span>首页</span>
      </el-menu-item>
      <el-sub-menu v-for="(items, g) in groups" :key="g" :index="g" class="group-sub">
        <template #title>
          <el-icon><component :is="GROUP_ICONS[g] || Icons.Menu" /></el-icon>
          <span class="group-title">{{ g }}</span>
        </template>
        <template v-for="i in items" :key="i.path">
          <el-sub-menu v-if="i.children && i.children.length" :index="'sub-' + i.path" class="sub-fin">
            <template #title>
              <el-icon><component :is="Icons[i.icon] || Icons.Menu" /></el-icon>
              <span class="menu-text">{{ i.name }}</span>
            </template>
            <el-menu-item v-for="c in i.children" :key="c.path" :index="c.path">
              <el-icon><component :is="Icons[c.icon] || Icons.Menu" /></el-icon>
              <span class="menu-text">{{ c.name }}</span>
            </el-menu-item>
          </el-sub-menu>
          <div v-else-if="i.add" class="family-add-item" @click="onAddFamily">
            <el-icon><component :is="Icons.Plus" /></el-icon>
            <span class="menu-text">＋ 添加家人</span>
          </div>
          <el-menu-item v-else :index="i.path">
            <el-icon><component :is="Icons[i.icon] || Icons.Menu" /></el-icon>
            <span class="menu-text">{{ i.name }}</span>
          </el-menu-item>
        </template>
      </el-sub-menu>
      <el-menu-item index="/settings">
        <el-icon><component :is="Icons.Setting" /></el-icon>
        <span>设置</span>
      </el-menu-item>
    </el-menu>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useBreakpoint } from '../composables/useBreakpoint'
import * as Icons from '@element-plus/icons-vue'
import { NAV_ITEMS, GROUP_ICONS } from '../nav-items.js'
import { useSettingsStore } from '../stores/settings'
import { ElMessage, ElMessageBox } from 'element-plus'
import { toMemberArray } from '../utils/member.js'

const route = useRoute()
const { isTablet } = useBreakpoint()
const st = useSettingsStore()
if (!st.loaded) st.load()

const WEEK = ['日', '一', '二', '三', '四', '五', '六']
const todayText = (() => {
  const n = new Date()
  return `${n.getMonth() + 1}月${n.getDate()}日 周${WEEK[n.getDay()]}`
})()

const familyItems = computed(() => {
  return toMemberArray(st.s.familyMembers).map(n => ({ path: `/family/${encodeURIComponent(n)}`, name: n, icon: 'User', group: '家人' }))
})

const groups = computed(() => {
  const g = {}
  for (const i of [...NAV_ITEMS.filter(x => x.path !== '/'), ...familyItems.value, { path: '__add-family__', name: '＋ 添加家人', icon: 'Plus', group: '家人', add: true }]) (g[i.group] = g[i.group] || []).push(i)
  return g
})

const openGroups = computed(() => {
  if (route.path.startsWith('/family/')) return ['家人']
  const cur = NAV_ITEMS.find(x => x.path === route.path || (x.children || []).some(c => c.path === route.path))
  return cur ? [cur.group] : []
})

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
.side-inner {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--bg-card);
}
.brand {
  display: flex;
  align-items: center;
  gap: var(--s-3);
  padding: var(--s-4) var(--s-4);
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.brand-logo {
  width: 32px;
  height: 32px;
  border-radius: 9px;
  background: var(--brand-500);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  font-weight: 700;
  flex-shrink: 0;
}
.brand-name { font-size: 14px; font-weight: 600; color: var(--text-1); line-height: 1.2; }
.brand-date { font-size: 11px; color: var(--text-3); margin-top: 2px; }

.sidebar-menu {
  flex: 1;
  overflow-y: auto;
  border-right: none;
  background: transparent;
  padding: var(--s-2);
}
.sidebar-menu :deep(.el-menu-item) {
  height: 40px;
  line-height: 40px;
  border-radius: var(--r-sm);
  margin: 2px 0;
  padding-left: 20px;
  color: var(--text-2);
}
.sidebar-menu :deep(.el-menu-item:hover) {
  background: var(--bg-subtle);
  color: var(--text-1);
}
.sidebar-menu :deep(.el-menu-item.is-active) {
  background: var(--brand-50);
  color: var(--brand-600);
  font-weight: 600;
}
.sidebar-menu :deep(.el-icon) { font-size: 16px; width: 16px; }
.sidebar-menu :deep(.el-menu-item .el-icon),
.sidebar-menu :deep(.sub-fin .el-sub-menu__title .el-icon) { margin-right: 10px; }

.sidebar-menu :deep(.sub-fin > .el-sub-menu__title) {
  height: 40px;
  line-height: 40px;
  border-radius: var(--r-sm);
  margin: 2px 0;
  padding: 0 20px;
  font-size: 14px;
  color: var(--text-2);
  letter-spacing: normal;
}
.sidebar-menu :deep(.sub-fin .el-menu-item) { padding-left: 36px !important; }

.sidebar-menu :deep(.sub-fin > .el-sub-menu__title:hover) {
  background: var(--bg-subtle);
  color: var(--text-1);
}

.sidebar-menu :deep(.group-sub > .el-sub-menu__title) {
  height: 32px;
  line-height: 32px;
  margin-top: var(--s-2);
  font-size: 11px;
  font-weight: 600;
  color: var(--text-3);
  letter-spacing: .04em;
}
.sidebar-menu :deep(.group-sub > .el-sub-menu__title .el-icon) { font-size: 12px; width: 12px; }

.family-add-item {
  height: 40px;
  border-radius: var(--r-sm);
  margin: 2px 0;
  padding: 0 20px;
  font-size: 14px;
  color: var(--text-2);
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 0;
  box-sizing: border-box;
}
.family-add-item .el-icon { font-size: 16px; margin-right: 10px; }
.family-add-item:hover { background: var(--bg-subtle); color: var(--brand-600); }
</style>