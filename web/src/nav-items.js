// 左侧导航数据（AppSidebar 渲染与路由生成共用；group 决定分组，children 为二级菜单）
export const NAV_ITEMS = [
  { path: '/', name: '首页', icon: 'HomeFilled', group: '今天' },
  { path: '/timetable', name: '课表', icon: 'Calendar', group: '学业' },
  { path: '/study', name: '学业与成长', icon: 'Medal', group: '学业' },
  { path: '/agenda', name: '日程表', icon: 'Calendar', group: '工作' },
  { path: '/todo', name: '待办', icon: 'List', group: '工作' },
  { path: '/focus', name: '番茄钟', icon: 'Timer', group: '工作' },
  { path: '/habits', name: '习惯打卡', icon: 'AlarmClock', group: '工作' },
  { path: '/finance', name: '财务', icon: 'Wallet', group: '生活', children: [
    { path: '/finance', name: '财务总账', icon: 'Wallet' },
    { path: '/finance-income', name: '收入', icon: 'Money' },
    { path: '/finance-aa', name: 'AA分账', icon: 'Coin' },
    { path: '/finance-sub', name: '订阅管理', icon: 'Bell' },
    { path: '/finance-report', name: '月度报表', icon: 'PieChart' }
  ] },
  { path: '/diet', name: '饮食', icon: 'Apple', group: '生活' },
  { path: '/fitness', name: '健身', icon: 'Basketball', group: '生活' },
  { path: '/diary', name: '日记', icon: 'Notebook', group: '生活' },
  { path: '/game', name: '游戏·娱乐', icon: 'VideoPlay', group: '生活' },
  { path: '/collections', name: '收藏', icon: 'Star', group: '生活' },

  { path: '/stuff-docs', name: '证件', icon: 'Postcard', group: '其他' },
  { path: '/stuff-items', name: '物品清单', icon: 'Box', group: '其他' },
  { path: '/stuff-card', name: '校园卡', icon: 'CreditCard', group: '其他' },
  { path: '/stuff-travel', name: '出行清单', icon: 'Suitcase', group: '其他' }
]
// 每个分组的图标（"今天"组不渲染分组——首页为顶层菜单项）
export const GROUP_ICONS = {
  学业: 'Medal',
  工作: 'Briefcase',
  生活: 'Basketball',
  家人: 'User',
  其他: 'Box'
}
// 从导航树收集全部路由路径（含子菜单项，父项在前，去重）
export function collectRoutePaths(items = NAV_ITEMS) {
  const out = []
  const seen = new Set()
  for (const i of items) {
    if (i.path !== '/' && !seen.has(i.path)) { seen.add(i.path); out.push(i.path) }
    for (const c of i.children || []) {
      if (!seen.has(c.path)) { seen.add(c.path); out.push(c.path) }
    }
  }
  return out
}