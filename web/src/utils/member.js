// 家人名单兼容解析：数组直接过滤；字符串（含双重编码）逐层解析；始终返回 Array<string>
// （后端 settings.js 存单层 JSON 数组字符串；历史双重编码数据由 v10 迁移修正，此函数作为读取端兜底）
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