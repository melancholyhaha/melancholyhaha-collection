import { defineStore } from 'pinia'
import { get, put } from '../api'
import { applyWallpaper } from '../composables/useWallpaper'

export const useSettingsStore = defineStore('settings', {
  state: () => ({ s: {}, loaded: false }),
  getters: {
    theme: (st) => st.s.theme || 'light',
    skin: (st) => (st.s.skin === 'glass' ? 'glass' : 'classic'),
    bigFont: (st) => !!st.s.bigFont,
    semesterStart: (st) => st.s.semesterStart || '',
    leadMinutes: (st) => Number(st.s.leadMinutes ?? 15),
    ddlRedHours: (st) => Number(st.s.ddlRedHours ?? 24),
    gameBudgetMinutes: (st) => Number(st.s.gameBudgetMinutes ?? 120)
  },
  actions: {
    async load() {
      this.s = await get('/api/settings')
      this.loaded = true
      this.apply()
    },
    async save(partial) {
      const merged = { ...this.s, ...partial }
      await put('/api/settings', partial)
      this.s = merged
      this.apply()
    },
    apply() {
      const root = document.documentElement
      root.classList.toggle('dark', this.theme === 'dark')
      root.classList.toggle('big-font', this.bigFont)
      root.dataset.skin = this.skin
      root.dataset.mode = this.theme
      const wpId = this.s.wallpaperId === 'color' ? '' : this.s.wallpaperId
      root.classList.toggle('has-wallpaper', !!wpId)
      applyWallpaper(this.s)
      // 首帧防闪烁：index.html 的内联脚本会读这两个键预置属性/class
      try {
        localStorage.setItem('lm-theme', this.theme)
        localStorage.setItem('lm-skin', this.skin)
      } catch { /* 隐私模式忽略 */ }
      // 图表等需要跟随主题重绘
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('lm:theme'))
    }
  }
})