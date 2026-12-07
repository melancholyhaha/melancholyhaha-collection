export async function api(path, opts = {}) {
  const isForm = typeof FormData !== 'undefined' && opts.body instanceof FormData
  const headers = isForm ? {} : { 'Content-Type': 'application/json' }
  const res = await fetch(path, { headers, ...opts })
  if (!res.ok) throw new Error(`${res.status}: ${(await res.text()).slice(0, 200)}`)
  return res.json()
}

export const get = (p) => api(p)
export const post = (p, body) => api(p, {
  method: 'POST',
  body: (typeof FormData !== 'undefined' && body instanceof FormData) ? body : JSON.stringify(body)
})
export const put = (p, body) => api(p, { method: 'PUT', body: JSON.stringify(body) })
export const patch = (p, body) => api(p, { method: 'PATCH', body: JSON.stringify(body) })
export const del = (p) => api(p, { method: 'DELETE' })