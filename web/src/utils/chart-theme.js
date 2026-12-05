export function chartColors() {
  const dark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  return {
    dark,
    text: dark ? '#A0A7B8' : '#5A6070',
    axis: dark ? '#2A2F3A' : '#E8EBF0',
    split: dark ? '#22262F' : '#F1F3F7',
    tooltipBg: dark ? '#1A1D24' : '#FFFFFF',
    tooltipBorder: dark ? '#2A2F3A' : '#E8EBF0',
    tooltipText: dark ? '#E8EAF0' : '#1A1D24',
    series: dark
      ? ['#7B96FF', '#34D399', '#FBBF24', '#F87171', '#A78BFA', '#38BDF8']
      : ['#5B7CFA', '#22C55E', '#F59E0B', '#EF4444', '#8B5CF6', '#0EA5E9'],
    warn: dark ? '#FBBF24' : '#F59E0B',
    danger: dark ? '#F87171' : '#EF4444',
    ok: dark ? '#34D399' : '#22C55E',
    muted: dark ? '#6B7385' : '#9AA1B0'
  }
}