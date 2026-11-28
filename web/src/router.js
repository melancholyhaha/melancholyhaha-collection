import { createRouter, createWebHistory } from 'vue-router'
import Placeholder from './components/Placeholder.vue'
import HomePage from './views/HomePage.vue'
import SettingsPage from './views/SettingsPage.vue'
import TimetablePage from './views/TimetablePage.vue'
import TodosPage from './views/TodosPage.vue'
import HabitsPage from './views/HabitsPage.vue'
import FocusPage from './views/FocusPage.vue'
import FinancePage from './views/FinancePage.vue'
import FinanceIncomePage from './views/FinanceIncomePage.vue'
import FinanceAaPage from './views/FinanceAaPage.vue'
import FinanceSubPage from './views/FinanceSubPage.vue'
import FinanceReportPage from './views/FinanceReportPage.vue'
import StudyPage from './views/StudyPage.vue'
import FitnessPage from './views/FitnessPage.vue'
import DietPage from './views/DietPage.vue'
import GamePage from './views/GamePage.vue'
import MomPage from './views/MomPage.vue'
import StuffDocsPage from './views/StuffDocsPage.vue'
import StuffItemsPage from './views/StuffItemsPage.vue'
import StuffCardPage from './views/StuffCardPage.vue'
import StuffTravelPage from './views/StuffTravelPage.vue'
import DiaryPage from './views/DiaryPage.vue'

const VIEWS = { '/timetable': TimetablePage, '/todo': TodosPage, '/habits': HabitsPage, '/focus': FocusPage, '/finance': FinancePage, '/finance-income': FinanceIncomePage, '/finance-aa': FinanceAaPage, '/finance-sub': FinanceSubPage, '/finance-report': FinanceReportPage, '/study': StudyPage, '/fitness': FitnessPage, '/diet': DietPage, '/game': GamePage, '/mom': MomPage, '/stuff-docs': StuffDocsPage, '/stuff-items': StuffItemsPage, '/stuff-card': StuffCardPage, '/stuff-travel': StuffTravelPage, '/diary': DiaryPage }

export const NAV_ITEMS = [
  { path: '/', name: '首页', icon: 'HomeFilled', group: '今天' },
  { path: '/timetable', name: '课表', icon: 'Calendar', group: '学业' },
  { path: '/todo', name: '待办', icon: 'List', group: '学业' },
  { path: '/habits', name: '习惯打卡', icon: 'AlarmClock', group: '学业' },
  { path: '/focus', name: '番茄钟', icon: 'Timer', group: '学业' },
  { path: '/study', name: '学业与成长', icon: 'Medal', group: '学业' },
  { path: '/finance', name: '财务', icon: 'Wallet', group: '生活' },
  { path: '/finance-income', name: '收入', icon: 'Money', group: '生活' },
  { path: '/finance-aa', name: 'AA分账', icon: 'Coin', group: '生活' },
  { path: '/finance-sub', name: '订阅管理', icon: 'Bell', group: '生活' },
  { path: '/finance-report', name: '月度报表', icon: 'PieChart', group: '生活' },
  { path: '/fitness', name: '健身', icon: 'Basketball', group: '生活' },
  { path: '/diet', name: '饮食', icon: 'Apple', group: '生活' },
  { path: '/game', name: '游戏·娱乐', icon: 'VideoPlay', group: '生活' },
  { path: '/mom', name: '妈妈', icon: 'User', group: '家人' },
  { path: '/stuff-docs', name: '证件', icon: 'Postcard', group: '杂项' },
  { path: '/stuff-items', name: '物品清单', icon: 'Box', group: '杂项' },
  { path: '/stuff-card', name: '校园卡', icon: 'CreditCard', group: '杂项' },
  { path: '/stuff-travel', name: '出行清单', icon: 'Suitcase', group: '杂项' },
  { path: '/diary', name: '日记', icon: 'Notebook', group: '杂项' }
]

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: HomePage },
    { path: '/settings', component: SettingsPage },
    ...NAV_ITEMS.filter(i => i.path !== '/').map(i => ({
      path: i.path,
      component: VIEWS[i.path] || Placeholder,
      props: { name: i.name }
    })),
    { path: '/:pathMatch(.*)*', redirect: '/' }
  ]
})

export default router