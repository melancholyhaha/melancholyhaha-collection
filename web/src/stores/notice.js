import { defineStore } from 'pinia'
import { get, post } from '../api'
import { ElNotification } from 'element-plus'

export const useNoticeStore = defineStore('notice', {
  state: () => ({ unacked: [], timer: null }),
  getters: {
    count: (s) => s.unacked.length
  },
  actions: {
    async poll() {
      try {
        const { fresh, unacked } = await get('/api/reminders/pending')
        for (const f of fresh) {
          ElNotification({
            title: '提醒',
            message: `${f.title}（${f.fireAt}）`,
            type: 'warning',
            duration: 10000
          })
        }
        this.unacked = unacked
      } catch { /* 离线时静默 */ }
    },
    startPolling() {
      if (this.timer) return
      this.poll()
      this.timer = setInterval(() => this.poll(), 30000)
    },
    async ack(logId) {
      await post(`/api/reminders/ack/${logId}`, {})
      this.unacked = this.unacked.filter(n => n.logId !== logId)
    }
  }
})