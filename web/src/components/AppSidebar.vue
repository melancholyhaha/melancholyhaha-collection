<template>
  <div class="sidebar">
    <!-- 品牌区 -->
    <div class="brand" :class="{ 'brand--rail': rail }">
      <div class="brand__mark">
        <el-icon><House /></el-icon>
      </div>
      <div v-if="!rail" class="brand__text">
        <span class="brand__name">生活管家</span>
        <span class="brand__date">{{ todayText }}</span>
      </div>
    </div>

    <el-menu
      router
      :default-active="route.path"
      :default-openeds="openedMenus"
      :collapse="rail"
      :collapse-transition="false"
      class="sidebar-menu"
    >
      <el-menu-item index="/">
        <el-icon><component :is="Icons.HomeFilled" /></el-icon>
        <template #title><span class="menu-text">首页</span></template>
      </el-menu-item>

      <el-sub-menu v-for="(items, g) in groups" :key="g" :index="g" class="group-sub">
        <template #title>
          <el-icon><component :is="Icons[GROUP_ICONS[g]] || Icons.Menu" /></el-icon>
          <span class="menu-text group-title">{{ g }}</span>
        </template>

        <template v-for="i in items" :key="i.path">
          <el-sub-menu v-if="i.children && i.children.length" :index="'sub-' + i.path" class="sub-fin">
            <template #title>
              <el-icon><component :is="Icons[i.icon] || Icons.Menu" /></el-icon>
              <span class="menu-text">{{ i.name }}</span>
            </template>
            <el-menu-item v-for="c in i.children" :key="c.path" :index="c.path">
              <el-icon><component :is="Icons[c.icon] || Icons.Menu" /></el-icon>
              <template #title><span class="menu-text">{{ c.name }}</span></template>
            </el-menu-item>
          </el-sub-menu>

          <div v-else-if="i.add" class="family-add-item" @click="onAddFamily">
            <el-icon><component :is="Icons.Plus" /></el-icon>
            <span class="menu-text">＋ 添加家人</span>
          </div>

          <el-menu-item v-else :index="i.path">
            <el-icon><component :is="Icons[i.icon] || Icons.Menu" /></el-icon>
            <template #title><span class="menu-text">{{ i.name }}</span></template>
          </el-menu-item>
        </template>
      </el-sub-menu>

      <el-menu-item index="/settings" class="settings-item">
        <el-icon><component :is="Icons.Setting" /></el-icon>
        <template #title><span class="menu-text">设置</span></template>
      </el-menu-item>
    </el-menu>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import * as Icons from '@element-plus/icons-vue'
import { NAV_ITEMS, GROUP_ICONS } from '../nav-items.js'
import { useSettingsStore } from '../stores/settings'
import { ElMessage, ElMessageBox } from 'element-plus'
import { toMemberArray } from '../utils/member.js'

defineProps({ rail: { type: Boolean, default: false } })

const route = useRoute()
const st = useSettingsStore()
if (!st.loaded) st.load()

const todayText = computed(() => {
  const d = new Date()
  const w = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 · ${w}`
})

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

// 默认收起：只展开当前路由所在分组，菜单层级保持清爽
const openGroups = computed(() => {
  if (route.path.startsWith('/family/')) return ['家人']
  const cur = NAV_ITEMS.find(x => x.path === route.path || (x.children || []).some(c => c.path === route.path))
  return cur ? [cur.group] : []
})

// 财务子菜单常驻展开：层级一眼可见，不必逐次点开
const openedMenus = computed(() => [...openGroups.value, 'sub-/finance'])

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
.sidebar {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--bg-card);
}

/* 品牌区 */
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 18px 16px 14px;
  min-height: 64px;
}
.brand--rail { justify-content: center; padding: 16px 0 12px; }
.brand__mark {
  width: 32px; height: 32px; flex-shrink: 0;
  border-radius: 10px;
  background: linear-gradient(135deg, var(--brand-500), var(--brand-600));
  color: #fff;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 17px;
  box-shadow: 0 4px 10px rgba(91, 124, 250, .28);
}
.brand__text { display: flex; flex-direction: column; min-width: 0; }
.brand__name { font-size: 14px; font-weight: 650; color: var(--text-1); letter-spacing: .01em; }
.brand__date { font-size: 11px; color: var(--text-3); margin-top: 1px; white-space: nowrap; }

/* 菜单 */
.sidebar-menu {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 0 8px 8px;
  border-right: none;
  background: transparent;
}
.sidebar-menu :deep(.el-menu-item),
.sidebar-menu :deep(.sub-fin > .el-sub-menu__title),
.sidebar-menu :deep(.group-sub > .el-sub-menu__title) {
  height: 40px;
  line-height: 40px;
  margin: 1px 0;
  padding: 0 10px !important;
  border-radius: var(--r-sm);
  font-size: 13px;
  color: var(--text-2);
}
.sidebar-menu :deep(.el-menu-item:hover),
.sidebar-menu :deep(.el-sub-menu__title:hover) {
  background: var(--bg-hover);
  color: var(--text-1);
}
.sidebar-menu :deep(.el-menu-item.is-active) {
  background: var(--brand-50);
  color: var(--brand-600);
  font-weight: 600;
}
.sidebar-menu :deep(.el-sub-menu.is-active > .el-sub-menu__title) {
  color: var(--brand-600);
}
.sidebar-menu :deep(.el-icon) {
  font-size: 16px;
  width: 18px;
  margin-right: 10px;
  flex-shrink: 0;
}
.sidebar-menu :deep(.el-menu--inline) {
  padding-left: 0;
}
.sidebar-menu :deep(.el-menu--inline .el-menu-item) {
  padding-left: 34px !important;
  font-size: 13px;
}

/* 分组标题：小字、字距拉开 */
.sidebar-menu :deep(.group-sub > .el-sub-menu__title) {
  height: 32px;
  line-height: 32px;
  margin-top: 10px;
  color: var(--text-3);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: .06em;
}
.sidebar-menu :deep(.group-sub > .el-sub-menu__title .el-icon) {
  font-size: 14px;
  color: var(--text-3);
}

/* 财务二级：与普通项同款 */
.sidebar-menu :deep(.sub-fin > .el-sub-menu__title) {
  height: 40px; line-height: 40px;
  font-size: 13px; color: var(--text-2); letter-spacing: normal;
  padding: 0 10px;
}
.sidebar-menu :deep(.sub-fin .el-menu-item) { padding-left: 34px !important; }

/* 「＋ 添加家人」与普通菜单项一致 */
.family-add-item {
  height: 40px;
  font-size: 13px;
  color: var(--text-2);
  padding: 0 10px 0 34px;
  margin: 1px 0;
  border-radius: var(--r-sm);
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 10px;
  transition: background var(--t-fast), color var(--t-fast);
}
.family-add-item:hover { background: var(--bg-hover); color: var(--brand-600); }
.family-add-item .el-icon { font-size: 16px; }

.settings-item { margin-top: 6px !important; }

/* 平板图标条：只留图标 */
.sidebar-menu.el-menu--collapse { width: 100%; }
.sidebar-menu.el-menu--collapse :deep(.el-sub-menu__title),
.sidebar-menu.el-menu--collapse :deep(.el-menu-item) {
  padding: 0 !important;
  justify-content: center;
}
.sidebar-menu.el-menu--collapse :deep(.el-icon) { margin-right: 0; }
.sidebar-menu.el-menu--collapse :deep(.el-menu-tooltip__trigger) { padding: 0 !important; }
.sidebar-menu.el-menu--collapse :deep(.group-sub > .el-sub-menu__title) { margin-top: 4px; }
</style>