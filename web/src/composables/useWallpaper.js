// 壁纸：预设 + 纯色 + 自定义；只改 <html> 上的 CSS 变量，不碰 DOM 结构
export const WALLPAPER_PRESETS = [
  { id: 'preset-1', name: '蓝绸', src: '/wallpapers/preset-1-blue-silk.webp' },
  { id: 'preset-2', name: '深海', src: '/wallpapers/preset-2-deep-blue.webp' },
  { id: 'preset-3', name: '墨绿', src: '/wallpapers/preset-3-green.webp' },
  { id: 'preset-4', name: '暖砂', src: '/wallpapers/preset-4-warm.webp' }
]

export function wallpaperSrc(id, updatedAt) {
  if (!id) return ''
  if (id === 'custom') return `/uploads/wallpaper/custom.webp?v=${Number(updatedAt) || 0}`
  return WALLPAPER_PRESETS.find(p => p.id === id)?.src || ''
}

export function applyWallpaper(s = {}) {
  const root = document.documentElement
  const isColor = s.wallpaperId === 'color' && /^#[0-9a-fA-F]{6}$/.test(String(s.wallpaperColor || ''))
  const src = isColor ? '' : wallpaperSrc(s.wallpaperId, s.wallpaperUpdatedAt)
  root.style.setProperty('--wp-image', src ? `url('${src}')` : 'none')
  if (isColor) root.style.setProperty('--wp-solid', s.wallpaperColor)
  else root.style.removeProperty('--wp-solid')
  const blur = Number(s.wallpaperBlur ?? 30)
  const dim = Number(s.wallpaperDim ?? 55)
  root.style.setProperty('--wp-blur', `${Number.isFinite(blur) ? blur : 30}px`)
  root.style.setProperty('--wp-dim', `${(Number.isFinite(dim) ? dim : 55) / 100}`)
}

export const WALLPAPER_COLORS = [
  { hex: '#FAF8F3', name: '奶白' },
  { hex: '#F2F4F7', name: '浅灰' },
  { hex: '#EAF0FA', name: '雾蓝' },
  { hex: '#EAF5F0', name: '薄荷' },
  { hex: '#F7F0E8', name: '暖沙' },
  { hex: '#1A1D24', name: '深灰' },
  { hex: '#161B26', name: '墨蓝' },
  { hex: '#0B0C10', name: '纯黑' }
]