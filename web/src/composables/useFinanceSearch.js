import { ref } from 'vue'
import { get } from '../api'
import { matchKeyword } from '../utils/filter'

// 财务全量搜索：支出 / 收入 / AA / 订阅，四个接口一次拉齐
export function useFinanceSearch() {
  const all = ref([])
  const loading = ref(false)

  async function load() {
    loading.value = true
    try {
      const [exp, inc, aa, subs] = await Promise.all([
        get('/api/finance/expenses'),
        get('/api/finance/income'),
        get('/api/finance/aa'),
        get('/api/finance/subscriptions')
      ])
      all.value = [
        ...(exp || []).map(e => ({
          type: 'expense', id: e.id,
          title: e.note || e.category || '支出',
          subtitle: `${e.category || '未分类'} · ¥${e.amount}`,
          route: '/finance', date: e.date
        })),
        ...(inc || []).map(e => ({
          type: 'income', id: e.id,
          title: e.note || e.kind || '收入',
          subtitle: `${e.kind || '收入'} · ¥${e.amount}`,
          route: '/finance-income', date: e.date
        })),
        ...(aa || []).map(e => ({
          type: 'aa', id: e.id,
          title: e.title,
          subtitle: `AA · 我的份额 ¥${e.my_share ?? e.total}`,
          route: '/finance-aa', date: String(e.created_at || '').slice(0, 10)
        })),
        ...(subs || []).map(e => ({
          type: 'subscription', id: e.id,
          title: e.name,
          subtitle: `¥${e.monthly_fee}/月 · 下次扣款 ${e.next_charge_date || '—'}`,
          route: '/finance-sub', date: e.next_charge_date
        }))
      ]
    } finally {
      loading.value = false
    }
  }

  function filter(kw) {
    return all.value.filter(it => matchKeyword(it, kw, ['title', 'subtitle', 'date']))
  }

  return { all, loading, load, filter }
}