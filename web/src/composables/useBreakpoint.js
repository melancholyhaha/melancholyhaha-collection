import { ref, computed, onMounted, onUnmounted } from 'vue'

/**
 * 三档断点（与 styles/layout.css 保持一致）
 *   手机  <768      isMobile
 *   平板  768–1199  isTablet
 *   桌面  ≥1200     isDesktop
 * 用 matchMedia 驱动，组件里可以直接 v-if，避免"只是 CSS 隐藏、DOM 仍在"的性能损耗。
 */
export function useBreakpoint() {
  const isMobile = ref(false)
  const isTablet = ref(false)

  let mqMobile = null
  let mqDesktop = null

  const sync = () => {
    if (mqMobile) isMobile.value = mqMobile.matches
    if (mqDesktop) isTablet.value = !mqDesktop.matches && !isMobile.value
  }

  onMounted(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    mqMobile = window.matchMedia('(max-width: 767px)')
    mqDesktop = window.matchMedia('(min-width: 1200px)')
    sync()
    mqMobile.addEventListener('change', sync)
    mqDesktop.addEventListener('change', sync)
  })

  onUnmounted(() => {
    mqMobile?.removeEventListener('change', sync)
    mqDesktop?.removeEventListener('change', sync)
  })

  // 首帧（SSR / 挂载前）也给出正确值，避免闪一下桌面布局
  if (typeof window !== 'undefined' && window.matchMedia) {
    isMobile.value = window.matchMedia('(max-width: 767px)').matches
    isTablet.value = !window.matchMedia('(min-width: 1200px)').matches && !isMobile.value
  }

  const isDesktop = computed(() => !isMobile.value && !isTablet.value)
  return { isMobile, isTablet, isDesktop }
}