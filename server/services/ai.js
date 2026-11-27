// AI 封装：OpenAI 兼容接口（默认智谱格式），fetch 可注入便于测试
let fetcher = (...args) => fetch(...args)
export function _setFetcher(f) { fetcher = f }
export function _resetFetcher() { fetcher = (...args) => fetch(...args) }

export function getConfig(settings) {
  return {
    baseUrl: (settings.aiBaseUrl || 'https://open.bigmodel.cn/api/paas/v4').replace(/\/+$/, ''),
    apiKey: settings.aiKey || '',
    model: settings.aiModel || 'glm-4v-flash'
  }
}

export async function chat(settings, messages, opts = {}) {
  const cfg = getConfig(settings)
  if (!cfg.apiKey) throw new Error('AI key 未配置，请在设置中填写')
  const body = {
    model: cfg.model,
    messages,
    temperature: opts.temperature ?? 0.2,
    ...(opts.extra || {})
  }
  const res = await fetcher(`${cfg.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${cfg.apiKey}` },
    body: JSON.stringify(body)
  })
  if (!res.ok) {
    const t = await res.text().catch(() => '')
    throw new Error(`AI 请求失败 ${res.status}: ${String(t).slice(0, 200)}`)
  }
  const j = await res.json()
  return j.choices?.[0]?.message?.content ?? ''
}

// 容错 JSON 提取：支持 ```json 包裹、前后多余文本
export function parseJsonLoose(text) {
  if (!text) return null
  let s = String(text)
  const m = s.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (m) s = m[1]
  const starts = ['[', '{'].map(c => s.indexOf(c)).filter(i => i >= 0)
  if (!starts.length) return null
  const start = Math.min(...starts)
  const end = Math.max(s.lastIndexOf(']'), s.lastIndexOf('}'))
  if (end <= start) return null
  try { return JSON.parse(s.slice(start, end + 1)) } catch { return null }
}

export async function testConnection(settings) {
  try {
    const reply = await chat(settings, [{ role: 'user', content: '请只回复两个字：成功' }])
    return { ok: true, reply: String(reply).slice(0, 50) }
  } catch (e) {
    return { ok: false, error: String(e.message || e) }
  }
}

// 通用多模态调用：texts + images(base64 dataURL 数组)，返回解析后的 JSON
export async function askJson(settings, prompt, images = [], opts = {}) {
  const content = [{ type: 'text', text: prompt }]
  for (const img of images) {
    content.push({ type: 'image_url', image_url: { url: img } })
  }
  const raw = await chat(settings, [
    { role: 'system', content: opts.system || '你是一个严谨的信息提取助手，只输出 JSON，不要输出多余解释。' },
    { role: 'user', content }
  ], opts)
  return parseJsonLoose(raw)
}