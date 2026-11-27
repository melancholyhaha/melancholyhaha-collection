import { defineStore } from 'pinia'
import { get, post } from '../api'
import { ElNotification, ElMessage } from 'element-plus'
import { h } from 'vue'
import router from '../router'

const TYPE_ROUTE = { course: '/timetable', subscription: '/finance', custom: '/mom', peace: '/mom', medication: '/mom' }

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
          if (f.type === 'medication' && f.time_label) {
            // 吃药提醒：不自动消失，横幅上直接点「已吃」
            ElNotification({
              title: '💊 吃药提醒',
              message: h('div', null, [
                h('div', { style: 'margin-bottom:8px' }, `${f.title}（${f.fireAt}）`),
                h('button', {
                  class: 'el-button el-button--success el-button--small',
                  onClick: () => this.takeMed(f)
                }, '✅ 已吃')
              ]),
              type: 'warning',
              duration: 0
            })
          } else {
            ElNotification({
              title: '提醒',
              message: `${f.title}（${f.fireAt}）`,
              type: 'warning',
              duration: 10000,
              onClick: () => router.push(TYPE_ROUTE[f.type] || '/')
            })
          }
          if (f.type !== 'medication') this.ack(f.logId)
        }
        this.unacked = unacked
      } catch { /* 离线时静默 */ }
    },
    async takeMed(f) {
      try {
        await post('/api/mom/med-logs/take', { med_id: f.refId, date: f.date, time_label: f.time_label })
        await this.ack(f.logId)
        this.unacked = this.unacked.filter(u => u.logId !== f.logId)
        ElMessage.success('已记录吃药')
      } catch (e) {
        ElMessage.error(String(e.message || e))
      }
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