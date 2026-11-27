// 语音文本解析（与后端 server/services/mom.js 保持同语义，便于前端即时回填）
export function extractNumber(text) {
  const m = String(text || '').match(/(\d+(?:\.\d+)?)/)
  return m ? Number(m[1]) : null
}

export function extractBp(text) {
  const m = String(text || '').match(/(\d{2,3})\s*[/\\对\s,，]\s*(\d{2,3})/)
  return m ? { sys: Number(m[1]), dia: Number(m[2]) } : null
}