import { defineStore } from 'pinia'
import { get, put } from '../api'

export const useSettingsStore = defineStore('settings', {
  state: () => ({ s: {}, loaded: false }),
  getters: {
    theme: (st) => st.s.theme || 'dark',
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
      const theme = this.theme
      root.classList.toggle('dark', theme === 'dark')
      root.classList.toggle('big-font', this.bigFont)
      try {
        localStorage.setItem('theme', theme)
        localStorage.setItem('bigFont', this.bigFont ? '1' : '0')
      } catch (e) { /* ignore */ }
    }
  }
})