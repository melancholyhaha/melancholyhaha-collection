// 提醒调度核心：纯函数，便于测试
// rule 形如 { kind:'daily', times:['08:00'] } | { kind:'weekly', weekdays:[1,3], times:['07:45'] } | { kind:'once', at:'2026-12-01 10:00' }

const pad = n => String(n).padStart(2, '0')

function dateStr(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function minutesOf(hhmm) {
  const [H, M] = String(hhmm).split(':').map(Number)
  if (Number.isNaN(H) || Number.isNaN(M)) return null
  return H * 60 + M
}

// 返回 [{ reminder, triggerKey, fireAt, title, type }]
export function computeDueReminders(rules, now = new Date()) {
  const out = []
  const dstr = dateStr(now)
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const WINDOW = 90

  for (const r of rules) {
    if (!r.enabled) continue
    let rule
    try { rule = typeof r.rule === 'string' ? JSON.parse(r.rule) : r.rule } catch { continue }
    const lead = r.lead_minutes || 0
    const push = (fireMin, tag) => {
      if (fireMin == null || fireMin < 0) return
      if (nowMin >= fireMin && nowMin < fireMin + WINDOW) {
        const fireAt = `${dstr} ${pad(Math.floor(fireMin / 60))}:${pad(fireMin % 60)}`
        out.push({
          reminder: r,
          triggerKey: `${r.type}-${r.id}-${dstr}-${tag}`,
          fireAt,
          title: r.title,
          type: r.type
        })
      }
    }
    const times = rule.kind === 'weekly' ? (rule.times && rule.times.length ? rule.times : [rule.time]) : (rule.times || [])
    if (rule.kind === 'weekly' && !(rule.weekdays || []).includes(now.getDay())) continue
    if (rule.kind === 'once') {
      const at = new Date(String(rule.at).replace(' ', 'T'))
      if (Number.isNaN(at.getTime())) continue
      if (dateStr(at) !== dstr) continue
      push(minutesOf(`${pad(at.getHours())}:${pad(at.getMinutes())}`) - lead, 'once')
      continue
    }
    times.forEach((t, i) => {
      const m = minutesOf(t)
      if (m == null) return
      push(m - lead, `t${i}`)
    })
  }
  return out
}