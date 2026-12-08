// 多字段模糊匹配：任一字段命中即保留
export function matchKeyword(item, kw, fields) {
  if (!kw) return true
  const q = String(kw).toLowerCase()
  return fields.some(f => String(item[f] ?? '').toLowerCase().includes(q))
}