<template>
  <div class="side-inner">
    <div class="brand-zone">
      <div class="brand-logo"><el-icon><component :is="Icons.HomeFilled" /></el-icon></div>
      <div class="brand-text">
        <div class="brand-name">生活管家</div>
        <div class="brand-date">{{ todayLabel }}</div>
      </div>
    </div>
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

const route = useRoute()
const st = useSettingsStore()
if (!st.loaded) st.load()

const todayLabel = new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })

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
.side-inner { height: 100vh; display: flex; flex-direction: column; background: var(--bg-card); }
.brand-zone { display: flex; align-items: center; gap: 10px; padding: 14px 16px 12px; border-bottom: 1px solid var(--border); flex-shrink: 0; }
.brand-logo {
  width: 32px; height: 32px; border-radius: var(--r-sm); background: var(--brand-500); color: #fff;
  display: flex; align-items: center; justify-content: center; font-size: 18px; flex-shrink: 0;
}
.brand-name { font-weight: 700; font-size: 15px; color: var(--text-1); line-height: 1.2; }
.brand-date { font-size: 11px; color: var(--text-3); }
.sidebar-menu { border-right: none; flex: 1; overflow-y: auto; background: var(--bg-card); padding: 6px 0; }
/* 菜单项：40px 高 + 圆角 + 选中态浅品牌底（不再整行蓝底白字） */
.sidebar-menu :deep(.el-menu-item) {
  height: 40px; line-height: 40px; border-radius: var(--r-sm); margin: 0 8px;
  padding: 0 12px !important; font-size: 14px;
}
.sidebar-menu :deep(.el-menu-item .el-icon) { font-size: 16px; margin-right: 10px; }
.sidebar-menu :deep(.el-menu-item.is-active) { background: var(--brand-50); color: var(--brand-600); font-weight: 600; }
/* 组级标题（学业/工作/生活/家人/杂项）：11px 小字风格 */
.sidebar-menu :deep(.group-sub > .el-sub-menu__title) {
  font-size: 11px; font-weight: 600; color: var(--text-3); letter-spacing: .04em;
}
/* 带子级的页面项（如财务）：与普通菜单项同款高度 */
.sidebar-menu :deep(.sub-fin > .el-sub-menu__title) {
  height: 40px; line-height: 40px; font-size: 14px; color: var(--el-menu-text-color);
  padding: 0 12px !important; letter-spacing: normal; border-radius: var(--r-sm); margin: 0 8px;
}
/* 「＋ 添加家人」固定入口：与普通菜单项同款视觉 */
.family-add-item {
  height: 40px; font-size: 14px; color: var(--el-menu-text-color);
  padding: 0 12px !important; margin: 0 8px; border-radius: var(--r-sm); cursor: pointer;
  display: flex; align-items: center; gap: 10px;
  background: transparent; box-sizing: border-box;
}
.family-add-item:hover { background: var(--bg-subtle); color: var(--brand-600); }
</style>