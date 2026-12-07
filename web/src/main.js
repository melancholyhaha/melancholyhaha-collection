import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
// 设计令牌层：必须在 element-plus 样式之后，才能覆盖 --el-* 变量
import './styles/tokens.css'
import './styles/element.css'
import './styles/layout.css'
import './styles/utilities.css'
import './styles/glass.css'
import App from './App.vue'
import router from './router'
import { useSettingsStore } from './stores/settings'

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.use(ElementPlus, { locale: zhCn })

const settings = useSettingsStore()
settings.load().finally(() => app.mount('#app'))