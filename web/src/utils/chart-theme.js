/**
 * ECharts 主题：颜色统一从这里取，深色/浅色各一套。
 * 页面里不要写死 '#409EFF' 之类的字面量。
 */

export const THEME_EVENT = 'lm:theme'

export function chartColors() {
  const dark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  return {
    text: dark ? '#A0A7B8' : '#5A6070',
    textStrong: dark ? '#E8EAF0' : '#1A1D24',
    axis: dark ? '#2A2F3A' : '#E8EBF0',
    split: dark ? '#22262F' : '#F1F3F7',
    tooltipBg: dark ? '#1A1D24' : '#FFFFFF',
    tooltipBorder: dark ? '#2A2F3A' : '#E8EBF0',
    series: dark
      ? ['#7B96FF', '#4ADE80', '#FBBF24', '#F87171', '#A78BFA', '#22D3EE']
      : ['#5B7CFA', '#22C55E', '#F59E0B', '#EF4444', '#8B5CF6', '#06B6D4'],
    seriesSoft: dark
      ? ['rgba(123,150,255,.18)', 'rgba(74,222,128,.16)', 'rgba(251,191,36,.16)']
      : ['rgba(91,124,250,.12)', 'rgba(34,197,94,.12)', 'rgba(245,158,11,.12)']
  }
}

/** 通用基础配置：网格、文字、提示框 */
export function chartBase(extra = {}) {
  const c = chartColors()
  return {
    textStyle: { color: c.text, fontFamily: 'inherit', fontSize: 12 },
    grid: { left: 8, right: 12, top: 28, bottom: 8, containLabel: true },
    tooltip: {
      backgroundColor: c.tooltipBg,
      borderColor: c.tooltipBorder,
      textStyle: { color: c.textStrong, fontSize: 12 },
      extraCssText: 'border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.12)'
    },
    ...extra
  }
}

/** 坐标轴：细线、淡标签 */
export function chartAxis(extra = {}) {
  const c = chartColors()
  return {
    axisLine: { lineStyle: { color: c.axis } },
    axisTick: { show: false },
    axisLabel: { color: c.text, fontSize: 11 },
    splitLine: { lineStyle: { color: c.split } },
    ...extra
  }
}

/**
 * 主题切换时重绘（settings.apply 会派发 THEME_EVENT）
 * 返回取消订阅函数，组件 onUnmounted 里调用即可。
 */
export function onThemeChange(cb) {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(THEME_EVENT, cb)
  return () => window.removeEventListener(THEME_EVENT, cb)
}