// 计时恢复计算（纯函数，供番茄钟与游戏计时在页面刷新后恢复状态）
// 保存格式：
//   番茄钟 saved = { mode:'focus'|'break', secondsLeft, totalSeconds, running, savedAt(ms) }
//   游戏   saved = { gameId, name, startAt(ms) }

export function restorePomodoro(saved, now = Date.now(), maxGapMin = 60) {
  if (!saved || !saved.savedAt || !Number.isFinite(saved.secondsLeft)) return null
  const elapsedSec = Math.floor((now - saved.savedAt) / 1000)
  if (elapsedSec < 0 || elapsedSec > maxGapMin * 60) return null
  const left = saved.secondsLeft - elapsedSec
  if (left <= 0) return null
  return {
    mode: saved.mode === 'break' ? 'break' : 'focus',
    secondsLeft: left,
    totalSeconds: saved.totalSeconds || (saved.mode === 'break' ? 300 : 1500),
    running: !!saved.running
  }
}

export function restoreGameTimer(saved, now = Date.now(), maxGapMin = 240) {
  if (!saved || !saved.startAt || !saved.gameId) return null
  const elapsedSec = Math.floor((now - saved.startAt) / 1000)
  if (elapsedSec < 0 || elapsedSec > maxGapMin * 60) return null
  return { gameId: saved.gameId, name: saved.name || '', elapsedSec }
}