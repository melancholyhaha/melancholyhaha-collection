// 壁纸：预设 + 纯色 + 自定义；只改 <html> 上的 CSS 变量，不碰 DOM 结构
export const WALLPAPER_PRESETS = [
  { id: 'preset-1', name: '蓝绸', src: '/wallpapers/preset-1-blue-silk.webp' },
  { id: 'preset-2', name: '深海', src: '/wallpapers/preset-2-deep-blue.webp' },
  { id: 'preset-3', name: '墨绿', src: '/wallpapers/preset-3-green.webp' },
  { id: 'preset-4', name: '暖砂', src: '/wallpapers/preset-4-warm.webp' }
]

export function wallpaperSrc(id) {
  if (!id) return ''
  if (id === 'custom') return '/uploads/wallpaper/custom.webp'
  return WALLPAPER_PRESETS.find(p => p.id === id)?.src || ''
}

export function applyWallpaper(s = {}) {
  const root = document.documentElement
  const src = wallpaperSrc(s.wallpaperId)
  root.style.setProperty('--wp-image', src ? `url('${src}')` : 'none')
  const blur = Number(s.wallpaperBlur ?? 30)
  const dim = Number(s.wallpaperDim ?? 55)
  root.style.setProperty('--wp-blur', `${Number.isFinite(blur) ? blur : 30}px`)
  root.style.setProperty('--wp-dim', `${(Number.isFinite(dim) ? dim : 55) / 100}`)
}