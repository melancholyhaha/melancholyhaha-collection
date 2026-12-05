// ECharts 深浅色主题：每次渲染时按 html.dark 实际状态取色
export function chartColors() {
  const dark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  return {
    text: dark ? '#A0A7B8' : '#5A6070',
    axis: dark ? '#2A2F3A' : '#E8EBF0',
    split: dark ? '#22262F' : '#F1F3F7',
    area: dark ? 'rgba(74, 222, 128, .12)' : 'rgba(103, 194, 58, 0.10)',
    danger: '#EF4444',
    series: dark ? ['#7B96FF', '#4ADE80', '#FBBF24', '#F87171'] : ['#5B7CFA', '#22C55E', '#F59E0B', '#EF4444']
  }
}