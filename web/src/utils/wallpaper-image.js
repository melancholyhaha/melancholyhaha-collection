// 壁纸前端压缩：统一压到 1920 宽 WebP，再上传
export async function compressWallpaper(file) {
  const bmp = await createImageBitmap(file)
  const W = 1920
  const H = Math.max(1, Math.round(W * bmp.height / bmp.width))
  const cvs = typeof OffscreenCanvas !== 'undefined'
    ? new OffscreenCanvas(W, H)
    : Object.assign(document.createElement('canvas'), { width: W, height: H })
  const ctx = cvs.getContext('2d')
  ctx.drawImage(bmp, 0, 0, W, H)
  if (typeof bmp.close === 'function') bmp.close()
  if (typeof cvs.convertToBlob === 'function') {
    return cvs.convertToBlob({ type: 'image/webp', quality: 0.82 })
  }
  return new Promise((resolve, reject) => {
    cvs.toBlob(b => (b ? resolve(b) : reject(new Error('图片压缩失败'))), 'image/webp', 0.82)
  })
}