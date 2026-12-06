// 首页装饰贴纸的图片处理：前端压缩到小尺寸 + 可选去掉白底

// 将白色/近白背景像素置为透明（原地修改，返回置透明的像素数）
export function clearWhitePixels(data, threshold = 235) {
  let cleared = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue
    if (data[i] > threshold && data[i + 1] > threshold && data[i + 2] > threshold) {
      data[i + 3] = 0
      cleared++
    }
  }
  return cleared
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error || new Error('读取图片失败'))
    reader.readAsDataURL(blob)
  })
}

// 压缩为最长边 maxSize 的 WebP dataUrl；removeBg 时按阈值把白底变透明
export async function compressSticker(file, { maxSize = 256, removeBg = true, threshold = 235, quality = 0.85 } = {}) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = typeof OffscreenCanvas !== 'undefined'
    ? new OffscreenCanvas(width, height)
    : Object.assign(document.createElement('canvas'), { width, height })
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close?.()
  if (removeBg) {
    const img = ctx.getImageData(0, 0, width, height)
    clearWhitePixels(img.data, threshold)
    ctx.putImageData(img, 0, 0)
  }
  const blob = canvas.convertToBlob
    ? await canvas.convertToBlob({ type: 'image/webp', quality })
    : await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality))
  const dataUrl = await blobToDataUrl(blob)
  return { dataUrl, width, height, size: blob.size }
}