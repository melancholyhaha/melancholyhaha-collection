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
import FamilyPage from './views/FamilyPage.vue'
import StuffDocsPage from './views/StuffDocsPage.vue'
import StuffItemsPage from './views/StuffItemsPage.vue'
import StuffCardPage from './views/StuffCardPage.vue'
import StuffTravelPage from './views/StuffTravelPage.vue'
import DiaryPage from './views/DiaryPage.vue'
import CollectionsPage from './views/CollectionsPage.vue'
import ReviewPage from './views/ReviewPage.vue'
import { NAV_ITEMS, collectRoutePaths } from './nav-items.js'

const VIEWS = { '/timetable': TimetablePage, '/todo': TodosPage, '/habits': HabitsPage, '/focus': FocusPage, '/finance': FinancePage, '/finance-income': FinanceIncomePage, '/finance-aa': FinanceAaPage, '/finance-sub': FinanceSubPage, '/finance-report': FinanceReportPage, '/study': StudyPage, '/fitness': FitnessPage, '/diet': DietPage, '/game': GamePage, '/stuff-docs': StuffDocsPage, '/stuff-items': StuffItemsPage, '/stuff-card': StuffCardPage, '/stuff-travel': StuffTravelPage, '/diary': DiaryPage, '/collections': CollectionsPage }

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: HomePage },
    { path: '/settings', component: SettingsPage },
    { path: '/review', component: ReviewPage },
    ...collectRoutePaths(NAV_ITEMS).map(p => ({
      path: p,
      component: VIEWS[p] || Placeholder,
      props: { name: p }
    })),
    { path: '/family/:member', component: FamilyPage },
    { path: '/:pathMatch(.*)*', redirect: '/' }
  ]
})

export default router