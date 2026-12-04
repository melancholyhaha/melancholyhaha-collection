// ?now= 时间旅行开关：仅 ALLOW_TIME_TRAVEL=1 时生效（测试后门），否则一律使用真实时间
export function resolveNow(req) {
  if (process.env.ALLOW_TIME_TRAVEL === '1') {
    const raw = req?.query?.now
    if (raw) {
      const d = new Date(String(raw))
      if (!Number.isNaN(d.getTime())) return d
    }
  }
  return new Date()
}