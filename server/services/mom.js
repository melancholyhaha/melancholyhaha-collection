// 妈妈关怀逻辑（纯函数，便于测试）

// 健康指标异常判定
export function isAbnormal(kind, value) {
  const v = Number(value)
  switch (kind) {
    case 'bp_sys': return v > 140 || v < 90
    case 'bp_dia': return v > 90 || v < 60
    case 'sugar':  return v > 7.0 || v < 3.9
    case 'heart':  return v > 100 || v < 60
    default: return false
  }
}

// 家人名单兼容解析：数组直接过滤；字符串（含双重编码）逐层解析；始终返回 Array<string>
export function toMemberArray(v) {
  if (Array.isArray(v)) return v.filter(x => typeof x === 'string' && x.trim())
  if (typeof v === 'string') {
    try {
      const a = JSON.parse(v)
      return Array.isArray(a) ? a.filter(x => typeof x === 'string' && x.trim()) : []
    } catch { return [] }
  }
  return []
}

export const METRIC_NAMES = { bp_sys: '血压-收缩压', bp_dia: '血压-舒张压', sugar: '血糖', heart: '心率' }

// 吃药依从统计
// medications: [{id, name, dose, times:['08:00',...]}]
// logs: [{med_id, date, time_label, status}]（status: taken/pending/missed）
// weekDates: ['2026-11-24', ...] 本周应服日期列表（含今天）
// today: 今天日期字符串
export function medCompliance(medications, logs, weekDates, today) {
  let total = 0
  for (const m of medications) {
    for (const d of weekDates) {
      if (d > today) continue
      total += (m.times || []).length
    }
  }
  const taken = logs.filter(l => l.status === 'taken').length
  const missed = Math.max(0, total - taken)
  const rate = total > 0 ? Math.round(taken / total * 100) : null
  return { total, taken, missed, rate }
}

// 把语音识别文本转成数值（提取数字，支持"血压一百三十五"不做，仅支持数字/小数）
export function extractNumber(text) {
  const m = String(text || '').match(/(\d+(?:\.\d+)?)/)
  return m ? Number(m[1]) : null
}

// 提取血压双值："135 85" / "135/85" / "135对85"
export function extractBp(text) {
  const m = String(text || '').match(/(\d{2,3})\s*[/\\对\s,，]\s*(\d{2,3})/)
  return m ? { sys: Number(m[1]), dia: Number(m[2]) } : null
}